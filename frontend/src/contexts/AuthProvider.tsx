
import {
    useState,
    useEffect,
    useCallback,
    type ReactNode
} from "react";

import axios from "axios";

import {
    api,
    setAuthToken,
    setUnauthorizedHandler
} from "../services/api";

import type {
    AuthUser,
    LoginCredentials,
    LoginResponse
} from "../types/auth.types";

import { AuthContext } from "./AuthContext";

interface AuthProviderProps {
    children: ReactNode;
}

export function AuthProvider({
    children
}: AuthProviderProps) {

    const [user, setUser] =
        useState<AuthUser | null>(null);

    const [token, setToken] =
        useState<string | null>(null);

    const [isLoading, setIsLoading] =
        useState(false);

    // ENCERRAR SESSÃO

    const logout = useCallback((): void => {

        setAuthToken(null);

        setToken(null);

        setUser(null);

    }, []);

    // REGISTRAR TRATAMENTO GLOBAL DE SESSÃO

    useEffect(() => {

        setUnauthorizedHandler(logout);

        return () => {

            setUnauthorizedHandler(null);
        };

    }, [logout]);

    // REALIZAR LOGIN

    const login = useCallback(async (
        credentials: LoginCredentials
    ): Promise<'mfa' | 'ok'> => {

        setIsLoading(true);

        try {

            const response =
                await api.post<LoginResponse>(
                    "/auth/login",
                    credentials
                );

            const {
                token: newToken,
                user: newUser
            } = response.data;

            if (!newToken || !newUser) {

                throw new Error(
                    "Resposta de autenticação inválida."
                );
            }

            setAuthToken(newToken);

            setToken(newToken);

            setUser(newUser);
            return 'ok';

        } catch (error) {

            logout();

            if (axios.isAxiosError(error)) {

                if (error.response?.data?.mfaRequired) return "mfa";
                if (error.response?.status === 429) {
                    const seconds = Number(error.response.headers["retry-after"]);
                    const wait = seconds > 0 ? "Aguarde " + Math.ceil(seconds / 60) + " min." : "Tente novamente mais tarde.";
                    throw new Error("Muitas tentativas de login. " + wait, { cause: error });
                }

                if (error.response?.status === 401) {

                    throw new Error(
                        credentials.code ? "Código inválido ou já utilizado." : "Email ou senha incorretos.", { cause: error }
                    );
                }

                if (!error.response) {

                    throw new Error(
                        "Não foi possível conectar ao servidor.", { cause: error }
                    );
                }
            }

            throw new Error(
                "Não foi possível realizar o login.", { cause: error }
            );

        } finally {

            setIsLoading(false);
        }

    }, [logout]);

    return (

        <AuthContext.Provider
            value={{
                user,
                isAuthenticated: Boolean(user && token),
                isLoading,
                login,
                enrolled: () => setUser(current => current && ({ ...current, enrollmentRequired: false })),
                logout
            }}
        >

            {children}

        </AuthContext.Provider>
    );
}

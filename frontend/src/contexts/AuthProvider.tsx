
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
    ): Promise<void> => {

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

        } catch (error) {

            logout();

            if (axios.isAxiosError(error)) {

                if (error.response?.status === 401) {

                    throw new Error(
                        "Email ou senha incorretos.", { cause: error }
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
                logout
            }}
        >

            {children}

        </AuthContext.Provider>
    );
}

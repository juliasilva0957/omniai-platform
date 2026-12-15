import { createContext, useContext } from "react";
import type { AuthUser, LoginCredentials } from "../types/auth.types";

interface AuthContextData {
    user: AuthUser | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (
        credentials: LoginCredentials
    ) => Promise<'mfa' | 'ok'>;
    enrolled: () => void;
    logout: () => void;
}

export const AuthContext = createContext<
    AuthContextData | undefined
>(undefined);

export function useAuth(): AuthContextData {

    const context = useContext(AuthContext);

    if (!context) {

        throw new Error(
            "useAuth deve ser utilizado dentro de AuthProvider."
        );
    }

    return context;
}

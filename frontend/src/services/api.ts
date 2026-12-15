
import axios from "axios";

export const api = axios.create({
    baseURL:
        import.meta.env.VITE_API_URL ||
        "http://localhost:3333",

    timeout: 10000
});

let currentToken: string | null = null;

let unauthorizedHandler: (() => void) | null = null;

// CONFIGURAR TOKEN JWT

export function setAuthToken(
    token: string | null
): void {

    currentToken = token;

    if (token) {

        api.defaults.headers.common.Authorization =
            `Bearer ${token}`;

    } else {

        delete api.defaults.headers.common.Authorization;
    }
}

// CONFIGURAR TRATAMENTO DE SESSÃO

export function setUnauthorizedHandler(
    handler: (() => void) | null
): void {

    unauthorizedHandler = handler;
}

// INTERCEPTOR DE RESPOSTAS

api.interceptors.response.use(

    (response) => response,

    (error) => {

        if (axios.isAxiosError(error)) {

            const status = error.response?.status;

            const requestUrl = error.config?.url ?? "";

            const isLoginRequest =
                requestUrl.endsWith("/auth/login");

            const requestToken =
                error.config?.headers?.get("Authorization");

            if (
                status === 401 &&
                !isLoginRequest &&
                currentToken &&
                requestToken === `Bearer ${currentToken}`
            ) {

                setAuthToken(null);

                unauthorizedHandler?.();
            }
        }

        return Promise.reject(error);
    }
);

export const getAuthToken = () => currentToken;

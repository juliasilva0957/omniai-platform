
export interface LoginCredentials {
    email: string;
    password: string;
    code?: string;
}

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role: "USER" | "ADMIN";
    companyId: number;
    enrollmentRequired?: boolean;
}

export interface AuthResponse {
    token: string;
    user: AuthUser;
}

export type UserRole = "USER" | "ADMIN";

export type UserStatus =
    | "ATIVO"
    | "INATIVO"
    | "EXCLUIDO";

export type EditableUserStatus =
    | "ATIVO"
    | "INATIVO";

export interface User {
    id: number;
    name: string;
    email: string;
    role: UserRole;
    companyId: number | null;
    status: UserStatus;
    createdAt: string | null;
    updatedAt: string | null;
}

export interface CreateUser {
    name: string;
    email: string;
    password: string;
    role: UserRole;
}

export interface UpdateUser {
    name: string;
    email: string;
    role: UserRole;
}

export interface UpdateUserPassword {
    password: string;
}

export interface UpdateUserStatus {
    status: EditableUserStatus;
}

export interface ApiMessage {
    message: string;
}
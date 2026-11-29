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
    createdAt: Date | null;
    updatedAt: Date | null;
}

export interface CreateUser {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    companyId: number;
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

export interface AdminContext {
    id: number;
    companyId: number;
}

export type UserAuditAction =
    | "CRIAR_USUARIO"
    | "EDITAR_USUARIO"
    | "REDEFINIR_SENHA"
    | "ATIVAR_USUARIO"
    | "DESATIVAR_USUARIO"
    | "EXCLUIR_USUARIO";
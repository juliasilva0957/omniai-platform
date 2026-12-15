
export type UserRole = "USER" | "ADMIN";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  companyId: number;
  enrollmentRequired?: boolean;
}

export interface LoginCredentials {
  email: string;
  password: string;
  code?: string;
}

export interface LoginResponse {
  token: string;
  user: AuthUser;
}

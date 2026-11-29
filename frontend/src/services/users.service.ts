
import { api } from "./api";

import type {
    User,
    CreateUser,
    UpdateUser,
    UpdateUserPassword,
    UpdateUserStatus,
    ApiMessage
} from "../types/user.types";

export const usersService = {

    async getAll(): Promise<User[]> {

        const response =
            await api.get<User[]>("/users");

        return response.data;
    },

    async getById(id: number): Promise<User> {

        const response =
            await api.get<User>(`/users/${id}`);

        return response.data;
    },

    async create(data: CreateUser): Promise<User> {

        const response =
            await api.post<User>("/users", data);

        return response.data;
    },

    async update(
        id: number,
        data: UpdateUser
    ): Promise<User> {

        const response =
            await api.put<User>(
                `/users/${id}`,
                data
            );

        return response.data;
    },

    async updatePassword(
        id: number,
        data: UpdateUserPassword
    ): Promise<ApiMessage> {

        const response =
            await api.patch<ApiMessage>(
                `/users/${id}/password`,
                data
            );

        return response.data;
    },

    async updateStatus(
        id: number,
        data: UpdateUserStatus
    ): Promise<User> {

        const response =
            await api.patch<User>(
                `/users/${id}/status`,
                data
            );

        return response.data;
    },

    async delete(id: number): Promise<ApiMessage> {

        const response =
            await api.delete<ApiMessage>(
                `/users/${id}`
            );

        return response.data;
    }
};

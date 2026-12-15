
import { api } from "./api";

import type {
    Activity,
    ActivityDetails,
    ActivityResponsible,
    CreateActivity,
    UpdateActivity,
    MyActivity,
    MyActivitySummary,
    UpdateActivityStatus
} from "../types/activity.types";

export const activitiesService = {

    // ROTAS ADMINISTRATIVAS

    async getAll(): Promise<Activity[]> {

        const response =
            await api.get<Activity[]>("/activities");

        return response.data;
    },

    async getById(id: number): Promise<ActivityDetails> {

        const response =
            await api.get<ActivityDetails>(
                `/activities/${id}`
            );

        return response.data;
    },

    async create(
        data: CreateActivity
    ): Promise<ActivityDetails> {

        const response =
            await api.post<ActivityDetails>(
                "/activities",
                data
            );

        return response.data;
    },

    async update(
        id: number,
        data: UpdateActivity
    ): Promise<ActivityDetails> {

        const response =
            await api.put<ActivityDetails>(
                `/activities/${id}`,
                data
            );

        return response.data;
    },

    async cancel(
        id: number
    ): Promise<ActivityDetails> {

        const response =
            await api.patch<ActivityDetails>(
                `/activities/${id}/cancel`
            );

        return response.data;
    },

    async getResponsibles(
        id: number
    ): Promise<ActivityResponsible[]> {

        const response =
            await api.get<ActivityResponsible[]>(
                `/activities/${id}/responsibles`
            );

        return response.data;
    },

    // ROTAS INDIVIDUAIS

    async getMyActivities(): Promise<MyActivity[]> {

        const response =
            await api.get<MyActivity[]>(
                "/activities/me"
            );

        return response.data;
    },

    async getMySummary(): Promise<MyActivitySummary> {

        const response =
            await api.get<MyActivitySummary>(
                "/activities/me/summary"
            );

        return response.data;
    },

    async getMyActivityById(
        id: number
    ): Promise<MyActivity> {

        const response =
            await api.get<MyActivity>(
                `/activities/me/${id}`
            );

        return response.data;
    },

    async updateMyStatus(
        id: number,
        data: UpdateActivityStatus
    ): Promise<MyActivity> {

        const response =
            await api.patch<MyActivity>(
                `/activities/me/${id}/status`,
                data
            );

        return response.data;
    }
};

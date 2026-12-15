
import { usersService } from "./users.service";
import { activitiesService } from "./activities.service";
import { announcementsService } from "./announcements.service";
import { notificationsService } from "./notifications.service";

import { companiesService } from "./companies.service";

import type { User } from "../types/user.types";

import type { Company } from "../types/company.types";

export interface DashboardMetrics {
    totalUsers: number;
    totalAdmins: number;
    activeAdmins: number;
    totalCollaborators: number;
    activeUsers: number;
    inactiveUsers: number;
    activePercentage: number;
}

export interface DashboardData {
    company: Company;
    metrics: DashboardMetrics;
    recentUsers: User[];
}

export const dashboardService = {
    async getUserDashboard() {
        const [announcements, unread, activities, summary, notifications] =
            await Promise.allSettled([
                announcementsService.getMyAnnouncements(),
                announcementsService.getUnreadCount(),
                activitiesService.getMyActivities(),
                activitiesService.getMySummary(),
                notificationsService.getUnreadCount()
            ]);

        return {
            fetchedAt: Date.now(),
            announcements: announcements.status === "fulfilled" ? announcements.value : null,
            unread: unread.status === "fulfilled" ? unread.value.totalUnread : null,
            activities: activities.status === "fulfilled" ? activities.value : null,
            summary: summary.status === "fulfilled" ? summary.value : null,
            notifications: notifications.status === "fulfilled" ? notifications.value.totalUnread : null
        };
    },

    async getAdminDashboard(): Promise<DashboardData> {

        // REQUISIÇÕES PARALELAS

        const [company, users] = await Promise.all([
            companiesService.getMyCompany(),
            usersService.getAll()
        ]);

        // USUÁRIOS NÃO EXCLUÍDOS

        const validUsers = users.filter(
            (user) => user.status !== "EXCLUIDO"
        );

        // INDICADORES

        const totalUsers = validUsers.length;

        const totalAdmins = validUsers.filter(
            (user) => user.role === "ADMIN"
        ).length;

        const activeAdmins = validUsers.filter(
            (user) =>
                user.role === "ADMIN" &&
                user.status === "ATIVO"
        ).length;

        const totalCollaborators = validUsers.filter(
            (user) => user.role === "USER"
        ).length;

        const activeUsers = validUsers.filter(
            (user) => user.status === "ATIVO"
        ).length;

        const inactiveUsers = validUsers.filter(
            (user) => user.status === "INATIVO"
        ).length;

        const activePercentage =
            totalUsers > 0
                ? Math.round(
                    (activeUsers / totalUsers) * 100
                )
                : 0;

        // CINCO CADASTROS MAIS RECENTES

        const recentUsers = [...validUsers]

            .sort((first, second) => {

                const firstDate = first.createdAt
                    ? new Date(first.createdAt).getTime()
                    : 0;

                const secondDate = second.createdAt
                    ? new Date(second.createdAt).getTime()
                    : 0;

                return (
                    secondDate - firstDate ||
                    second.id - first.id
                );
            })

            .slice(0, 5);

        return {
            company,

            metrics: {
                totalUsers,
                totalAdmins,
                activeAdmins,
                totalCollaborators,
                activeUsers,
                inactiveUsers,
                activePercentage
            },

            recentUsers
        };
    }
};

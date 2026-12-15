import { api } from "./api";
import type {
    NotificationFilters, NotificationItem, NotificationList, NotificationUnreadCount
} from "../types/notification.types";

export const notificationsService = {
    async list(params: NotificationFilters, signal?: AbortSignal) {
        const response = await api.get<NotificationList>("/notifications", { params, signal });
        return response.data;
    },
    async getUnreadCount(signal?: AbortSignal) {
        const response = await api.get<NotificationUnreadCount>("/notifications/unread-count", { signal });
        return response.data;
    },
    async markAsRead(id: number) {
        const response = await api.patch<NotificationItem>("/notifications/" + id + "/read");
        return response.data;
    },
    async markAllAsRead() {
        const response = await api.patch<{ updatedCount: number }>("/notifications/read-all");
        return response.data;
    }
};

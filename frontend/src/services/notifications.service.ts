import { api } from "./api";
import type { NotificationUnreadCount } from "../types/notification.types";

export const notificationsService = {
    async getUnreadCount() {
        const response = await api.get<NotificationUnreadCount>("/notifications/unread-count");
        return response.data;
    }
};

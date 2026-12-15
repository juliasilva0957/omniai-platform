
import { api } from "./api";

import type {
    Announcement,
    AnnouncementDetails,
    AnnouncementRecipient,
    AnnouncementMessage,
    CreateAnnouncement,
    UpdateAnnouncement,
    PublishAnnouncementResponse,
    ReceivedAnnouncement,
    UnreadAnnouncementCount
} from "../types/announcement.types";

export const announcementsService = {

    // ROTAS ADMINISTRATIVAS

    async getAll(): Promise<Announcement[]> {

        const response =
            await api.get<Announcement[]>(
                "/announcements"
            );

        return response.data;
    },

    async getById(
        id: number
    ): Promise<AnnouncementDetails> {

        const response =
            await api.get<AnnouncementDetails>(
                `/announcements/${id}`
            );

        return response.data;
    },

    async create(
        data: CreateAnnouncement
    ): Promise<AnnouncementDetails> {

        const response =
            await api.post<AnnouncementDetails>(
                "/announcements",
                data
            );

        return response.data;
    },

    async update(
        id: number,
        data: UpdateAnnouncement
    ): Promise<AnnouncementDetails> {

        const response =
            await api.put<AnnouncementDetails>(
                `/announcements/${id}`,
                data
            );

        return response.data;
    },

    async publish(
        id: number
    ): Promise<PublishAnnouncementResponse> {

        const response =
            await api.patch<PublishAnnouncementResponse>(
                `/announcements/${id}/publish`
            );

        return response.data;
    },

    async archive(
        id: number
    ): Promise<Announcement> {

        const response =
            await api.patch<Announcement>(
                `/announcements/${id}/archive`
            );

        return response.data;
    },

    async delete(
        id: number
    ): Promise<AnnouncementMessage> {

        const response =
            await api.delete<AnnouncementMessage>(
                `/announcements/${id}`
            );

        return response.data;
    },

    async getRecipients(
        id: number
    ): Promise<AnnouncementRecipient[]> {

        const response =
            await api.get<AnnouncementRecipient[]>(
                `/announcements/${id}/recipients`
            );

        return response.data;
    },

    // ROTAS DOS USUÁRIOS AUTENTICADOS

    async getMyAnnouncements(): Promise<ReceivedAnnouncement[]> {

        const response =
            await api.get<ReceivedAnnouncement[]>(
                "/announcements/me"
            );

        return response.data;
    },

    async getMyAnnouncementById(
        id: number
    ): Promise<ReceivedAnnouncement> {

        const response =
            await api.get<ReceivedAnnouncement>(
                `/announcements/me/${id}`
            );

        return response.data;
    },

    async getUnreadCount(): Promise<UnreadAnnouncementCount> {

        const response =
            await api.get<UnreadAnnouncementCount>(
                "/announcements/me/unread-count"
            );

        return response.data;
    },

    async markAsRead(
        id: number
    ): Promise<AnnouncementMessage> {

        const response =
            await api.patch<AnnouncementMessage>(
                `/announcements/me/${id}/read`
            );

        return response.data;
    }
};

export type AnnouncementPriority =
    | "BAIXA"
    | "NORMAL"
    | "ALTA"
    | "URGENTE";

export type AnnouncementScope =
    | "TODOS"
    | "ESPECIFICO";

export type AnnouncementStatus =
    | "RASCUNHO"
    | "PUBLICADO"
    | "ARQUIVADO";

export interface AnnouncementActor {
    id: number;
    companyId: number;
    role: "ADMIN" | "USER";
}

export interface Announcement {
    id: number;
    companyId: number;
    creatorId: number;
    creatorName: string;
    title: string;
    content: string;
    priority: AnnouncementPriority;
    scope: AnnouncementScope;
    status: AnnouncementStatus;
    publishedAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

export interface CreateAnnouncement {
    title: string;
    content: string;
    priority: AnnouncementPriority;
    scope: AnnouncementScope;
    expiresAt?: string | null;
    recipientIds?: number[];
}

export type UpdateAnnouncement = CreateAnnouncement;

export interface AnnouncementRecipient {
    id: number;
    announcementId: number;
    userId: number;
    userName: string;
    userEmail: string;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
}

export interface ReceivedAnnouncement
    extends Announcement {

    isRead: boolean;
    readAt: Date | null;
}

export interface AnnouncementMetrics {
    totalRecipients: number;
    totalRead: number;
    totalUnread: number;
    readPercentage: number;
}

export interface AnnouncementDetails
    extends Announcement {

    recipients: AnnouncementRecipient[];
    metrics: AnnouncementMetrics;
}

export interface PublishAnnouncementResponse {
    message: string;
    announcementId: number;
    totalRecipients: number;
    totalNotifications: number;
}

export interface UnreadAnnouncementCount {
    totalUnread: number;
}

export interface AnnouncementMessage {
    message: string;
}
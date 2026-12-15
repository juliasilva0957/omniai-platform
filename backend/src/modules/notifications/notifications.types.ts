export type NotificationType =
    | "AVISO"
    | "ATIVIDADE"
    | "PRAZO"
    | "MENSAGEM"
    | "SOLICITACAO"
    | "APROVACAO"
    | "AUTOMACAO"
    | "SISTEMA";

export interface NotificationActor {
    id: number;
    companyId: number;
    role: "ADMIN" | "USER";
}

export interface Notification {
    id: number;
    companyId: number;
    userId: number;
    type: NotificationType;
    title: string;
    message: string;
    entityType: string | null;
    entityId: number | null;
    isRead: boolean;
    readAt: Date | null;
    createdAt: Date;
}

export interface NotificationFilters {
    type?: NotificationType;
    unreadOnly: boolean;
    page: number;
    limit: number;
}

export interface NotificationList {
    notifications: Notification[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
}

export interface NotificationUnreadCount {
    totalUnread: number;
}

export interface NotificationReadAllResponse {
    message: string;
    updatedCount: number;
}
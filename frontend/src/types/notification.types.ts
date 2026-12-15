export type NotificationType = "AVISO" | "ATIVIDADE" | "PRAZO" | "MENSAGEM"
    | "SOLICITACAO" | "APROVACAO" | "AUTOMACAO" | "SISTEMA";

export interface NotificationItem {
    id: number;
    companyId: number;
    userId: number;
    type: NotificationType;
    title: string;
    message: string;
    entityType: string | null;
    entityId: number | null;
    isRead: boolean;
    readAt: string | null;
    createdAt: string;
}

export interface NotificationFilters {
    type?: NotificationType;
    unreadOnly: boolean;
    page: number;
    limit: number;
}

export interface NotificationList {
    notifications: NotificationItem[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface NotificationUnreadCount {
    totalUnread: number;
}

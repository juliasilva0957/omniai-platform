
import type {
    Request,
    Response
} from "express";

import {
    NotificationsService,
    NotificationsServiceError
} from "./notifications.service.js";

import type {
    NotificationActor,
    NotificationType,
    NotificationFilters
} from "./notifications.types.js";

const notificationsService =
    new NotificationsService();

const NOTIFICATION_TYPES: NotificationType[] = [
    "AVISO",
    "ATIVIDADE",
    "PRAZO",
    "MENSAGEM",
    "SOLICITACAO",
    "APROVACAO",
    "AUTOMACAO",
    "SISTEMA"
];

// CONTEXTO AUTENTICADO

function getActor(
    res: Response
): NotificationActor {

    const user = res.locals.user;

    if (
        !user ||
        !Number.isSafeInteger(user.id) ||
        user.id <= 0 ||
        !Number.isSafeInteger(user.companyId) ||
        user.companyId <= 0 ||
        (
            user.role !== "ADMIN" &&
            user.role !== "USER"
        )
    ) {

        throw new NotificationsServiceError(
            401,
            "Usuário ou empresa não identificados."
        );
    }

    return {
        id: user.id,
        companyId: user.companyId,
        role: user.role
    };
}

// VALIDAR ID

function getNotificationId(
    req: Request
): number {

    const rawId = req.params.id;

    if (
        typeof rawId !== "string" ||
        !/^[1-9]\d*$/.test(rawId)
    ) {

        throw new NotificationsServiceError(
            400,
            "ID da notificação inválido."
        );
    }

    const id = Number(rawId);

    if (!Number.isSafeInteger(id)) {

        throw new NotificationsServiceError(
            400,
            "ID da notificação inválido."
        );
    }

    return id;
}

// VALIDAR TIPO

function validateType(
    type: unknown
): NotificationType | undefined {

    if (type === undefined) {
        return undefined;
    }

    if (
        typeof type !== "string" ||
        !NOTIFICATION_TYPES.includes(
            type as NotificationType
        )
    ) {

        throw new NotificationsServiceError(
            400,
            "Tipo de notificação inválido."
        );
    }

    return type as NotificationType;
}

// VALIDAR FILTRO DE LEITURA

function validateUnreadOnly(
    value: unknown
): boolean {

    if (
        value === undefined ||
        value === "false"
    ) {
        return false;
    }

    if (value === "true") {
        return true;
    }

    throw new NotificationsServiceError(
        400,
        "O filtro unreadOnly deve ser true ou false."
    );
}

// VALIDAR PAGINAÇÃO

function validatePositiveInteger(
    value: unknown,
    defaultValue: number,
    maxValue: number,
    field: string
): number {

    if (value === undefined) {
        return defaultValue;
    }

    if (
        typeof value !== "string" ||
        !/^[1-9]\d*$/.test(value)
    ) {

        throw new NotificationsServiceError(
            400,
            `${field} inválido.`
        );
    }

    const number = Number(value);

    if (
        !Number.isSafeInteger(number) ||
        number > maxValue
    ) {

        throw new NotificationsServiceError(
            400,
            `${field} deve estar entre 1 e ${maxValue}.`
        );
    }

    return number;
}

// VALIDAR FILTROS

function getFilters(
    req: Request
): NotificationFilters {

    const type = validateType(req.query.type);

    const filters: NotificationFilters = {
        unreadOnly: validateUnreadOnly(
            req.query.unreadOnly
        ),
        page: validatePositiveInteger(
            req.query.page,
            1,
            100000,
            "Página"
        ),
        limit: validatePositiveInteger(
            req.query.limit,
            20,
            100,
            "Limite"
        )
    };

    if (type !== undefined) {
        filters.type = type;
    }

    return filters;
}

// TRATAMENTO DE ERROS

function handleError(
    error: unknown,
    res: Response
): void {

    if (
        error instanceof NotificationsServiceError
    ) {

        res.status(error.statusCode).json({
            message: error.message
        });

        return;
    }

    console.error(
        "Erro no gerenciamento de notificações:",
        error
    );

    res.status(500).json({
        message:
            "Erro interno no gerenciamento de notificações."
    });
}

export class NotificationsController {

    // GET /notifications

    async getAll(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const filters = getFilters(req);

            const result =
                await notificationsService.getAll(
                    actor,
                    filters
                );

            res.status(200).json(result);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /notifications/:id

    async getById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const notification =
                await notificationsService.getById(
                    getNotificationId(req),
                    actor
                );

            res.status(200).json(notification);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /notifications/unread-count

    async getUnreadCount(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const result =
                await notificationsService.getUnreadCount(
                    actor
                );

            res.status(200).json(result);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /notifications/:id/read

    async markAsRead(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const notification =
                await notificationsService.markAsRead(
                    getNotificationId(req),
                    actor
                );

            res.status(200).json(notification);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /notifications/read-all

    async markAllAsRead(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const result =
                await notificationsService.markAllAsRead(
                    actor
                );

            res.status(200).json(result);

        } catch (error) {
            handleError(error, res);
        }
    }
}

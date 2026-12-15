
import type {
    Request,
    Response
} from "express";

import {
    AnnouncementsService,
    AnnouncementsServiceError
} from "./announcements.service.js";

import type {
    AnnouncementActor,
    CreateAnnouncement,
    AnnouncementPriority,
    AnnouncementScope
} from "./announcements.types.js";

const announcementsService = new AnnouncementsService();

// CONTEXTO AUTENTICADO

function getActor(
    res: Response,
    adminOnly = false
): AnnouncementActor {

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

        throw new AnnouncementsServiceError(
            401,
            "Usuário ou empresa não identificados."
        );
    }

    if (adminOnly && user.role !== "ADMIN") {

        throw new AnnouncementsServiceError(
            403,
            "Acesso restrito a administradores."
        );
    }

    return {
        id: user.id,
        companyId: user.companyId,
        role: user.role
    };
}

// VALIDAR ID

function getAnnouncementId(
    req: Request
): number {

    const rawId = req.params.id;

    if (
        typeof rawId !== "string" ||
        !/^[1-9]\d*$/.test(rawId)
    ) {

        throw new AnnouncementsServiceError(
            400,
            "ID do aviso inválido."
        );
    }

    const id = Number(rawId);

    if (!Number.isSafeInteger(id)) {

        throw new AnnouncementsServiceError(
            400,
            "ID do aviso inválido."
        );
    }

    return id;
}

// VALIDAR TÍTULO

function validateTitle(
    title: unknown
): string {

    if (
        typeof title !== "string" ||
        !title.trim() ||
        title.trim().length > 200
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Informe um título válido de até 200 caracteres."
        );
    }

    return title.trim();
}

// VALIDAR CONTEÚDO

function validateContent(
    content: unknown
): string {

    if (
        typeof content !== "string" ||
        !content.trim() ||
        content.trim().length > 10000
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Informe um conteúdo válido de até 10000 caracteres."
        );
    }

    return content.trim();
}

// VALIDAR PRIORIDADE

function validatePriority(
    priority: unknown
): AnnouncementPriority {

    if (
        priority !== "BAIXA" &&
        priority !== "NORMAL" &&
        priority !== "ALTA" &&
        priority !== "URGENTE"
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Prioridade inválida."
        );
    }

    return priority;
}

// VALIDAR ABRANGÊNCIA

function validateScope(
    scope: unknown
): AnnouncementScope {

    if (
        scope !== "TODOS" &&
        scope !== "ESPECIFICO"
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Abrangência inválida."
        );
    }

    return scope;
}

// VALIDAR EXPIRAÇÃO

function validateExpiration(
    expiresAt: unknown
): string | null {

    if (
        expiresAt === null ||
        expiresAt === undefined ||
        expiresAt === ""
    ) {
        return null;
    }

    if (
        typeof expiresAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
            expiresAt
        )
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Informe a data de expiração no formato ISO 8601 com fuso horário."
        );
    }

    const date = new Date(expiresAt);

    if (
        Number.isNaN(date.getTime()) ||
        date.getTime() <= Date.now() ||
        date.getTime() > 2147483647000
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Informe uma data de expiração futura e válida."
        );
    }

    return date.toISOString();
}

// VALIDAR DESTINATÁRIOS

function validateRecipientIds(
    recipientIds: unknown,
    scope: AnnouncementScope
): number[] {

    if (scope === "TODOS") {
        return [];
    }

    if (
        !Array.isArray(recipientIds) ||
        recipientIds.length === 0 ||
        recipientIds.length > 1000
    ) {

        throw new AnnouncementsServiceError(
            400,
            "Selecione entre 1 e 1000 destinatários."
        );
    }

    const ids: number[] = [];

    for (const id of recipientIds) {

        if (
            typeof id !== "number" ||
            !Number.isSafeInteger(id) ||
            id <= 0
        ) {

            throw new AnnouncementsServiceError(
                400,
                "ID de destinatário inválido."
            );
        }

        ids.push(id);
    }

    return [...new Set(ids)];
}

// VALIDAR CORPO DA REQUISIÇÃO

function validateBody(
    req: Request
): CreateAnnouncement {

    const {
        title,
        content,
        priority = "NORMAL",
        scope = "TODOS",
        expiresAt,
        recipientIds
    } = req.body ?? {};

    const validatedScope = validateScope(scope);

    return {
        title: validateTitle(title),
        content: validateContent(content),
        priority: validatePriority(priority),
        scope: validatedScope,
        expiresAt: validateExpiration(expiresAt),
        recipientIds: validateRecipientIds(
            recipientIds,
            validatedScope
        )
    };
}

// TRATAMENTO DE ERROS

function handleError(
    error: unknown,
    res: Response
): void {

    if (error instanceof AnnouncementsServiceError) {

        res.status(error.statusCode).json({
            message: error.message
        });

        return;
    }

    console.error(
        "Erro no gerenciamento de avisos:",
        error
    );

    res.status(500).json({
        message: "Erro interno no gerenciamento de avisos."
    });
}

export class AnnouncementsController {

    // GET /announcements

    async getAll(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const announcements =
                await announcementsService.getAll(
                    actor.companyId
                );

            res.status(200).json(announcements);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /announcements/:id

    async getById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const announcement =
                await announcementsService.getById(
                    getAnnouncementId(req),
                    actor.companyId
                );

            res.status(200).json(announcement);

        } catch (error) {
            handleError(error, res);
        }
    }

    // POST /announcements

    async create(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const announcement =
                await announcementsService.create(
                    validateBody(req),
                    actor
                );

            res.status(201).json(announcement);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PUT /announcements/:id

    async update(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const announcement =
                await announcementsService.update(
                    getAnnouncementId(req),
                    validateBody(req),
                    actor
                );

            res.status(200).json(announcement);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /announcements/:id/publish

    async publish(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const result =
                await announcementsService.publish(
                    getAnnouncementId(req),
                    actor
                );

            res.status(200).json(result);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /announcements/:id/archive

    async archive(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const announcement =
                await announcementsService.archive(
                    getAnnouncementId(req),
                    actor
                );

            res.status(200).json(announcement);

        } catch (error) {
            handleError(error, res);
        }
    }

    // DELETE /announcements/:id

    async delete(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            await announcementsService.delete(
                getAnnouncementId(req),
                actor
            );

            res.status(200).json({
                message: "Rascunho excluído com sucesso."
            });

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /announcements/:id/recipients

    async getRecipients(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const recipients =
                await announcementsService.getRecipients(
                    getAnnouncementId(req),
                    actor.companyId
                );

            res.status(200).json(recipients);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /announcements/me

    async getMyAnnouncements(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const announcements =
                await announcementsService.getMyAnnouncements(
                    actor
                );

            res.status(200).json(announcements);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /announcements/me/unread-count

    async getUnreadCount(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const result =
                await announcementsService.getUnreadCount(
                    actor
                );

            res.status(200).json(result);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /announcements/me/:id

    async getMyAnnouncementById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const announcement =
                await announcementsService.getMyAnnouncementById(
                    getAnnouncementId(req),
                    actor
                );

            res.status(200).json(announcement);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /announcements/me/:id/read

    async markAsRead(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            await announcementsService.markAsRead(
                getAnnouncementId(req),
                actor
            );

            res.status(200).json({
                message: "Aviso marcado como lido."
            });

        } catch (error) {
            handleError(error, res);
        }
    }
}

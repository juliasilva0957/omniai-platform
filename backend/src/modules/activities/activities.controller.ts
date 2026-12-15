
import type {
    Request,
    Response
} from "express";

import {
    ActivitiesService,
    ActivitiesServiceError
} from "./activities.service.js";

import type {
    ActivityActor,
    CreateActivity,
    ActivityPriority,
    ResponsibleStatus
} from "./activities.types.js";

const activitiesService = new ActivitiesService();

// CONTEXTO AUTENTICADO

function getActor(
    res: Response,
    adminOnly = false
): ActivityActor {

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

        throw new ActivitiesServiceError(
            401,
            "Usuário ou empresa não identificados."
        );
    }

    if (adminOnly && user.role !== "ADMIN") {

        throw new ActivitiesServiceError(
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

function getActivityId(
    req: Request
): number {

    const rawId = req.params.id;

    if (
        typeof rawId !== "string" ||
        !/^[1-9]\d*$/.test(rawId)
    ) {

        throw new ActivitiesServiceError(
            400,
            "ID da atividade inválido."
        );
    }

    const id = Number(rawId);

    if (!Number.isSafeInteger(id)) {

        throw new ActivitiesServiceError(
            400,
            "ID da atividade inválido."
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

        throw new ActivitiesServiceError(
            400,
            "Informe um título válido de até 200 caracteres."
        );
    }

    return title.trim();
}

// VALIDAR DESCRIÇÃO

function validateDescription(
    description: unknown
): string | null {

    if (
        description === undefined ||
        description === null ||
        description === ""
    ) {
        return null;
    }

    if (
        typeof description !== "string" ||
        description.trim().length > 10000
    ) {

        throw new ActivitiesServiceError(
            400,
            "A descrição deve possuir até 10000 caracteres."
        );
    }

    return description.trim() || null;
}

// VALIDAR CATEGORIA

function validateCategory(
    category: unknown
): string | null {

    if (
        category === undefined ||
        category === null ||
        category === ""
    ) {
        return null;
    }

    if (
        typeof category !== "string" ||
        category.trim().length > 100
    ) {

        throw new ActivitiesServiceError(
            400,
            "A categoria deve possuir até 100 caracteres."
        );
    }

    return category.trim() || null;
}

// VALIDAR PRIORIDADE

function validatePriority(
    priority: unknown
): ActivityPriority {

    if (
        priority !== "BAIXA" &&
        priority !== "NORMAL" &&
        priority !== "ALTA" &&
        priority !== "URGENTE"
    ) {

        throw new ActivitiesServiceError(
            400,
            "Prioridade inválida."
        );
    }

    return priority;
}

// VALIDAR PRAZO

function validateDueDate(
    dueAt: unknown
): string | null {

    if (
        dueAt === undefined ||
        dueAt === null ||
        dueAt === ""
    ) {
        return null;
    }

    if (
        typeof dueAt !== "string" ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
            dueAt
        )
    ) {

        throw new ActivitiesServiceError(
            400,
            "Informe o prazo no formato ISO 8601 com fuso horário."
        );
    }

    const date = new Date(dueAt);

    if (
        Number.isNaN(date.getTime()) ||
        date.getTime() <= Date.now() ||
        date.getTime() > 2147483647000
    ) {

        throw new ActivitiesServiceError(
            400,
            "Informe um prazo futuro e válido."
        );
    }

    return date.toISOString();
}

// VALIDAR RESPONSÁVEIS

function validateResponsibleIds(
    responsibleIds: unknown
): number[] {

    if (
        !Array.isArray(responsibleIds) ||
        responsibleIds.length === 0 ||
        responsibleIds.length > 1000
    ) {

        throw new ActivitiesServiceError(
            400,
            "Selecione entre 1 e 1000 responsáveis."
        );
    }

    const ids: number[] = [];

    for (const id of responsibleIds) {

        if (
            typeof id !== "number" ||
            !Number.isSafeInteger(id) ||
            id <= 0
        ) {

            throw new ActivitiesServiceError(
                400,
                "ID de responsável inválido."
            );
        }

        ids.push(id);
    }

    return [...new Set(ids)];
}

// VALIDAR SITUAÇÃO

function validateStatus(
    status: unknown
): ResponsibleStatus {

    if (
        status !== "PENDENTE" &&
        status !== "EM_ANDAMENTO" &&
        status !== "CONCLUIDA"
    ) {

        throw new ActivitiesServiceError(
            400,
            "Situação inválida."
        );
    }

    return status;
}

// VALIDAR CORPO

function validateBody(
    req: Request
): CreateActivity {

    const {
        title,
        description,
        category,
        priority = "NORMAL",
        dueAt,
        responsibleIds
    } = req.body ?? {};

    return {
        title: validateTitle(title),
        description: validateDescription(description),
        category: validateCategory(category),
        priority: validatePriority(priority),
        dueAt: validateDueDate(dueAt),
        responsibleIds: validateResponsibleIds(
            responsibleIds
        )
    };
}

// TRATAMENTO DE ERROS

function handleError(
    error: unknown,
    res: Response
): void {

    if (error instanceof ActivitiesServiceError) {

        res.status(error.statusCode).json({
            message: error.message
        });

        return;
    }

    console.error(
        "Erro no gerenciamento de atividades:",
        error
    );

    res.status(500).json({
        message: "Erro interno no gerenciamento de atividades."
    });
}

export class ActivitiesController {

    // GET /activities

    async getAll(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const activities =
                await activitiesService.getAll(
                    actor.companyId
                );

            res.status(200).json(activities);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /activities/:id

    async getById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const activity =
                await activitiesService.getById(
                    getActivityId(req),
                    actor.companyId
                );

            res.status(200).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }

    // POST /activities

    async create(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const activity =
                await activitiesService.create(
                    validateBody(req),
                    actor
                );

            res.status(201).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PUT /activities/:id

    async update(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const activity =
                await activitiesService.update(
                    getActivityId(req),
                    validateBody(req),
                    actor
                );

            res.status(200).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /activities/:id/cancel

    async cancel(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const activity =
                await activitiesService.cancel(
                    getActivityId(req),
                    actor
                );

            res.status(200).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /activities/:id/responsibles

    async getResponsibles(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res, true);

            const responsibles =
                await activitiesService.getResponsibles(
                    getActivityId(req),
                    actor.companyId
                );

            res.status(200).json(responsibles);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /activities/me

    async getMyActivities(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const activities =
                await activitiesService.getMyActivities(
                    actor
                );

            res.status(200).json(activities);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /activities/me/summary

    async getMySummary(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const summary =
                await activitiesService.getMySummary(
                    actor
                );

            res.status(200).json(summary);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /activities/me/:id

    async getMyActivityById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const activity =
                await activitiesService.getMyActivityById(
                    getActivityId(req),
                    actor
                );

            res.status(200).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /activities/me/:id/status

    async updateMyStatus(
        req: Request,
        res: Response
    ): Promise<void> {

        try {

            const actor = getActor(res);

            const { status } = req.body ?? {};

            const activity =
                await activitiesService.updateMyStatus(
                    getActivityId(req),
                    validateStatus(status),
                    actor
                );

            res.status(200).json(activity);

        } catch (error) {
            handleError(error, res);
        }
    }
}


import conexao from "../../config/database.js";

import type {
    RowDataPacket,
    ResultSetHeader,
    PoolConnection
} from "mysql2/promise";

import type {
    Activity,
    ActivityActor,
    ActivityDetails,
    ActivityResponsible,
    CreateActivity,
    UpdateActivity,
    ResponsibleStatus,
    MyActivity,
    MyActivitySummary
} from "./activities.types.js";

interface DatabaseActivity
    extends RowDataPacket, Activity {}

interface DatabaseResponsible
    extends RowDataPacket, ActivityResponsible {}

interface DatabaseMyActivity
    extends RowDataPacket, MyActivity {}

interface DatabaseId extends RowDataPacket {
    id: number;
}

interface DatabaseSummary extends RowDataPacket {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    overdue: number;
    upcoming: number;
}

type DatabaseExecutor = typeof conexao | PoolConnection;

export class ActivitiesServiceError extends Error {

    constructor(
        public readonly statusCode: number,
        message: string
    ) {
        super(message);
        this.name = "ActivitiesServiceError";
    }
}

// CAMPOS DA ATIVIDADE

const ACTIVITY_FIELDS = `
    a.id_atividade AS id,
    a.fk_empresa AS companyId,
    a.fk_criador AS creatorId,
    u.nome AS creatorName,
    a.titulo AS title,
    a.descricao AS description,
    a.categoria AS category,
    a.prioridade AS priority,
    a.situacao AS status,
    a.data_inicio AS startAt,
    a.data_prazo AS dueAt,
    a.data_conclusao AS completedAt,
    a.data_criacao AS createdAt,
    a.data_atualizacao AS updatedAt,
    CASE
        WHEN a.data_prazo < CURRENT_TIMESTAMP
         AND a.situacao IN (
            'PENDENTE',
            'EM_ANDAMENTO'
         )
        THEN 1
        ELSE 0
    END AS isOverdue
`;

const ACTIVITY_SELECT = `
    SELECT ${ACTIVITY_FIELDS}
    FROM atividades a
    INNER JOIN usuarios u
        ON u.id_usuario = a.fk_criador
        AND u.fk_empresa = a.fk_empresa
`;

const MY_ACTIVITY_FROM = `
    FROM atividades_responsaveis r
    INNER JOIN atividades a
        ON a.id_atividade = r.fk_atividade
        AND a.fk_empresa = r.fk_empresa
    INNER JOIN usuarios u
        ON u.id_usuario = a.fk_criador
        AND u.fk_empresa = a.fk_empresa
`;

const MY_ACTIVITY_FILTER = `
    WHERE r.fk_empresa = ?
      AND r.fk_usuario = ?
      AND a.situacao <> 'CANCELADA'
`;

export class ActivitiesService {

    // TRANSAÇÃO

    private async transaction<T>(
        actor: ActivityActor,
        operation: (
            connection: PoolConnection
        ) => Promise<T>,
        adminOnly = true
    ): Promise<T> {

        const connection =
            await conexao.getConnection();

        try {

            await connection.beginTransaction();

            const [companies] =
                await connection.execute<DatabaseId[]>(
                    `SELECT id_empresa AS id
                     FROM empresas
                     WHERE id_empresa = ?
                       AND situacao = 'ATIVA'
                     FOR UPDATE`,
                    [actor.companyId]
                );

            if (!companies[0]) {
                throw new ActivitiesServiceError(
                    403,
                    "Empresa sem acesso ativo."
                );
            }

            const [users] =
                await connection.execute<DatabaseId[]>(
                    `SELECT id_usuario AS id
                     FROM usuarios
                     WHERE id_usuario = ?
                       AND fk_empresa = ?
                       AND situacao = 'ATIVO'
                       ${adminOnly
                           ? "AND perfil = 'ADMINISTRADOR'"
                           : ""}
                     FOR UPDATE`,
                    [actor.id, actor.companyId]
                );

            if (!users[0]) {
                throw new ActivitiesServiceError(
                    403,
                    "Permissão inválida."
                );
            }

            const result =
                await operation(connection);

            await connection.commit();

            return result;

        } catch (error) {

            await connection.rollback();

            throw error;

        } finally {

            connection.release();
        }
    }

    // AUDITORIA

    private async audit(
        connection: PoolConnection,
        actorId: number,
        action: string,
        activityId: number
    ): Promise<void> {

        await connection.execute(
            `INSERT INTO logs_auditoria (
                fk_usuario,
                acao,
                tipo_entidade,
                id_entidade
            )
            VALUES (?, ?, 'ATIVIDADE', ?)`,
            [
                actorId,
                action,
                activityId
            ]
        );
    }

    // NOTIFICAÇÕES

    private async notify(
        connection: PoolConnection,
        companyId: number,
        userId: number,
        activityId: number,
        title: string,
        message: string
    ): Promise<void> {

        await connection.execute(
            `INSERT INTO notificacoes (
                fk_empresa,
                fk_usuario,
                tipo,
                titulo,
                mensagem,
                tipo_entidade,
                id_entidade
            )
            VALUES (
                ?, ?, 'ATIVIDADE',
                ?, ?, 'ATIVIDADE', ?
            )`,
            [
                companyId,
                userId,
                title,
                message,
                activityId
            ]
        );
    }

    // BUSCAR ATIVIDADE

    private async requireActivity(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<Activity> {

        const [rows] =
            await database.execute<DatabaseActivity[]>(
                `${ACTIVITY_SELECT}
                 WHERE a.id_atividade = ?
                   AND a.fk_empresa = ?
                 LIMIT 1`,
                [id, companyId]
            );

        const activity = rows[0];

        if (!activity) {

            throw new ActivitiesServiceError(
                404,
                "Atividade não encontrada."
            );
        }

        return {
            ...activity,
            isOverdue: Boolean(activity.isOverdue)
        };
    }

    // VALIDAR RESPONSÁVEIS

    private async validateResponsibles(
        connection: PoolConnection,
        companyId: number,
        responsibleIds: number[]
    ): Promise<number[]> {

        const ids = [...new Set(responsibleIds)];

        if (ids.length === 0) {

            throw new ActivitiesServiceError(
                400,
                "Selecione pelo menos um responsável."
            );
        }

        const placeholders =
            ids.map(() => "?").join(", ");

        const [users] =
            await connection.execute<DatabaseId[]>(
                `SELECT id_usuario AS id
                 FROM usuarios
                 WHERE fk_empresa = ?
                   AND situacao = 'ATIVO'
                   AND id_usuario IN (${placeholders})
                 FOR UPDATE`,
                [companyId, ...ids]
            );

        if (users.length !== ids.length) {

            throw new ActivitiesServiceError(
                400,
                "Existem responsáveis inválidos ou inativos."
            );
        }

        return users.map(user => user.id);
    }

    // ATRIBUIR RESPONSÁVEL

    private async assignResponsible(
        connection: PoolConnection,
        companyId: number,
        activityId: number,
        userId: number,
        title: string
    ): Promise<void> {

        await connection.execute(
            `INSERT INTO atividades_responsaveis (
                fk_empresa,
                fk_atividade,
                fk_usuario
            )
            VALUES (?, ?, ?)`,
            [
                companyId,
                activityId,
                userId
            ]
        );

        await this.notify(
            connection,
            companyId,
            userId,
            activityId,
            title,
            "Uma nova atividade foi atribuída a você."
        );
    }

    // LISTAR RESPONSÁVEIS

    private async listResponsibles(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<ActivityResponsible[]> {

        const [rows] =
            await database.execute<DatabaseResponsible[]>(
                `SELECT
                    r.id_atividade_responsavel AS id,
                    r.fk_atividade AS activityId,
                    r.fk_usuario AS userId,
                    u.nome AS userName,
                    u.email AS userEmail,
                    r.situacao AS status,
                    r.data_atribuicao AS assignedAt,
                    r.data_inicio AS startedAt,
                    r.data_conclusao AS completedAt
                 FROM atividades_responsaveis r
                 INNER JOIN usuarios u
                    ON u.id_usuario = r.fk_usuario
                    AND u.fk_empresa = r.fk_empresa
                 WHERE r.fk_atividade = ?
                   AND r.fk_empresa = ?
                 ORDER BY u.nome ASC`,
                [id, companyId]
            );

        return rows;
    }

    async getResponsibles(
        id: number,
        companyId: number
    ): Promise<ActivityResponsible[]> {

        await this.requireActivity(
            conexao,
            id,
            companyId
        );

        return this.listResponsibles(
            conexao,
            id,
            companyId
        );
    }

    // DETALHES E INDICADORES

    private async getDetails(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<ActivityDetails> {

        const activity =
            await this.requireActivity(
                database,
                id,
                companyId
            );

        const responsibles =
            await this.listResponsibles(
                database,
                id,
                companyId
            );

        const pending = responsibles.filter(
            user => user.status === "PENDENTE"
        ).length;

        const inProgress = responsibles.filter(
            user => user.status === "EM_ANDAMENTO"
        ).length;

        const completed = responsibles.filter(
            user => user.status === "CONCLUIDA"
        ).length;

        const total = responsibles.length;

        return {
            ...activity,
            responsibles,
            metrics: {
                totalResponsibles: total,
                pending,
                inProgress,
                completed,
                progressPercentage: total > 0
                    ? Math.round(completed / total * 100)
                    : 0
            }
        };
    }

    // LISTAR ATIVIDADES DA EMPRESA

    async getAll(
        companyId: number
    ): Promise<Activity[]> {

        const [rows] =
            await conexao.execute<DatabaseActivity[]>(
                `${ACTIVITY_SELECT}
                 WHERE a.fk_empresa = ?
                 ORDER BY a.data_criacao DESC,
                          a.id_atividade DESC`,
                [companyId]
            );

        return rows.map(row => ({
            ...row,
            isOverdue: Boolean(row.isOverdue)
        }));
    }

    // CONSULTAR ATIVIDADE

    async getById(
        id: number,
        companyId: number
    ): Promise<ActivityDetails> {

        return this.getDetails(
            conexao,
            id,
            companyId
        );
    }

    // CRIAR ATIVIDADE

    async create(
        data: CreateActivity,
        actor: ActivityActor
    ): Promise<ActivityDetails> {

        return this.transaction(
            actor,
            async connection => {

                const ids =
                    await this.validateResponsibles(
                        connection,
                        actor.companyId,
                        data.responsibleIds
                    );

                const [result] =
                    await connection.execute<ResultSetHeader>(
                        `INSERT INTO atividades (
                            fk_empresa,
                            fk_criador,
                            titulo,
                            descricao,
                            categoria,
                            prioridade,
                            data_prazo
                        )
                        VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [
                            actor.companyId,
                            actor.id,
                            data.title,
                            data.description,
                            data.category,
                            data.priority,
                            data.dueAt
                                ? new Date(data.dueAt)
                                : null
                        ]
                    );

                const id = result.insertId;

                for (const userId of ids) {

                    await this.assignResponsible(
                        connection,
                        actor.companyId,
                        id,
                        userId,
                        data.title
                    );
                }

                await this.audit(
                    connection,
                    actor.id,
                    "CRIAR_ATIVIDADE",
                    id
                );

                return this.getDetails(
                    connection,
                    id,
                    actor.companyId
                );
            }
        );
    }

    // EDITAR ATIVIDADE

    async update(
        id: number,
        data: UpdateActivity,
        actor: ActivityActor
    ): Promise<ActivityDetails> {

        return this.transaction(
            actor,
            async connection => {

                const activity =
                    await this.requireActivity(
                        connection,
                        id,
                        actor.companyId
                    );

                if (
                    activity.status === "CONCLUIDA" ||
                    activity.status === "CANCELADA"
                ) {

                    throw new ActivitiesServiceError(
                        409,
                        "Atividades finalizadas não podem ser editadas."
                    );
                }

                const ids =
                    await this.validateResponsibles(
                        connection,
                        actor.companyId,
                        data.responsibleIds
                    );

                const current =
                    await this.listResponsibles(
                        connection,
                        id,
                        actor.companyId
                    );

                const removed = current.filter(
                    user => !ids.includes(user.userId)
                );

                if (
                    removed.some(
                        user => user.status !== "PENDENTE"
                    )
                ) {

                    throw new ActivitiesServiceError(
                        409,
                        "Não é possível remover responsáveis que já iniciaram a atividade."
                    );
                }

                await connection.execute(
                    `UPDATE atividades
                     SET titulo = ?,
                         descricao = ?,
                         categoria = ?,
                         prioridade = ?,
                         data_prazo = ?
                     WHERE id_atividade = ?
                       AND fk_empresa = ?`,
                    [
                        data.title,
                        data.description,
                        data.category,
                        data.priority,
                        data.dueAt
                            ? new Date(data.dueAt)
                            : null,
                        id,
                        actor.companyId
                    ]
                );

                for (const user of removed) {

                    await connection.execute(
                        `DELETE FROM atividades_responsaveis
                         WHERE fk_atividade = ?
                           AND fk_empresa = ?
                           AND fk_usuario = ?`,
                        [
                            id,
                            actor.companyId,
                            user.userId
                        ]
                    );

                    await this.notify(
                        connection,
                        actor.companyId,
                        user.userId,
                        id,
                        data.title,
                        "Você foi removido desta atividade."
                    );
                }

                const existingIds =
                    current.map(user => user.userId);

                for (const userId of ids) {

                    if (!existingIds.includes(userId)) {

                        await this.assignResponsible(
                            connection,
                            actor.companyId,
                            id,
                            userId,
                            data.title
                        );
                    }
                }

                await this.syncStatus(
                    connection,
                    id,
                    actor.companyId
                );

                await this.audit(
                    connection,
                    actor.id,
                    "EDITAR_ATIVIDADE",
                    id
                );

                return this.getDetails(
                    connection,
                    id,
                    actor.companyId
                );
            }
        );
    }

    // CANCELAR ATIVIDADE

    async cancel(
        id: number,
        actor: ActivityActor
    ): Promise<ActivityDetails> {

        return this.transaction(
            actor,
            async connection => {

                const activity =
                    await this.requireActivity(
                        connection,
                        id,
                        actor.companyId
                    );

                if (
                    activity.status === "CONCLUIDA" ||
                    activity.status === "CANCELADA"
                ) {

                    throw new ActivitiesServiceError(
                        409,
                        "Esta atividade já foi finalizada."
                    );
                }

                await connection.execute(
                    `UPDATE atividades
                     SET situacao = 'CANCELADA'
                     WHERE id_atividade = ?
                       AND fk_empresa = ?`,
                    [id, actor.companyId]
                );

                const responsibles =
                    await this.listResponsibles(
                        connection,
                        id,
                        actor.companyId
                    );

                for (const user of responsibles) {

                    await this.notify(
                        connection,
                        actor.companyId,
                        user.userId,
                        id,
                        activity.title,
                        "Uma atividade atribuída a você foi cancelada."
                    );
                }

                await this.audit(
                    connection,
                    actor.id,
                    "CANCELAR_ATIVIDADE",
                    id
                );

                return this.getDetails(
                    connection,
                    id,
                    actor.companyId
                );
            }
        );
    }

    // LISTAR MINHAS ATIVIDADES

    async getMyActivities(
        actor: ActivityActor
    ): Promise<MyActivity[]> {

        const [rows] =
            await conexao.execute<DatabaseMyActivity[]>(
                `SELECT
                    ${ACTIVITY_FIELDS},
                    r.situacao AS myStatus,
                    r.data_atribuicao AS assignedAt,
                    r.data_inicio AS myStartedAt,
                    r.data_conclusao AS myCompletedAt
                 ${MY_ACTIVITY_FROM}
                 ${MY_ACTIVITY_FILTER}
                 ORDER BY
                    CASE
                        WHEN r.situacao = 'CONCLUIDA'
                        THEN 1 ELSE 0
                    END,
                    a.data_prazo IS NULL,
                    a.data_prazo ASC,
                    a.data_criacao DESC`,
                [actor.companyId, actor.id]
            );

        return rows.map(row => ({
            ...row,
            isOverdue:
                Boolean(row.isOverdue) &&
                row.myStatus !== "CONCLUIDA"
        }));
    }

    // CONSULTAR MINHA ATIVIDADE

    private async requireMyActivity(
        database: DatabaseExecutor,
        id: number,
        actor: ActivityActor
    ): Promise<MyActivity> {

        const [rows] =
            await database.execute<DatabaseMyActivity[]>(
                `SELECT
                    ${ACTIVITY_FIELDS},
                    r.situacao AS myStatus,
                    r.data_atribuicao AS assignedAt,
                    r.data_inicio AS myStartedAt,
                    r.data_conclusao AS myCompletedAt
                 ${MY_ACTIVITY_FROM}
                 ${MY_ACTIVITY_FILTER}
                   AND a.id_atividade = ?
                 LIMIT 1`,
                [actor.companyId, actor.id, id]
            );

        const activity = rows[0];

        if (!activity) {

            throw new ActivitiesServiceError(
                404,
                "Atividade não encontrada ou indisponível."
            );
        }

        return {
            ...activity,
            isOverdue:
                Boolean(activity.isOverdue) &&
                activity.myStatus !== "CONCLUIDA"
        };
    }

    async getMyActivityById(
        id: number,
        actor: ActivityActor
    ): Promise<MyActivity> {

        return this.requireMyActivity(
            conexao,
            id,
            actor
        );
    }

    // RESUMO DO COLABORADOR

    async getMySummary(
        actor: ActivityActor
    ): Promise<MyActivitySummary> {

        const [rows] =
            await conexao.execute<DatabaseSummary[]>(
                `SELECT
                    COUNT(*) AS total,

                    SUM(
                        r.situacao = 'PENDENTE'
                    ) AS pending,

                    SUM(
                        r.situacao = 'EM_ANDAMENTO'
                    ) AS inProgress,

                    SUM(
                        r.situacao = 'CONCLUIDA'
                    ) AS completed,

                    SUM(
                        CASE
                            WHEN a.data_prazo < CURRENT_TIMESTAMP
                             AND r.situacao <> 'CONCLUIDA'
                            THEN 1 ELSE 0
                        END
                    ) AS overdue,

                    SUM(
                        CASE
                            WHEN a.data_prazo >= CURRENT_TIMESTAMP
                             AND a.data_prazo <= DATE_ADD(
                                CURRENT_TIMESTAMP,
                                INTERVAL 7 DAY
                             )
                             AND r.situacao <> 'CONCLUIDA'
                            THEN 1 ELSE 0
                        END
                    ) AS upcoming

                 ${MY_ACTIVITY_FROM}
                 ${MY_ACTIVITY_FILTER}`,
                [actor.companyId, actor.id]
            );

        const summary = rows[0];

        return {
            total: Number(summary?.total ?? 0),
            pending: Number(summary?.pending ?? 0),
            inProgress: Number(summary?.inProgress ?? 0),
            completed: Number(summary?.completed ?? 0),
            overdue: Number(summary?.overdue ?? 0),
            upcoming: Number(summary?.upcoming ?? 0)
        };
    }

    // SINCRONIZAR SITUAÇÃO GERAL

    private async syncStatus(
        connection: PoolConnection,
        id: number,
        companyId: number
    ): Promise<void> {

        const responsibles =
            await this.listResponsibles(
                connection,
                id,
                companyId
            );

        const allCompleted =
            responsibles.length > 0 &&
            responsibles.every(
                user => user.status === "CONCLUIDA"
            );

        const anyStarted =
            responsibles.some(
                user => user.status !== "PENDENTE"
            );

        const status = allCompleted
            ? "CONCLUIDA"
            : anyStarted
                ? "EM_ANDAMENTO"
                : "PENDENTE";

        await connection.execute(
            `UPDATE atividades
             SET situacao = ?,

                 data_inicio = CASE
                     WHEN ? IN (
                        'EM_ANDAMENTO',
                        'CONCLUIDA'
                     )
                     THEN COALESCE(
                        data_inicio,
                        CURRENT_TIMESTAMP
                     )
                     ELSE data_inicio
                 END,

                 data_conclusao = CASE
                     WHEN ? = 'CONCLUIDA'
                     THEN COALESCE(
                        data_conclusao,
                        CURRENT_TIMESTAMP
                     )
                     ELSE NULL
                 END

             WHERE id_atividade = ?
               AND fk_empresa = ?
               AND situacao <> 'CANCELADA'`,
            [
                status,
                status,
                status,
                id,
                companyId
            ]
        );
    }

    // ATUALIZAR MINHA SITUAÇÃO

    async updateMyStatus(
        id: number,
        status: ResponsibleStatus,
        actor: ActivityActor
    ): Promise<MyActivity> {

        return this.transaction(
            actor,
            async connection => {

                const activity =
                    await this.requireMyActivity(
                        connection,
                        id,
                        actor
                    );

                // Repetir a mesma operação não altera datas.

                if (activity.myStatus === status) {
                    return activity;
                }

                const validTransition =
                    (
                        activity.myStatus === "PENDENTE" &&
                        status === "EM_ANDAMENTO"
                    ) ||
                    (
                        activity.myStatus === "EM_ANDAMENTO" &&
                        status === "CONCLUIDA"
                    );

                if (!validTransition) {

                    throw new ActivitiesServiceError(
                        409,
                        "Transição de situação inválida."
                    );
                }

                await connection.execute(
                    `UPDATE atividades_responsaveis
                     SET situacao = ?,

                         data_inicio = COALESCE(
                            data_inicio,
                            CURRENT_TIMESTAMP
                         ),

                         data_conclusao = CASE
                             WHEN ? = 'CONCLUIDA'
                             THEN CURRENT_TIMESTAMP
                             ELSE NULL
                         END

                     WHERE fk_atividade = ?
                       AND fk_empresa = ?
                       AND fk_usuario = ?`,
                    [
                        status,
                        status,
                        id,
                        actor.companyId,
                        actor.id
                    ]
                );

                await this.syncStatus(
                    connection,
                    id,
                    actor.companyId
                );

                await this.audit(
                    connection,
                    actor.id,
                    status === "CONCLUIDA"
                        ? "CONCLUIR_ATIVIDADE"
                        : "INICIAR_ATIVIDADE",
                    id
                );

                const updated =
                    await this.requireMyActivity(
                        connection,
                        id,
                        actor
                    );

                if (
                    updated.status === "CONCLUIDA" &&
                    activity.status !== "CONCLUIDA"
                ) {

                    await this.notify(
                        connection,
                        actor.companyId,
                        activity.creatorId,
                        id,
                        activity.title,
                        "Todos os responsáveis concluíram a atividade."
                    );
                }

                return updated;
            },
            false
        );
    }
}

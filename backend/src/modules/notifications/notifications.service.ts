
import conexao from "../../config/database.js";

import type {
    RowDataPacket,
    ResultSetHeader,
    PoolConnection
} from "mysql2/promise";

import type {
    Notification,
    NotificationActor,
    NotificationFilters,
    NotificationList,
    NotificationUnreadCount,
    NotificationReadAllResponse
} from "./notifications.types.js";

interface DatabaseNotification
    extends RowDataPacket, Notification {}

interface DatabaseCount extends RowDataPacket {
    total: number;
}

interface DatabaseId extends RowDataPacket {
    id: number;
}

type DatabaseExecutor = typeof conexao | PoolConnection;

export class NotificationsServiceError extends Error {

    constructor(
        public readonly statusCode: number,
        message: string
    ) {
        super(message);
        this.name = "NotificationsServiceError";
    }
}

// CAMPOS DA NOTIFICAÇÃO

const NOTIFICATION_FIELDS = `
    n.id_notificacao AS id,
    n.fk_empresa AS companyId,
    n.fk_usuario AS userId,
    n.tipo AS type,
    n.titulo AS title,
    n.mensagem AS message,
    n.tipo_entidade AS entityType,
    n.id_entidade AS entityId,
    n.lida AS isRead,
    n.data_leitura AS readAt,
    n.data_criacao AS createdAt
`;

const NOTIFICATION_SELECT = `
    SELECT ${NOTIFICATION_FIELDS}
    FROM notificacoes n
`;

export class NotificationsService {

    // TRANSAÇÃO

    private async transaction<T>(
        actor: NotificationActor,
        operation: (
            connection: PoolConnection
        ) => Promise<T>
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

                throw new NotificationsServiceError(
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
                     FOR UPDATE`,
                    [actor.id, actor.companyId]
                );

            if (!users[0]) {

                throw new NotificationsServiceError(
                    403,
                    "Usuário sem acesso ativo."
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

    // NORMALIZAR NOTIFICAÇÃO

    private normalize(
        notification: DatabaseNotification
    ): Notification {

        return {
            ...notification,
            isRead: Boolean(notification.isRead)
        };
    }

    // BUSCAR NOTIFICAÇÃO DO USUÁRIO

    private async requireNotification(
        database: DatabaseExecutor,
        id: number,
        actor: NotificationActor
    ): Promise<Notification> {

        const [rows] =
            await database.execute<DatabaseNotification[]>(
                `${NOTIFICATION_SELECT}
                 WHERE n.id_notificacao = ?
                   AND n.fk_empresa = ?
                   AND n.fk_usuario = ?
                 LIMIT 1`,
                [
                    id,
                    actor.companyId,
                    actor.id
                ]
            );

        const notification = rows[0];

        if (!notification) {

            throw new NotificationsServiceError(
                404,
                "Notificação não encontrada."
            );
        }

        return this.normalize(notification);
    }

    // LISTAR MINHAS NOTIFICAÇÕES

    async getAll(
        actor: NotificationActor,
        filters: NotificationFilters
    ): Promise<NotificationList> {

        const conditions = [
            "n.fk_empresa = ?",
            "n.fk_usuario = ?"
        ];

        const params: (string | number)[] = [
            actor.companyId,
            actor.id
        ];

        if (filters.type) {

            conditions.push("n.tipo = ?");

            params.push(filters.type);
        }

        if (filters.unreadOnly) {

            conditions.push("n.lida = FALSE");
        }

        const where =
            `WHERE ${conditions.join(" AND ")}`;

        const offset =
            (filters.page - 1) * filters.limit;

        const [countRows] =
            await conexao.execute<DatabaseCount[]>(
                `SELECT COUNT(*) AS total
                 FROM notificacoes n
                 ${where}`,
                params
            );

        const total =
            Number(countRows[0]?.total ?? 0);

        const [rows] =
            await conexao.execute<DatabaseNotification[]>(
                `${NOTIFICATION_SELECT}
                 ${where}
                 ORDER BY n.data_criacao DESC,
                          n.id_notificacao DESC
                 LIMIT ? OFFSET ?`,
                [
                    ...params,
                    filters.limit,
                    offset
                ]
            );

        return {
            notifications: rows.map(
                row => this.normalize(row)
            ),
            pagination: {
                page: filters.page,
                limit: filters.limit,
                total,
                totalPages: Math.ceil(
                    total / filters.limit
                )
            }
        };
    }

    // CONSULTAR NOTIFICAÇÃO

    async getById(
        id: number,
        actor: NotificationActor
    ): Promise<Notification> {

        return this.requireNotification(
            conexao,
            id,
            actor
        );
    }

    // CONTAR NOTIFICAÇÕES NÃO LIDAS

    async getUnreadCount(
        actor: NotificationActor
    ): Promise<NotificationUnreadCount> {

        const [rows] =
            await conexao.execute<DatabaseCount[]>(
                `SELECT COUNT(*) AS total
                 FROM notificacoes
                 WHERE fk_empresa = ?
                   AND fk_usuario = ?
                   AND lida = FALSE`,
                [
                    actor.companyId,
                    actor.id
                ]
            );

        return {
            totalUnread: Number(
                rows[0]?.total ?? 0
            )
        };
    }

    // MARCAR UMA NOTIFICAÇÃO COMO LIDA

    async markAsRead(
        id: number,
        actor: NotificationActor
    ): Promise<Notification> {

        return this.transaction(
            actor,
            async connection => {

                const notification =
                    await this.requireNotification(
                        connection,
                        id,
                        actor
                    );

                if (notification.isRead) {

                    return notification;
                }

                await connection.execute(
                    `UPDATE notificacoes
                     SET lida = TRUE,
                         data_leitura = CURRENT_TIMESTAMP
                     WHERE id_notificacao = ?
                       AND fk_empresa = ?
                       AND fk_usuario = ?
                       AND lida = FALSE`,
                    [
                        id,
                        actor.companyId,
                        actor.id
                    ]
                );

                return this.requireNotification(
                    connection,
                    id,
                    actor
                );
            }
        );
    }

    // MARCAR TODAS COMO LIDAS

    async markAllAsRead(
        actor: NotificationActor
    ): Promise<NotificationReadAllResponse> {

        return this.transaction(
            actor,
            async connection => {

                const [result] =
                    await connection.execute<ResultSetHeader>(
                        `UPDATE notificacoes
                         SET lida = TRUE,
                             data_leitura = CURRENT_TIMESTAMP
                         WHERE fk_empresa = ?
                           AND fk_usuario = ?
                           AND lida = FALSE`,
                        [
                            actor.companyId,
                            actor.id
                        ]
                    );

                return {
                    message:
                        "Todas as notificações foram marcadas como lidas.",
                    updatedCount:
                        result.affectedRows
                };
            }
        );
    }
}

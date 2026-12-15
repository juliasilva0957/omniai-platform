
import conexao from "../../config/database.js";

import type {
    RowDataPacket,
    ResultSetHeader,
    PoolConnection
} from "mysql2/promise";

import type {
    Announcement,
    AnnouncementActor,
    AnnouncementDetails,
    AnnouncementRecipient,
    CreateAnnouncement,
    UpdateAnnouncement,
    ReceivedAnnouncement,
    PublishAnnouncementResponse,
    UnreadAnnouncementCount
} from "./announcements.types.js";

interface DatabaseAnnouncement
    extends RowDataPacket, Announcement {}

interface DatabaseRecipient
    extends RowDataPacket, AnnouncementRecipient {}

interface DatabaseReceivedAnnouncement
    extends RowDataPacket, ReceivedAnnouncement {}

interface DatabaseId extends RowDataPacket {
    id: number;
}

interface DatabaseCount extends RowDataPacket {
    total: number;
}

type DatabaseExecutor = typeof conexao | PoolConnection;

export class AnnouncementsServiceError extends Error {

    constructor(
        public readonly statusCode: number,
        message: string
    ) {
        super(message);
        this.name = "AnnouncementsServiceError";
    }
}

// CONSULTA BASE

const ANNOUNCEMENT_FIELDS = `
    a.id_aviso AS id,
    a.fk_empresa AS companyId,
    a.fk_criador AS creatorId,
    u.nome AS creatorName,
    a.titulo AS title,
    a.conteudo AS content,
    a.prioridade AS priority,
    a.abrangencia AS scope,
    a.situacao AS status,
    a.data_publicacao AS publishedAt,
    a.data_expiracao AS expiresAt,
    a.data_criacao AS createdAt,
    a.data_atualizacao AS updatedAt
`;

const ANNOUNCEMENT_SELECT = `
    SELECT ${ANNOUNCEMENT_FIELDS}
    FROM avisos a
    INNER JOIN usuarios u
        ON u.id_usuario = a.fk_criador
        AND u.fk_empresa = a.fk_empresa
`;

const RECEIVED_FROM = `
    FROM avisos_destinatarios d
    INNER JOIN avisos a
        ON a.id_aviso = d.fk_aviso
        AND a.fk_empresa = d.fk_empresa
    INNER JOIN usuarios u
        ON u.id_usuario = a.fk_criador
        AND u.fk_empresa = a.fk_empresa
`;

const RECEIVED_FILTER = `
    WHERE d.fk_empresa = ?
      AND d.fk_usuario = ?
      AND a.situacao = 'PUBLICADO'
      AND a.data_publicacao <= CURRENT_TIMESTAMP
      AND (
          a.data_expiracao IS NULL
          OR a.data_expiracao > CURRENT_TIMESTAMP
      )
`;

export class AnnouncementsService {

    // TRANSAÇÃO

    private async transaction<T>(
        actor: AnnouncementActor,
        operation: (
            connection: PoolConnection
        ) => Promise<T>,
        adminOnly = true
    ): Promise<T> {

        const connection = await conexao.getConnection();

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
                throw new AnnouncementsServiceError(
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
                throw new AnnouncementsServiceError(
                    403,
                    "Permissão inválida para esta operação."
                );
            }

            const result = await operation(connection);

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
        announcementId: number
    ): Promise<void> {

        await connection.execute(
            `INSERT INTO logs_auditoria (
                fk_usuario,
                acao,
                tipo_entidade,
                id_entidade
            )
            VALUES (?, ?, 'AVISO', ?)`,
            [
                actorId,
                action,
                announcementId
            ]
        );
    }

    // BUSCAR AVISO DA EMPRESA

    private async requireAnnouncement(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<Announcement> {

        const [rows] =
            await database.execute<DatabaseAnnouncement[]>(
                `${ANNOUNCEMENT_SELECT}
                 WHERE a.id_aviso = ?
                   AND a.fk_empresa = ?
                 LIMIT 1`,
                [id, companyId]
            );

        const announcement = rows[0];

        if (!announcement) {

            throw new AnnouncementsServiceError(
                404,
                "Aviso não encontrado."
            );
        }

        return announcement;
    }

    // VALIDAR RASCUNHO

    private requireDraft(
        announcement: Announcement
    ): void {

        if (announcement.status !== "RASCUNHO") {

            throw new AnnouncementsServiceError(
                409,
                "Esta operação é permitida somente em rascunhos."
            );
        }
    }

    // VALIDAR DESTINATÁRIOS

    private async validateRecipients(
        connection: PoolConnection,
        companyId: number,
        recipientIds: number[]
    ): Promise<number[]> {

        const ids = [...new Set(recipientIds)];

        if (ids.length === 0) {

            throw new AnnouncementsServiceError(
                400,
                "Selecione pelo menos um destinatário."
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

            throw new AnnouncementsServiceError(
                400,
                "Existem destinatários inválidos ou inativos."
            );
        }

        return users.map(user => user.id);
    }

    // SALVAR DESTINATÁRIOS DO RASCUNHO

    private async saveDraftRecipients(
        connection: PoolConnection,
        announcementId: number,
        companyId: number,
        data: CreateAnnouncement
    ): Promise<void> {

        await connection.execute(
            `DELETE FROM avisos_destinatarios
             WHERE fk_aviso = ?
               AND fk_empresa = ?`,
            [announcementId, companyId]
        );

        if (data.scope === "TODOS") {
            return;
        }

        const ids = await this.validateRecipients(
            connection,
            companyId,
            data.recipientIds ?? []
        );

        for (const userId of ids) {

            await connection.execute(
                `INSERT INTO avisos_destinatarios (
                    fk_empresa,
                    fk_aviso,
                    fk_usuario
                )
                VALUES (?, ?, ?)`,
                [
                    companyId,
                    announcementId,
                    userId
                ]
            );
        }
    }

    // LISTAR AVISOS ADMINISTRATIVOS

    async getAll(
        companyId: number
    ): Promise<Announcement[]> {

        const [rows] =
            await conexao.execute<DatabaseAnnouncement[]>(
                `${ANNOUNCEMENT_SELECT}
                 WHERE a.fk_empresa = ?
                 ORDER BY a.data_criacao DESC,
                          a.id_aviso DESC`,
                [companyId]
            );

        return rows;
    }

    // LISTAR DESTINATÁRIOS

    private async listRecipients(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<AnnouncementRecipient[]> {

        const [rows] =
            await database.execute<DatabaseRecipient[]>(
                `SELECT
                    d.id_aviso_destinatario AS id,
                    d.fk_aviso AS announcementId,
                    d.fk_usuario AS userId,
                    u.nome AS userName,
                    u.email AS userEmail,
                    d.lido AS isRead,
                    d.data_leitura AS readAt,
                    d.data_criacao AS createdAt
                 FROM avisos_destinatarios d
                 INNER JOIN usuarios u
                    ON u.id_usuario = d.fk_usuario
                    AND u.fk_empresa = d.fk_empresa
                 WHERE d.fk_aviso = ?
                   AND d.fk_empresa = ?
                 ORDER BY u.nome ASC`,
                [id, companyId]
            );

        return rows.map(row => ({
            ...row,
            isRead: Boolean(row.isRead)
        }));
    }

    async getRecipients(
        id: number,
        companyId: number
    ): Promise<AnnouncementRecipient[]> {

        await this.requireAnnouncement(
            conexao,
            id,
            companyId
        );

        return this.listRecipients(
            conexao,
            id,
            companyId
        );
    }

    // DETALHES DO AVISO

    private async getDetails(
        database: DatabaseExecutor,
        id: number,
        companyId: number
    ): Promise<AnnouncementDetails> {

        const announcement =
            await this.requireAnnouncement(
                database,
                id,
                companyId
            );

        const recipients =
            await this.listRecipients(
                database,
                id,
                companyId
            );

        const totalRecipients = recipients.length;

        const totalRead = recipients.filter(
            recipient => recipient.isRead
        ).length;

        return {
            ...announcement,
            recipients,
            metrics: {
                totalRecipients,
                totalRead,
                totalUnread: totalRecipients - totalRead,
                readPercentage: totalRecipients > 0
                    ? Math.round(
                        totalRead / totalRecipients * 100
                    )
                    : 0
            }
        };
    }

    async getById(
        id: number,
        companyId: number
    ): Promise<AnnouncementDetails> {

        return this.getDetails(
            conexao,
            id,
            companyId
        );
    }

    // CRIAR RASCUNHO

    async create(
        data: CreateAnnouncement,
        actor: AnnouncementActor
    ): Promise<AnnouncementDetails> {

        return this.transaction(actor, async connection => {

            const [result] =
                await connection.execute<ResultSetHeader>(
                    `INSERT INTO avisos (
                        fk_empresa,
                        fk_criador,
                        titulo,
                        conteudo,
                        prioridade,
                        abrangencia,
                        data_expiracao
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?)`,
                    [
                        actor.companyId,
                        actor.id,
                        data.title,
                        data.content,
                        data.priority,
                        data.scope,
                        data.expiresAt
                            ? new Date(data.expiresAt)
                            : null
                    ]
                );

            const id = result.insertId;

            await this.saveDraftRecipients(
                connection,
                id,
                actor.companyId,
                data
            );

            await this.audit(
                connection,
                actor.id,
                "CRIAR_AVISO",
                id
            );

            return this.getDetails(
                connection,
                id,
                actor.companyId
            );
        });
    }

    // EDITAR RASCUNHO

    async update(
        id: number,
        data: UpdateAnnouncement,
        actor: AnnouncementActor
    ): Promise<AnnouncementDetails> {

        return this.transaction(actor, async connection => {

            const announcement =
                await this.requireAnnouncement(
                    connection,
                    id,
                    actor.companyId
                );

            this.requireDraft(announcement);

            await connection.execute(
                `UPDATE avisos
                 SET titulo = ?,
                     conteudo = ?,
                     prioridade = ?,
                     abrangencia = ?,
                     data_expiracao = ?
                 WHERE id_aviso = ?
                   AND fk_empresa = ?`,
                [
                    data.title,
                    data.content,
                    data.priority,
                    data.scope,
                    data.expiresAt
                        ? new Date(data.expiresAt)
                        : null,
                    id,
                    actor.companyId
                ]
            );

            await this.saveDraftRecipients(
                connection,
                id,
                actor.companyId,
                data
            );

            await this.audit(
                connection,
                actor.id,
                "EDITAR_AVISO",
                id
            );

            return this.getDetails(
                connection,
                id,
                actor.companyId
            );
        });
    }

    // PUBLICAR AVISO

    async publish(
        id: number,
        actor: AnnouncementActor
    ): Promise<PublishAnnouncementResponse> {

        return this.transaction(actor, async connection => {

            const announcement =
                await this.requireAnnouncement(
                    connection,
                    id,
                    actor.companyId
                );

            this.requireDraft(announcement);

            const [expired] =
                await connection.execute<DatabaseId[]>(
                    `SELECT id_aviso AS id
                     FROM avisos
                     WHERE id_aviso = ?
                       AND fk_empresa = ?
                       AND data_expiracao <= CURRENT_TIMESTAMP`,
                    [id, actor.companyId]
                );

            if (expired.length > 0) {

                throw new AnnouncementsServiceError(
                    400,
                    "A data de expiração já passou."
                );
            }

            let recipientIds: number[];

            if (announcement.scope === "TODOS") {

                const [users] =
                    await connection.execute<DatabaseId[]>(
                        `SELECT id_usuario AS id
                         FROM usuarios
                         WHERE fk_empresa = ?
                           AND situacao = 'ATIVO'
                         FOR UPDATE`,
                        [actor.companyId]
                    );

                recipientIds = users.map(user => user.id);

            } else {

                const recipients =
                    await this.listRecipients(
                        connection,
                        id,
                        actor.companyId
                    );

                recipientIds =
                    await this.validateRecipients(
                        connection,
                        actor.companyId,
                        recipients.map(
                            recipient => recipient.userId
                        )
                    );
            }

            if (recipientIds.length === 0) {

                throw new AnnouncementsServiceError(
                    400,
                    "Nenhum destinatário ativo encontrado."
                );
            }

            await connection.execute(
                `DELETE FROM avisos_destinatarios
                 WHERE fk_aviso = ?
                   AND fk_empresa = ?`,
                [id, actor.companyId]
            );

            await connection.execute(
                `UPDATE avisos
                 SET situacao = 'PUBLICADO',
                     data_publicacao = CURRENT_TIMESTAMP
                 WHERE id_aviso = ?
                   AND fk_empresa = ?`,
                [id, actor.companyId]
            );

            for (const userId of recipientIds) {

                await connection.execute(
                    `INSERT INTO avisos_destinatarios (
                        fk_empresa,
                        fk_aviso,
                        fk_usuario
                    )
                    VALUES (?, ?, ?)`,
                    [
                        actor.companyId,
                        id,
                        userId
                    ]
                );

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
                    VALUES (?, ?, 'AVISO', ?, ?, 'AVISO', ?)`,
                    [
                        actor.companyId,
                        userId,
                        announcement.title,
                        "Sua empresa publicou um novo comunicado.",
                        id
                    ]
                );
            }

            await this.audit(
                connection,
                actor.id,
                "PUBLICAR_AVISO",
                id
            );

            return {
                message: "Aviso publicado com sucesso.",
                announcementId: id,
                totalRecipients: recipientIds.length,
                totalNotifications: recipientIds.length
            };
        });
    }

    // ARQUIVAR AVISO

    async archive(
        id: number,
        actor: AnnouncementActor
    ): Promise<Announcement> {

        return this.transaction(actor, async connection => {

            const announcement =
                await this.requireAnnouncement(
                    connection,
                    id,
                    actor.companyId
                );

            if (announcement.status !== "PUBLICADO") {

                throw new AnnouncementsServiceError(
                    409,
                    "Somente avisos publicados podem ser arquivados."
                );
            }

            await connection.execute(
                `UPDATE avisos
                 SET situacao = 'ARQUIVADO'
                 WHERE id_aviso = ?
                   AND fk_empresa = ?`,
                [id, actor.companyId]
            );

            await this.audit(
                connection,
                actor.id,
                "ARQUIVAR_AVISO",
                id
            );

            return this.requireAnnouncement(
                connection,
                id,
                actor.companyId
            );
        });
    }

    // EXCLUIR RASCUNHO

    async delete(
        id: number,
        actor: AnnouncementActor
    ): Promise<void> {

        await this.transaction(actor, async connection => {

            const announcement =
                await this.requireAnnouncement(
                    connection,
                    id,
                    actor.companyId
                );

            this.requireDraft(announcement);

            await connection.execute(
                `DELETE FROM avisos_destinatarios
                 WHERE fk_aviso = ?
                   AND fk_empresa = ?`,
                [id, actor.companyId]
            );

            await connection.execute(
                `DELETE FROM avisos
                 WHERE id_aviso = ?
                   AND fk_empresa = ?`,
                [id, actor.companyId]
            );

            await this.audit(
                connection,
                actor.id,
                "EXCLUIR_AVISO",
                id
            );
        });
    }

    // LISTAR MEUS AVISOS

    async getMyAnnouncements(
        actor: AnnouncementActor
    ): Promise<ReceivedAnnouncement[]> {

        const [rows] =
            await conexao.execute<DatabaseReceivedAnnouncement[]>(
                `SELECT
                    ${ANNOUNCEMENT_FIELDS},
                    d.lido AS isRead,
                    d.data_leitura AS readAt
                 ${RECEIVED_FROM}
                 ${RECEIVED_FILTER}
                 ORDER BY a.data_publicacao DESC,
                          a.id_aviso DESC`,
                [actor.companyId, actor.id]
            );

        return rows.map(row => ({
            ...row,
            isRead: Boolean(row.isRead)
        }));
    }

    // BUSCAR AVISO RECEBIDO

    private async requireReceivedAnnouncement(
        database: DatabaseExecutor,
        id: number,
        actor: AnnouncementActor
    ): Promise<ReceivedAnnouncement> {

        const [rows] =
            await database.execute<DatabaseReceivedAnnouncement[]>(
                `SELECT
                    ${ANNOUNCEMENT_FIELDS},
                    d.lido AS isRead,
                    d.data_leitura AS readAt
                 ${RECEIVED_FROM}
                 ${RECEIVED_FILTER}
                   AND a.id_aviso = ?
                 LIMIT 1`,
                [actor.companyId, actor.id, id]
            );

        const announcement = rows[0];

        if (!announcement) {

            throw new AnnouncementsServiceError(
                404,
                "Aviso não encontrado ou indisponível."
            );
        }

        return {
            ...announcement,
            isRead: Boolean(announcement.isRead)
        };
    }

    async getMyAnnouncementById(
        id: number,
        actor: AnnouncementActor
    ): Promise<ReceivedAnnouncement> {

        return this.requireReceivedAnnouncement(
            conexao,
            id,
            actor
        );
    }

    // CONTAR AVISOS NÃO LIDOS

    async getUnreadCount(
        actor: AnnouncementActor
    ): Promise<UnreadAnnouncementCount> {

        const [rows] =
            await conexao.execute<DatabaseCount[]>(
                `SELECT COUNT(*) AS total
                 ${RECEIVED_FROM}
                 ${RECEIVED_FILTER}
                   AND d.lido = FALSE`,
                [actor.companyId, actor.id]
            );

        return {
            totalUnread: Number(rows[0]?.total ?? 0)
        };
    }

    // MARCAR AVISO COMO LIDO

    async markAsRead(
        id: number,
        actor: AnnouncementActor
    ): Promise<void> {

        await this.transaction(
            actor,
            async connection => {

                await this.requireReceivedAnnouncement(
                    connection,
                    id,
                    actor
                );

                await connection.execute(
                    `UPDATE avisos_destinatarios
                     SET lido = TRUE,
                         data_leitura = CURRENT_TIMESTAMP
                     WHERE fk_aviso = ?
                       AND fk_empresa = ?
                       AND fk_usuario = ?
                       AND lido = FALSE`,
                    [
                        id,
                        actor.companyId,
                        actor.id
                    ]
                );

                await connection.execute(
                    `UPDATE notificacoes
                     SET lida = TRUE,
                         data_leitura = CURRENT_TIMESTAMP
                     WHERE fk_empresa = ?
                       AND fk_usuario = ?
                       AND tipo = 'AVISO'
                       AND tipo_entidade = 'AVISO'
                       AND id_entidade = ?
                       AND lida = FALSE`,
                    [
                        actor.companyId,
                        actor.id,
                        id
                    ]
                );
            },
            false
        );
    }
}

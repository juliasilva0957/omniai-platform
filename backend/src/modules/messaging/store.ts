import type { Pool, PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "../../config/database.js";
import { transaction, type Actor } from "../auth/accounts.js";

export class ChatError extends Error {
    constructor(
        public status = 404,
        message = "Recurso indisponível.",
    ) {
        super(message);
    }
}
export function admin(a: Actor) {
    if (a.role !== "ADMIN") throw new ChatError(403, "Acesso administrativo necessário.");
}
export type DB = Pool | PoolConnection;
export async function rows(db: DB, sql: string, ...args: (string | number | boolean)[]) {
    return (await db.execute<RowDataPacket[]>(sql, args))[0];
}
export async function write(db: DB, sql: string, ...args: (string | number | boolean | null)[]) {
    return (await db.execute<ResultSetHeader>(sql, args))[0];
}
export async function audit(db: DB, a: Actor, action: string, id: number, entity = "CONVERSA") {
    await write(
        db,
        "INSERT INTO logs_auditoria(fk_usuario,acao,tipo_entidade,id_entidade) VALUES (?,?,?,?)",
        a.id,
        action,
        entity,
        id,
    );
}
export async function lockCompany(db: DB, company: number) {
    if (
        !(
            await rows(
                db,
                "SELECT id_empresa FROM empresas WHERE id_empresa=? AND situacao='ATIVA' FOR UPDATE",
                company,
            )
        ).length
    )
        throw new ChatError();
}
export function change<T>(a: Actor, action: (db: PoolConnection) => Promise<T>) {
    return transaction(async (db) => {
        await lockCompany(db, a.companyId);
        if (
            !(
                await rows(
                    db,
                    `SELECT u.id_usuario FROM usuarios u JOIN sessoes s ON s.fk_usuario=u.id_usuario
            AND s.fk_empresa=u.fk_empresa AND s.versao=u.versao_token WHERE u.situacao='ATIVO'
            AND s.id=? AND u.id_usuario=? AND u.fk_empresa=? AND s.revogada_em IS NULL AND s.expira_em>NOW() FOR UPDATE`,
                    a.sessionId,
                    a.id,
                    a.companyId,
                )
            ).length
        )
            throw new ChatError(401);
        return action(db);
    });
}

const membership = `
    JOIN conversas c ON c.id_conversa=p.fk_conversa AND c.fk_empresa=p.fk_empresa
    JOIN canais k ON k.id_canal=c.fk_canal AND k.fk_empresa=c.fk_empresa
    WHERE p.fk_empresa=? AND p.fk_usuario=? AND p.ativo=1 AND c.situacao='ABERTA' AND k.situacao='ATIVO'`;

const scope = " FROM conversas_participantes p " + membership;

export async function members(db: DB, company: number, id: number) {
    return rows(
        db,
        `SELECT u.id_usuario id,u.nome name,p.silenciada muted FROM conversas_participantes p JOIN usuarios u
        ON u.id_usuario=p.fk_usuario AND u.fk_empresa=p.fk_empresa
        WHERE p.fk_empresa=? AND p.fk_conversa=? AND p.ativo=1 AND u.situacao='ATIVO'`,
        company,
        id,
    );
}
export async function access(db: DB, a: Actor, id: number) {
    const [chat] = await rows(
        db,
        `SELECT c.fk_usuario creator,c.tipo kind,p.apos_mensagem boundary,k.provedor provider,
        c.par_direto pair,c.fk_canal channelId` +
            scope +
            " AND p.fk_conversa=?",
        a.companyId,
        a.id,
        id,
    );
    if (!chat) throw new ChatError();
    return chat;
}

export async function conversations(a: Actor, id?: number) {
    const chats = await rows(
        pool,
        `SELECT c.id_conversa id,c.tipo kind,c.titulo title,c.fk_usuario creator,
        k.nome channel,k.provedor provider,p.arquivada archived,p.silenciada muted,
        CASE WHEN k.provedor='WHATSAPP' THEN
          (SELECT DATE_ADD(MAX(m.recebida_em),INTERVAL 24 HOUR) FROM mensagens m
            WHERE m.fk_empresa=p.fk_empresa AND m.fk_conversa=p.fk_conversa AND m.id_mensagem>p.apos_mensagem)
        END replyUntil,
        (SELECT COUNT(*) FROM mensagens_leituras l WHERE l.fk_empresa=p.fk_empresa AND l.fk_conversa=p.fk_conversa
          AND l.fk_usuario=p.fk_usuario AND l.lida_em IS NULL AND l.fk_mensagem>p.apos_mensagem) unread,
        (SELECT JSON_OBJECT('id',m.id_mensagem,'text',LEFT(m.conteudo,120),'at',m.data_envio)
         FROM mensagens m WHERE m.fk_conversa=p.fk_conversa AND m.fk_empresa=p.fk_empresa
         AND m.id_mensagem>p.apos_mensagem ORDER BY m.id_mensagem DESC LIMIT 1) latest` +
            scope +
            (id ? " AND p.fk_conversa=?" : ""),
        a.companyId,
        a.id,
        ...(id ? [id] : []),
    );
    if (!chats.length) return [];
    const people = await rows(
        pool,
        `SELECT cp.fk_conversa chat,u.id_usuario id,u.nome name FROM conversas_participantes cp
        JOIN usuarios u ON u.id_usuario=cp.fk_usuario AND u.fk_empresa=cp.fk_empresa
        WHERE cp.fk_empresa=? AND cp.ativo=1 AND u.situacao='ATIVO' AND cp.fk_conversa IN (${chats.map(() => "?")})`,
        a.companyId,
        ...chats.map((c) => c.id),
    );
    return chats
        .map((c) => {
            const participants = people.filter((u) => u.chat === c.id).map(({ id, name }) => ({ id, name }));
            return {
                ...c,
                id: c.id,
                latest: c.latest,
                unread: Number(c.unread),
                participants,
                title: c.title || participants.find((u) => u.id !== a.id)?.name || "Contato indisponível",
            };
        })
        .sort((a, b) => (b.latest?.id || 0) - (a.latest?.id || 0) || b.id - a.id);
}

export async function invite(db: DB, company: number, id: number, user: number) {
    if (
        !(
            await rows(
                db,
                "SELECT 1 FROM usuarios WHERE fk_empresa=? AND id_usuario=? AND situacao='ATIVO' FOR UPDATE",
                company,
                user,
            )
        ).length
    )
        throw new ChatError();
    await write(
        db,
        `INSERT INTO conversas_participantes(fk_empresa,fk_conversa,fk_usuario,apos_mensagem)
        SELECT ?,?,?,COALESCE(MAX(id_mensagem),0) FROM mensagens WHERE fk_empresa=? AND fk_conversa=?
        ON DUPLICATE KEY UPDATE apos_mensagem=IF(ativo,conversas_participantes.apos_mensagem,VALUES(apos_mensagem)),
        entrada=IF(ativo,entrada,NOW()),ativo=1`,
        company,
        id,
        user,
        company,
        id,
    );
}

export async function notify(db: DB, company: number, id: number, message: number, sender: number) {
    const users = await members(db, company, id);
    for (const u of users) {
        if (u.id === sender) continue;
        await write(
            db,
            `INSERT INTO mensagens_leituras(fk_empresa,fk_conversa,fk_mensagem,fk_usuario) VALUES (?,?,?,?)`,
            company,
            id,
            message,
            u.id,
        );
        if (!u.muted)
            await write(
                db,
                `INSERT INTO notificacoes(fk_empresa,fk_usuario,tipo,titulo,mensagem,tipo_entidade,id_entidade)
            VALUES (?,?,'MENSAGEM','Nova mensagem','Abra a conversa para ler a mensagem.','CONVERSA',?)`,
                company,
                u.id,
                id,
            );
    }
    return users.map((u) => u.id);
}

export async function history(
    a: Actor,
    options: { id?: number; before?: number; limit?: number; q?: string; message?: number },
) {
    const filters: string[] = [];
    const args: (number | string)[] = [a.companyId, a.id];
    for (const [condition, value] of [
        ["m.fk_conversa=?", options.id],
        ["m.id_mensagem<?", options.before],
        ["m.id_mensagem=?", options.message],
        ["LOCATE(?,m.conteudo)>0", options.q],
    ] as const) {
        if (value !== undefined) {
            filters.push(condition);
            args.push(value);
        }
    }
    const limit = options.limit ?? 30;
    const list = await rows(
        pool,
        `SELECT m.id_mensagem id,m.fk_conversa conversationId,m.conteudo text,m.fk_remetente sender,
        COALESCE(u.nome,c.titulo) name,m.data_envio sentAt,
        IF(m.entrega='PENDENTE' AND m.data_envio<NOW()-INTERVAL 2 MINUTE,'INCERTA',m.entrega) delivery,
        (SELECT COUNT(*) FROM mensagens_leituras l JOIN conversas_participantes r ON r.fk_usuario=l.fk_usuario AND r.fk_empresa=l.fk_empresa AND r.fk_conversa=l.fk_conversa AND r.ativo=1 AND l.fk_mensagem>r.apos_mensagem WHERE l.fk_empresa=m.fk_empresa AND l.fk_mensagem=m.id_mensagem
          AND l.lida_em IS NULL) pending
        FROM mensagens m
        LEFT JOIN usuarios u ON u.id_usuario=m.fk_remetente AND u.fk_empresa=m.fk_empresa
        JOIN conversas_participantes p ON p.fk_conversa=m.fk_conversa AND p.fk_empresa=m.fk_empresa
        ` +
            membership +
            `
        AND m.id_mensagem>p.apos_mensagem AND ${filters.join(" AND ")} ORDER BY m.id_mensagem DESC LIMIT ${limit + 1}`,
        ...args,
    );
    return { items: list.slice(0, limit), next: list.length > limit ? list[limit - 1].id : null };
}

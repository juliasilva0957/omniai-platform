import { Router, type RequestHandler, type ErrorRequestHandler } from "express";
import { z } from "zod";
import pool from "../../config/database.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import type { Actor } from "../auth/accounts.js";
import {
    access,
    admin,
    audit,
    change,
    ChatError,
    conversations,
    history,
    invite,
    members,
    notify,
    rows,
    write,
} from "./store.js";
import { refresh } from "./socket.js";
import { configuration, configure, deliver, destination } from "./whatsapp.js";

const router = Router();
const key = z.number().int().positive().max(2147483647);
const param = z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(key);
const name = z.string().trim().min(1).max(100);
const cursor = { before: param.optional(), limit: param.pipe(z.number().max(100)).optional() };
type Input = { a: Actor; id: number; body: unknown; query: unknown; userId: number };
const handle =
    (fn: (input: Input) => Promise<unknown>, status = 200): RequestHandler =>
    async (req, res) => {
        const data = await fn({
            a: res.locals.user,
            id: req.params.id ? param.parse(req.params.id) : 0,
            userId: req.params.userId ? param.parse(req.params.userId) : 0,
            body: req.body,
            query: req.query,
        });
        if (!data) throw new ChatError();
        res.status(status).json(data);
    };
router.use(
    ["/contacts", "/channels", "/conversations", "/messages", "/integrations/whatsapp"],
    authMiddleware,
);
router.get(
    "/integrations/whatsapp",
    handle(({ a }) => configuration(a)),
);
router.put(
    "/integrations/whatsapp",
    handle(({ a, body }) => configure(a, body)),
);
router.get(
    "/contacts",
    handle(({ a }) =>
        rows(
            pool,
            `SELECT id_usuario id,nome name FROM usuarios
    WHERE fk_empresa=? AND situacao='ATIVO' AND id_usuario<>? ORDER BY nome,id_usuario`,
            a.companyId,
            a.id,
        ),
    ),
);
async function channels(a: Actor) {
    return rows(
        pool,
        `SELECT id_canal id,nome name,provedor provider,situacao status FROM canais
        WHERE fk_empresa=? AND (situacao='ATIVO' OR ?) ORDER BY id_canal`,
        a.companyId,
        a.role === "ADMIN",
    );
}
router.get(
    "/channels",
    handle(({ a }) => channels(a)),
);
router.get(
    "/channels/:id",
    handle(async ({ a, id }) => (await channels(a)).find((k) => k.id === id)),
);
router.post(
    "/channels",
    handle(async ({ a, body }) => {
        admin(a);
        const input = z.strictObject({ name }).parse(body);
        if (input.name.toLowerCase() === "whatsapp") throw new ChatError(400, "Nome reservado.");
        const id = await change(a, async (db) => {
            const result = await write(
                db,
                "INSERT INTO canais(fk_empresa,nome,provedor) VALUES (?,?,'INTERNO')",
                a.companyId,
                input.name,
            );
            await audit(db, a, "CRIAR_CANAL", result.insertId, "CANAL");
            return result.insertId;
        });
        refresh(a.companyId, undefined);
        return { id };
    }, 201),
);
router.patch(
    "/channels/:id/status",
    handle(async ({ a, id, body }) => {
        admin(a);
        const { status } = z.strictObject({ status: z.enum(["ATIVO", "INATIVO"]) }).parse(body);
        await change(a, async (db) => {
            if (
                !(await rows(db, "SELECT 1 FROM canais WHERE fk_empresa=? AND id_canal=?", a.companyId, id))
                    .length
            )
                throw new ChatError();
            await write(
                db,
                "UPDATE canais SET situacao=? WHERE fk_empresa=? AND id_canal=?",
                status,
                a.companyId,
                id,
            );
            await audit(db, a, "CANAL_" + status, id, "CANAL");
        });
        refresh(a.companyId, undefined);
        return { id, status };
    }),
);

router.get(
    "/conversations",
    handle(({ a }) => conversations(a)),
);
router.get(
    "/conversations/unread-count",
    handle(async ({ a }) => ({
        totalUnread: (await conversations(a)).reduce((n, c) => n + Number(c.unread), 0),
    })),
);
router.get(
    "/conversations/:id",
    handle(async ({ a, id }) => (await conversations(a, id))[0]),
);
router.post(
    "/conversations",
    handle(async ({ a, body }) => {
        const { channelId, participants, title } = z
            .strictObject({
                channelId: key,
                participants: z.array(key).min(1).max(99),
                title: name.optional(),
            })
            .parse(body);
        const users = [a.id, ...participants];
        if (new Set(users).size !== users.length || (!title && participants.length !== 1))
            throw new ChatError(400, "Revise os participantes.");
        const pair = title
            ? null
            : users
                  .slice()
                  .sort((x, y) => x - y)
                  .join(":");
        const id = await change(a, async (db) => {
            if (
                !(
                    await rows(
                        db,
                        `SELECT 1 FROM canais WHERE fk_empresa=? AND id_canal=? AND situacao='ATIVO' AND provedor='INTERNO'`,
                        a.companyId,
                        channelId,
                    )
                ).length
            )
                throw new ChatError();
            if (pair) {
                const [existing] = await rows(
                    db,
                    "SELECT id_conversa id FROM conversas WHERE fk_empresa=? AND fk_canal=? AND par_direto=?",
                    a.companyId,
                    channelId,
                    pair,
                );
                if (existing) {
                    await access(db, a, existing.id);
                    return existing.id;
                }
            }
            const { insertId } = await write(
                db,
                `INSERT INTO conversas(fk_empresa,fk_canal,fk_usuario,titulo,tipo,par_direto)
            VALUES (?,?,?,?,?,?)`,
                a.companyId,
                channelId,
                a.id,
                title ?? null,
                title ? "GRUPO" : "DIRETA",
                pair,
            );
            for (const u of users) await invite(db, a.companyId, insertId, u);
            await audit(db, a, "CRIAR_CONVERSA", insertId);
            return insertId;
        });
        refresh(a.companyId, users, id);
        return { id };
    }, 201),
);

router.get(
    "/conversations/:id/participants",
    handle(async ({ a, id }) => (await conversations(a, id))[0]?.participants),
);
function membership(add: boolean) {
    return handle(async ({ a, id, body, userId }) => {
        const target = add ? z.strictObject({ userId: key }).parse(body).userId : userId;
        const users = await change(a, async (db) => {
            const chat = await access(db, a, id);
            if (
                chat.kind !== "GRUPO" ||
                (chat.creator !== a.id && a.role !== "ADMIN" && (add || target !== a.id))
            )
                throw new ChatError(403, "Sem permissão.");
            const list = (await members(db, a.companyId, id)).map((u) => u.id);
            if (add) {
                if (list.length >= 100) throw new ChatError(409, "Grupo lotado.");
                await invite(db, a.companyId, id, target);
            } else {
                if (!list.includes(target)) throw new ChatError();
                if (list.length <= 1) throw new ChatError(409, "Mantenha um participante.");
                if (target === chat.creator) {
                    if (target !== a.id) throw new ChatError(403);
                    await write(
                        db,
                        "UPDATE conversas SET fk_usuario=? WHERE fk_empresa=? AND id_conversa=?",
                        list.find((u) => u !== target),
                        a.companyId,
                        id,
                    );
                }
                await write(
                    db,
                    "UPDATE conversas_participantes SET ativo=0,arquivada=0,silenciada=0 WHERE fk_empresa=? AND fk_conversa=? AND fk_usuario=?",
                    a.companyId,
                    id,
                    target,
                );

                await clearAlerts(db, a.companyId, id, target);
            }
            await audit(db, a, (add ? "ADICIONAR_" : "REMOVER_") + target, id);
            return [...list, target];
        });
        refresh(a.companyId, users, id);
        return { id };
    });
}
router.post("/conversations/:id/participants", membership(true));
router.delete("/conversations/:id/participants/:userId", membership(false));
for (const [route, column] of [
    ["archive", "arquivada"],
    ["mute", "silenciada"],
]) {
    router.patch(
        "/conversations/:id/" + route,
        handle(async ({ a, id, body }) => {
            const { enabled } = z.strictObject({ enabled: z.boolean() }).parse(body);
            await change(a, async (db) => {
                await access(db, a, id);
                await write(
                    db,
                    "UPDATE conversas_participantes SET " +
                        column +
                        "=? WHERE fk_empresa=? AND fk_conversa=? AND fk_usuario=?",
                    enabled,
                    a.companyId,
                    id,
                    a.id,
                );
            });
            refresh(a.companyId, [a.id], id);
            return { enabled };
        }),
    );
}
function clearAlerts(db: Parameters<typeof write>[0], company: number, id: number, user: number) {
    return write(
        db,
        `UPDATE notificacoes SET lida=1,data_leitura=NOW() WHERE fk_empresa=? AND fk_usuario=?
        AND tipo_entidade='CONVERSA' AND id_entidade=? AND lida=0`,
        company,
        user,
        id,
    );
}
router.patch(
    "/conversations/:id/read",
    handle(async ({ a, id, body }) => {
        const { throughId } = z.strictObject({ throughId: key.optional() }).parse(body ?? {});
        const users = await change(a, async (db) => {
            const chat = await access(db, a, id);
            const result = await write(
                db,
                `UPDATE mensagens_leituras SET lida_em=NOW() WHERE fk_empresa=? AND fk_conversa=?
            AND fk_usuario=? AND lida_em IS NULL AND fk_mensagem>? AND fk_mensagem<=?`,
                a.companyId,
                id,
                a.id,
                chat.boundary,
                throughId ?? 2147483647,
            );
            if (!result.affectedRows) return [];
            if (
                !(
                    await rows(
                        db,
                        "SELECT 1 FROM mensagens_leituras WHERE fk_empresa=? AND fk_conversa=? AND fk_usuario=? AND lida_em IS NULL AND fk_mensagem>? LIMIT 1",
                        a.companyId,
                        id,
                        a.id,
                        chat.boundary,
                    )
                ).length
            )
                await clearAlerts(db, a.companyId, id, a.id);
            return (await members(db, a.companyId, id)).map((u) => u.id);
        });
        refresh(a.companyId, users, id);
        return { id };
    }),
);
router.get(
    "/messages/search",
    handle(({ a, query }) =>
        history(a, z.strictObject({ ...cursor, q: z.string().trim().min(1).max(100) }).parse(query)),
    ),
);
router.get(
    "/messages/:id",
    handle(async ({ a, id }) => (await history(a, { message: id })).items[0]),
);
router.get(
    "/conversations/:id/messages",
    handle(async ({ a, id, query }) => {
        await access(pool, a, id);
        return history(a, { id, ...z.strictObject(cursor).parse(query) });
    }),
);
router.post(
    "/conversations/:id/messages",
    handle(async ({ a, id, body }) => {
        const { text, clientId } = z
            .strictObject({ text: z.string().trim().min(1).max(4000), clientId: z.uuid() })
            .parse(body);
        const result = await change(a, async (db) => {
            const chat = await access(db, a, id);
            const [prior] = await rows(
                db,
                `SELECT id_mensagem id,conteudo text FROM mensagens
            WHERE fk_empresa=? AND fk_conversa=? AND fk_remetente=? AND chave_cliente=?`,
                a.companyId,
                id,
                a.id,
                clientId,
            );
            if (prior) {
                if (prior.text !== text || prior.id <= chat.boundary)
                    throw new ChatError(409, "Chave de envio já utilizada.");
                return { id: prior.id };
            }
            if (chat.provider === "WHATSAPP") admin(a);
            const target = chat.provider === "WHATSAPP" ? await destination(db, a.companyId, id) : undefined;
            if (!target && (await members(db, a.companyId, id)).length < 2)
                throw new ChatError(409, "Sem destinatários ativos.");
            const { insertId } = await write(
                db,
                `INSERT INTO mensagens(fk_empresa,fk_conversa,fk_remetente,tipo_remetente,conteudo,chave_cliente,entrega)
            VALUES (?,?,?,'USUARIO',?,?,?)`,
                a.companyId,
                id,
                a.id,
                text,
                clientId,
                target ? "PENDENTE" : null,
            );
            const users = await notify(db, a.companyId, id, insertId, a.id);
            return { id: insertId, users, target };
        });
        if (result.target) await deliver(a.companyId, result.id, result.target, text);
        if (result.users) refresh(a.companyId, result.users, id);
        return { id: result.id };
    }, 201),
);
const errors: ErrorRequestHandler = (err, _req, res, next) => {
    if (err instanceof ChatError) res.status(err.status).json({ message: err.message });
    else if (err instanceof z.ZodError) res.status(400).json({ message: "Dados inválidos." });
    else if (err?.code === "ER_DUP_ENTRY") res.status(409).json({ message: "Este registro já existe." });
    else next(err);
};
router.use(errors);
export default router;

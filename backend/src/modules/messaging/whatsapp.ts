import { Router } from "express";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import pool from "../../config/database.js";
import { transaction, type Actor } from "../auth/accounts.js";
import {
    admin,
    audit,
    change,
    ChatError,
    invite,
    lockCompany,
    notify,
    rows,
    write,
    type DB,
} from "./store.js";
import { refresh } from "./socket.js";

const phone = z.string().regex(/^\d{5,30}$/);
const externalId = z.string().regex(/^[!-~]{1,255}$/);
function settings() {
    const {
        WHATSAPP_KEY: key,
        WHATSAPP_APP_SECRET: secret,
        WHATSAPP_VERIFY_TOKEN: verify,
        WHATSAPP_GRAPH_VERSION: version,
    } = process.env;
    if (
        !key ||
        !/^[a-f0-9]{64}$/i.test(key) ||
        key === process.env.MFA_KEY ||
        key === process.env.JWT_SECRET ||
        !secret ||
        secret.length < 16 ||
        secret === verify ||
        !verify ||
        verify.length < 24 ||
        !version ||
        !/^v\d+\.\d+$/.test(version)
    )
        return;
    return { key: Buffer.from(key, "hex"), secret, verify, version };
}
function seal(token: string, aad: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", settings()!.key, iv);
    cipher.setAAD(Buffer.from(aad));
    return Buffer.concat([iv, cipher.update(token, "utf8"), cipher.final(), cipher.getAuthTag()]).toString(
        "base64",
    );
}
function open(value: string, aad: string) {
    const data = Buffer.from(value, "base64");
    const cipher = createDecipheriv("aes-256-gcm", settings()!.key, data.subarray(0, 12));
    cipher.setAAD(Buffer.from(aad));
    cipher.setAuthTag(data.subarray(-16));
    return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString();
}
function graph(id: string, token: string, body?: object) {
    const url =
        "https://graph.facebook.com/" +
        settings()!.version +
        "/" +
        id +
        (body ? "/messages" : "?fields=id,display_phone_number");
    return fetch(url, {
        method: body ? "POST" : "GET",
        redirect: "error",
        signal: AbortSignal.timeout(7000),
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify(body),
    });
}

export async function configuration(a: Actor) {
    admin(a);
    const [config] = await rows(
        pool,
        `SELECT telefone_id phoneId,fk_responsavel owner,fk_canal channelId
        FROM integracoes_whatsapp WHERE fk_empresa=?`,
        a.companyId,
    );
    return { ready: !!settings(), config: config ?? null };
}
export async function configure(a: Actor, body: unknown) {
    admin(a);
    if (!settings()) throw new ChatError(503, "Configure as chaves do WhatsApp no servidor.");
    const { phoneId, token } = z
        .strictObject({ phoneId: phone, token: z.string().regex(/^[!-~]{10,4096}$/) })
        .parse(body);
    try {
        const res = await graph(phoneId, token);
        const data = (await res.json()) as { id?: string; display_phone_number?: string };
        if (!res.ok || data.id !== phoneId || !data.display_phone_number) throw Error();
    } catch {
        throw new ChatError(422, "Não foi possível validar o número e o token com a Meta.");
    }
    await change(a, async (db) => {
        const [current] = await rows(
            db,
            "SELECT * FROM integracoes_whatsapp WHERE fk_empresa=?",
            a.companyId,
        );
        if (current && current.telefone_id !== phoneId)
            throw new ChatError(409, "O número já está vinculado.");
        const channel =
            current?.fk_canal ??
            (
                await write(
                    db,
                    `INSERT INTO canais(fk_empresa,nome,provedor) VALUES (?,'WhatsApp','WHATSAPP')`,
                    a.companyId,
                )
            ).insertId;
        const encrypted = seal(token, a.companyId + "/" + phoneId);
        if (current)
            await write(
                db,
                "UPDATE integracoes_whatsapp SET credencial=? WHERE fk_empresa=?",
                encrypted,
                a.companyId,
            );
        else
            await write(
                db,
                `INSERT INTO integracoes_whatsapp(fk_empresa,fk_canal,fk_responsavel,telefone_id,credencial)
            VALUES (?,?,?,?,?)`,
                a.companyId,
                channel,
                a.id,
                phoneId,
                encrypted,
            );
        await audit(db, a, "CONFIGURAR_WHATSAPP", channel, "CANAL");
    });
    refresh(a.companyId, undefined);
    return configuration(a);
}

export async function destination(db: DB, company: number, id: number) {
    const [target] = await rows(
        db,
        `SELECT i.telefone_id phone,i.credencial secret,SUBSTRING(c.par_direto,4) recipient
        FROM conversas c JOIN integracoes_whatsapp i ON i.fk_empresa=c.fk_empresa AND i.fk_canal=c.fk_canal
        WHERE c.fk_empresa=? AND c.id_conversa=? AND EXISTS(SELECT 1 FROM mensagens m WHERE m.fk_empresa=c.fk_empresa
        AND m.fk_conversa=c.id_conversa AND m.recebida_em>NOW()-INTERVAL 24 HOUR)`,
        company,
        id,
    );
    if (!settings() || !target)
        throw new ChatError(409, "Verifique a configuração e a janela de atendimento de 24 horas.");
    return { phone: target.phone, secret: target.secret, recipient: target.recipient };
}

export async function deliver(
    company: number,
    id: number,
    target: { phone: string; secret: string; recipient: string },
    text: string,
) {
    let state = "INCERTA",
        external: string | null = null;
    try {
        const res = await graph(target.phone, open(target.secret, company + "/" + target.phone), {
            messaging_product: "whatsapp",
            to: target.recipient,
            type: "text",
            text: { body: text },
            biz_opaque_callback_data: String(id),
        });
        if (res.ok) {
            external = z
                .object({ messages: z.array(z.object({ id: externalId })).min(1) })
                .parse(await res.json()).messages[0].id;
            state = "ENVIADA";
        } else if (res.status < 500) state = "FALHOU";
    } catch {
        /* A timeout does not prove rejection. Never resubmit automatically. */
    }
    await write(
        pool,
        `UPDATE mensagens SET entrega=?,id_mensagem_externa=? WHERE fk_empresa=? AND id_mensagem=? AND entrega='PENDENTE'`,
        state,
        external,
        company,
        id,
    );
}

const payload = z.object({
    object: z.literal("whatsapp_business_account"),
    entry: z.array(
        z.object({
            changes: z.array(z.object({ field: z.string(), value: z.unknown() })),
        }),
    ),
});
const valueSchema = z.object({
    metadata: z.object({ phone_number_id: phone }),
    messages: z
        .array(
            z.object({
                type: z.string(),
                from: phone,
                id: externalId,
                timestamp: z.string().regex(/^\d{10}$/),
                text: z.object({ body: z.string().min(1).max(8192) }).optional(),
            }),
        )
        .default([]),
    statuses: z
        .array(
            z.object({ id: externalId, status: z.string(), biz_opaque_callback_data: z.string().optional() }),
        )
        .default([]),
});
const states = new Map([
    ["sent", "ENVIADA"],
    ["delivered", "ENTREGUE"],
    ["read", "LIDA"],
    ["failed", "FALHOU"],
]);
async function receive(value: z.infer<typeof valueSchema>) {
    const phoneId = value.metadata.phone_number_id;
    const [tenant] = await rows(
        pool,
        `SELECT i.fk_empresa company,i.fk_responsavel owner FROM integracoes_whatsapp i JOIN empresas e
        ON e.id_empresa=i.fk_empresa WHERE telefone_id=? AND e.situacao='ATIVA'`,
        phoneId,
    );
    if (!tenant) return;
    const company = tenant.company;
    const updates = await transaction(async (db) => {
        await lockCompany(db, company);
        const [config] = await rows(
            db,
            `SELECT i.fk_canal channel,i.fk_responsavel owner FROM integracoes_whatsapp i
            JOIN canais k ON k.id_canal=i.fk_canal AND k.fk_empresa=i.fk_empresa
            JOIN usuarios u ON u.id_usuario=i.fk_responsavel AND u.fk_empresa=i.fk_empresa
            WHERE i.fk_empresa=? AND i.telefone_id=? AND k.situacao='ATIVO' AND u.situacao='ATIVO' AND u.perfil='ADMINISTRADOR'`,
            company,
            phoneId,
        );
        const changed = new Set<number>();
        if (!config) return changed;
        for (const m of value.messages) {
            if (m.type !== "text" || !m.text?.body.trim()) continue;
            if (
                (
                    await rows(
                        db,
                        "SELECT 1 FROM mensagens WHERE fk_empresa=? AND id_mensagem_externa=?",
                        company,
                        m.id,
                    )
                ).length
            )
                continue;
            const pair = "wa:" + m.from;
            const [found] = await rows(
                db,
                "SELECT id_conversa id FROM conversas WHERE fk_empresa=? AND fk_canal=? AND par_direto=?",
                company,
                config.channel,
                pair,
            );
            let id = found?.id;
            if (!id) {
                await write(
                    db,
                    `INSERT INTO contatos_externos(fk_empresa,fk_canal,identificador,nome) VALUES (?,?,?,?)`,
                    company,
                    config.channel,
                    m.from,
                    "+" + m.from,
                );
                id = (
                    await write(
                        db,
                        `INSERT INTO conversas(fk_empresa,fk_canal,fk_usuario,tipo,titulo,par_direto)
                    VALUES (?,?,?,'DIRETA',?,?)`,
                        company,
                        config.channel,
                        config.owner,
                        "+" + m.from,
                        pair,
                    )
                ).insertId;
                await invite(db, company, id, config.owner);
            }
            const result = await write(
                db,
                `INSERT INTO mensagens(fk_empresa,fk_conversa,tipo_remetente,conteudo,id_mensagem_externa,recebida_em)
                VALUES (?,?,'EXTERNO',?,?,LEAST(NOW(),FROM_UNIXTIME(?)))`,
                company,
                id,
                m.text.body,
                m.id,
                Number(m.timestamp),
            );
            await notify(db, company, id, result.insertId, 0);
            changed.add(id);
        }
        for (const s of value.statuses) {
            const state = states.get(s.status);
            if (!state) continue;
            const local = /^\d{1,10}$/.test(s.biz_opaque_callback_data ?? "")
                ? Number(s.biz_opaque_callback_data)
                : 0;
            const [m] = await rows(
                db,
                `SELECT m.id_mensagem id,m.entrega state,m.fk_conversa chat FROM mensagens m JOIN conversas c
                ON c.id_conversa=m.fk_conversa AND c.fk_empresa=m.fk_empresa WHERE m.fk_empresa=? AND c.fk_canal=? AND m.entrega IS NOT NULL
                AND (m.id_mensagem_externa=? OR (m.id_mensagem=? AND m.id_mensagem_externa IS NULL)) FOR UPDATE`,
                company,
                config.channel,
                s.id,
                local,
            );
            const order = ["PENDENTE", "INCERTA", "ENVIADA", "FALHOU", "ENTREGUE", "LIDA"];
            if (!m || order.indexOf(m.state) >= order.indexOf(state)) continue;
            await write(
                db,
                "UPDATE mensagens SET entrega=?,id_mensagem_externa=? WHERE fk_empresa=? AND id_mensagem=?",
                state,
                s.id,
                company,
                m.id,
            );
            changed.add(m.chat);
        }
        return changed;
    });
    for (const id of updates) refresh(company, [tenant.owner], id);
}
export const webhook = Router();
webhook.get("/", (req, res) => {
    const cfg = settings(),
        challenge = req.query["hub.challenge"];
    if (
        !cfg ||
        req.query["hub.mode"] !== "subscribe" ||
        req.query["hub.verify_token"] !== cfg.verify ||
        typeof challenge !== "string"
    )
        return res.sendStatus(403);
    res.type("text/plain").send(challenge);
});
webhook.post("/", async (req, res) => {
    const cfg = settings(),
        signature = req.get("x-hub-signature-256") ?? "";
    if (
        !cfg ||
        !Buffer.isBuffer(req.body) ||
        !/^sha256=[0-9a-f]{64}$/.test(signature) ||
        !timingSafeEqual(
            Buffer.from(signature.slice(7), "hex"),
            createHmac("sha256", cfg.secret).update(req.body).digest(),
        )
    )
        return res.sendStatus(403);
    let data;
    try {
        data = payload.parse(JSON.parse(req.body.toString("utf8")));
    } catch {
        return res.sendStatus(400);
    }
    for (const entry of data.entry)
        for (const change of entry.changes) {
            if (change.field !== "messages") continue;
            const value = valueSchema.safeParse(change.value);
            if (!value.success) return res.sendStatus(400);
            await receive(value.data);
        }
    res.sendStatus(200);
});

import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID, randomBytes, createHmac } from "node:crypto";
import bcrypt from "bcrypt";
import { io } from "socket.io-client";
import { startFixture } from "./mysql-fixture.mjs";

test("Mensagens, permissões, tempo real e WhatsApp", { timeout: 45000 }, async (t) => {
    const { sql, api, base, connect } = await startFixture(t);
    const pass = randomUUID(),
        hash = await bcrypt.hash(pass, 4);
    for (const id of [1, 2]) {
        await sql.query(
            "INSERT INTO empresas(id_empresa,razao_social,nome_fantasia,cnpj,email) VALUES (?,'Org','Org',?,'x@example.org')",
            [id, String(id).padStart(14, "0")],
        );
        await sql.query("INSERT INTO canais(fk_empresa,nome,provedor) VALUES (?,'Interno','INTERNO')", [id]);
    }
    const tokens = [];
    for (const id of [1, 2, 3, 4, 5]) {
        const email = id + "@teste.example";
        await sql.query(
            "INSERT INTO usuarios(id_usuario,nome,email,senha_hash,perfil,fk_empresa) VALUES (?,?,?,?,?,?)",
            [
                id,
                "Pessoa " + id,
                email,
                hash,
                [1, 4, 5].includes(id) ? "ADMINISTRADOR" : "USUARIO",
                id === 4 ? 2 : 1,
            ],
        );
        tokens.push((await api(null, "/auth/login", "POST", { email, password: pass })).token);
    }
    const [a, b, c, other, admin] = tokens;
    const chat = (token, participants, title) =>
        api(token, "/conversations", "POST", { channelId: 1, participants, title }, 201);
    const send = (token, id, text, clientId = randomUUID(), status = 201) =>
        api(token, "/conversations/" + id + "/messages", "POST", { text, clientId }, status);
    const socket = async (token) => {
        const client = io(base, {
            auth: { token },
            transports: ["websocket"],
            reconnection: false,
            forceNew: true,
        });
        t.after(() => client.close());
        await once(client, "connect", { signal: AbortSignal.timeout(3000) });
        return client;
    };
    const alice = await socket(a),
        bob = await socket(b),
        outsider = await socket(other);
    const leaks = [];
    outsider.on("sync", (id) => leaks.push(id));
    await t.test("Canais e diretório ficam restritos à empresa", async () => {
        assert.deepEqual(
            (await api(a, "/contacts")).map((p) => p.id),
            [2, 3, 5],
        );
        await api(b, "/channels", "POST", { name: "Equipe" }, 403);
        const { id } = await api(a, "/channels", "POST", { name: "Equipe" }, 201);
        await api(other, "/channels/" + id + "/status", "PATCH", { status: "INATIVO" }, 404);
        await api(a, "/channels/" + id + "/status", "PATCH", { status: "INATIVO" });
        await api(b, "/channels/" + id, "GET", undefined, 404);
        await api(a, "/conversations", "POST", { channelId: 1, participants: [4] }, 404);
    });
    const [{ id }, again] = await Promise.all([chat(a, [2]), chat(b, [1])]);
    assert.equal(again.id, id);
    const path = "/conversations/" + id;
    await t.test("Envio concorrente idempotente, persistência e leitura", async () => {
        const key = randomUUID();
        const event = once(bob, "sync", { signal: AbortSignal.timeout(3000) });
        const [first, second] = await Promise.all([send(a, id, "privada", key), send(a, id, "privada", key)]);
        assert.deepEqual(first, second);
        assert.equal((await event)[0], id);
        const typing = once(bob, "typing", { signal: AbortSignal.timeout(3000) });
        alice.emit("typing", id);
        assert.equal((await typing)[0].user, 1);
        const db = await connect();
        try {
            assert.equal((await db.query("SELECT COUNT(*) n FROM mensagens"))[0][0].n, 1);
        } finally {
            await db.end();
        }
        for (const denied of [other, admin, c]) {
            for (const url of [path, path + "/participants", path + "/messages", "/messages/" + first.id])
                await api(denied, url, "GET", undefined, 404);
            assert.equal((await api(denied, "/messages/search?q=privada")).items.length, 0);
            await send(denied, id, "negada", randomUUID(), 404);
        }
        assert.equal((await api(b, "/conversations"))[0].latest.text, "privada");
        assert.equal((await api(b, "/notifications/unread-count")).totalUnread, 1);
        await api(b, path + "/mute", "PATCH", { enabled: true });
        await api(b, path + "/archive", "PATCH", { enabled: true });
        await send(a, id, "outra");
        assert.equal((await api(b, "/notifications/unread-count")).totalUnread, 1);
        assert.equal((await api(b, "/conversations/unread-count")).totalUnread, 2);
        const page = await api(b, path + "/messages?limit=1");
        assert.equal((await api(b, path + "/messages?before=" + page.next)).items[0].id, first.id);
        await api(b, path + "/read", "PATCH", { throughId: first.id });
        assert.equal((await api(b, "/conversations/unread-count")).totalUnread, 1);
        await api(b, path + "/read", "PATCH", {});
        assert.equal((await api(b, "/notifications/unread-count")).totalUnread, 0);
        assert.equal((await api(a, "/messages/" + first.id)).pending, 0);
        assert.equal((await api(a, path)).archived, 0);
    });
    await t.test("Grupo não expõe mensagens anteriores ao ingresso", async () => {
        const group = (await chat(a, [2, 3], "Equipe")).id;
        const url = "/conversations/" + group;
        await api(c, url + "/participants/2", "DELETE", undefined, 403);
        await api(a, url + "/participants/2", "DELETE");
        const hidden = await send(c, group, "reservada");
        await api(b, url, "GET", undefined, 404);
        await api(a, url + "/participants", "POST", { userId: 2 });
        await api(b, "/messages/" + hidden.id, "GET", undefined, 404);
        assert.equal((await api(b, url + "/messages")).items.length, 0);
        assert.equal((await api(b, url)).latest, null);
        await Promise.all([send(a, group, "olá"), send(c, group, "oi")]);
        assert.equal((await api(b, url)).unread, 2);
    });
    await t.test("Cloud API simulada, assinatura, duplicatas, isolamento, resposta e entrega", async () => {
        const secret = randomUUID(),
            verify = randomUUID(),
            token = randomUUID();
        Object.assign(process.env, {
            WHATSAPP_KEY: randomBytes(32).toString("hex"),
            WHATSAPP_APP_SECRET: secret,
            WHATSAPP_VERIFY_TOKEN: verify,
            WHATSAPP_GRAPH_VERSION: "v22.0",
        });
        const fetchReal = globalThis.fetch;
        let sent = 0;
        t.mock.method(globalThis, "fetch", async (url, config) => {
            if (!String(url).startsWith("https://graph.facebook.com/")) return fetchReal(url, config);
            assert.equal(config.headers.Authorization, "Bearer " + token);
            if (config.method === "GET") return Response.json({ id: "123456", display_phone_number: "+55" });
            sent++;
            assert.equal(JSON.parse(config.body).to, "5511999999999");
            return sent === 1
                ? Response.json({ messages: [{ id: "wamid.out" }] })
                : new Response("", { status: 400 });
        });
        const setup = "/integrations/whatsapp",
            config = { phoneId: "123456", token };
        await api(b, setup, "PUT", config, 403);
        await api(a, setup, "PUT", config);
        assert.ok(!JSON.stringify(await api(a, setup)).includes(token));
        assert.ok(
            !(await sql.query("SELECT credencial FROM integracoes_whatsapp"))[0][0].credencial.includes(
                token,
            ),
        );
        assert.equal((await api(other, setup)).config, null);
        await api(other, setup, "PUT", config, 409);
        assert.equal((await api(other, setup)).config, null);
        const url = base + "/webhooks/whatsapp";
        assert.equal(
            await (
                await fetch(url + "?hub.mode=subscribe&hub.verify_token=" + verify + "&hub.challenge=abc")
            ).text(),
            "abc",
        );
        async function post(event, valid = true) {
            const body = JSON.stringify({
                object: "whatsapp_business_account",
                entry: [
                    {
                        changes: [
                            {
                                field: "messages",
                                value: { metadata: { phone_number_id: "123456" }, ...event },
                            },
                        ],
                    },
                ],
            });
            const signature = createHmac("sha256", valid ? secret : "wrong")
                .update(body)
                .digest("hex");
            assert.equal(
                (
                    await fetch(url, {
                        method: "POST",
                        headers: {
                            "content-type": "application/json",
                            "x-hub-signature-256": "sha256=" + signature,
                        },
                        body,
                    })
                ).status,
                valid ? 200 : 403,
            );
        }
        const incoming = {
            messages: [
                {
                    from: "5511999999999",
                    id: "wamid.in",
                    type: "text",
                    text: { body: "Atendimento" },
                    timestamp: String(Math.floor(Date.now() / 1000)),
                },
            ],
        };
        await post(incoming, false);
        assert.equal((await api(a, "/messages/search?q=Atendimento")).items.length, 0);
        await Promise.all([post(incoming), post(incoming)]);
        const found = await api(a, "/messages/search?q=Atendimento");
        assert.equal(found.items.length, 1);
        const wa = found.items[0].conversationId;
        await send(other, wa, "oi", randomUUID(), 404);
        const key = randomUUID(),
            reply = await send(a, wa, "Resposta", key);
        await send(a, wa, "Resposta", key);
        assert.equal(sent, 1);
        for (const status of ["delivered", "read", "sent"])
            await post({ statuses: [{ id: "wamid.out", status }] });
        assert.equal((await api(a, "/messages/" + reply.id)).delivery, "LIDA");
        const failed = await send(a, wa, "teste");
        assert.equal((await api(a, "/messages/" + failed.id)).delivery, "FALHOU");
        await sql.query(
            "UPDATE mensagens SET recebida_em=NOW()-INTERVAL 25 HOUR WHERE fk_conversa=? AND tipo_remetente='EXTERNO'",
            [wa],
        );
        await send(a, wa, "tarde", randomUUID(), 409);
    });
    await t.test("Reconexão recupera o histórico e a suspensão encerra o socket", async () => {
        const peer = await socket(c);
        peer.disconnect();
        const group = (await api(c, "/conversations"))[0];
        await send(a, group.id, "Enquanto estava offline");
        const reconnect = await socket(c);
        assert.equal(
            (await api(c, "/conversations/" + group.id + "/messages")).items[0].text,
            "Enquanto estava offline",
        );
        const ended = once(reconnect, "disconnect", { signal: AbortSignal.timeout(7500) });
        await sql.query("UPDATE usuarios SET situacao='INATIVO' WHERE id_usuario=3");
        reconnect.emit("typing", group.id);
        await ended;
        await api(c, "/conversations", "GET", undefined, 401);
    });
    assert.deepEqual(leaks, []);
    const disconnected = once(bob, "disconnect", { signal: AbortSignal.timeout(7500) });
    await api(b, "/auth/logout", "POST");
    await disconnected;
});

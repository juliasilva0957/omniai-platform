import { existsSync, readFileSync } from "node:fs";
import { config as loadEnv } from "dotenv";
loadEnv({ path: existsSync(".env.test") ? ".env.test" : ".env", quiet: true });
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import mysql from "mysql2/promise";

const tables = ["empresas", "usuarios", "logs_auditoria", "avisos", "avisos_destinatarios",
    "atividades", "atividades_responsaveis", "notificacoes", "canais", "conversas", "conversas_participantes", "mensagens", "mensagens_leituras","integracoes_whatsapp","contatos_externos"];

// Each test file runs in its own Node process. Set DB_NAME before loading the app.
export async function startFixture(t) {
    const { DB_HOST: host, DB_USER: user, DB_PASSWORD: password, DB_NAME: source } = process.env;
    assert.ok(["localhost", "127.0.0.1", "::1"].includes(host), "Use um MySQL local para os testes.");
    assert.ok(source, "Configure DB_NAME.");
    const config = { host, user, password, port: Number(process.env.DB_PORT),
        serverPublicKey: existsSync(".env.mysql-public.pem") ? readFileSync(".env.mysql-public.pem", "utf8") : undefined };
    const schema = "omnia_test_" + randomUUID().replaceAll("-", "");
    const admin = await mysql.createConnection({ ...config, database: source });
    const resources = [];
    t.after(async () => {
        const failures = [];
        for (const release of [...resources.reverse(), () => admin.end()]) {
            try { await release(); } catch (error) { failures.push(error); }
        }
        if (failures.length) throw new AggregateError(failures, "Falha ao limpar banco de testes");
    });

    // CREATE must succeed without IF NOT EXISTS before registering cleanup.
    await admin.query("CREATE DATABASE ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci", [schema]);
    resources.push(async () => {
        assert.match(schema, /^omnia_test_[0-9a-f]{32}$/);
        assert.notEqual(schema, source);
        await admin.query("DROP DATABASE ??", [schema]);
    });
    const connect = () => mysql.createConnection({ ...config, database: schema });
    const sql = await connect();
    resources.push(() => sql.end());
    for (const table of tables) {
        const [[row]] = await admin.query("SHOW CREATE TABLE ??", [table]);
        const ddl = row["Create Table"];
        assert.ok(ddl.startsWith("CREATE TABLE `" + table + "` ("));
        assert.doesNotMatch(ddl, /REFERENCES\s+`[^`]+`\s*\.|DATA DIRECTORY|INDEX DIRECTORY/i);
        await sql.query(ddl.replace(/ AUTO_INCREMENT=\d+/, ""));
    }
    const migration = readFileSync(new URL("../database/migrations/004_account_security.sql", import.meta.url), "utf8");
    for (const statement of migration.split(";").filter(s => s.trim())) await sql.query(statement);
    process.env.NODE_ENV = "test";
    process.env.MFA_KEY = randomBytes(32).toString("hex");
    process.env.DB_NAME = schema;
    process.env.JWT_SECRET = randomUUID();
    const { default: pool } = await import("../dist/config/database.js");
    resources.push(() => pool.end());
    const [[current]] = await pool.query("SELECT DATABASE() AS name");
    assert.equal(current.name, schema);
    const { default: app } = await import("../dist/app.js");
    const { createMessagingServer } = await import("../dist/modules/messaging/socket.js");
    const { server, io } = createMessagingServer(app);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    resources.push(() => new Promise(resolve => io.close(resolve)));
    const base = "http://127.0.0.1:" + server.address().port;
    async function api(token, path, method = "GET", body, expected = 200) {
        const headers = { "Content-Type": "application/json" };
        if (token) headers.Authorization = "Bearer " + token;
        const response = await fetch(base + path, {
            method, body: JSON.stringify(body), headers, signal: AbortSignal.timeout(10000)
        });
        const data = response.headers.get("content-type")?.includes("application/json")
            ? await response.json() : await response.text();
        assert.equal(response.status, expected, method + " " + path + " " + (data.message || response.status));
        return data;
    }
    return { api, sql, connect, base };
}

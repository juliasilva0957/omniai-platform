import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

const config = {
    NODE_ENV: "test", DB_HOST: "127.0.0.1", DB_PORT: "3306",
    DB_USER: "test", DB_NAME: "test", DB_PASSWORD: randomUUID(),
    MFA_KEY: randomBytes(32).toString('hex'), JWT_SECRET: randomUUID(), CORS_ORIGINS: "https://painel.example.test"
};
Object.assign(process.env, config);
const { parseEnv } = await import("../dist/config/env.js");
const { default: app } = await import("../dist/app.js");
const { default: pool } = await import("../dist/config/database.js");
const { AuthService } = await import("../dist/modules/auth/auth.service.js");

test("Configuração falha sem expor valores de segredos", () => {
    for (const invalid of [
        { JWT_SECRET: "curto" }, { MFA_KEY: "curto" }, { DB_PORT: "0" }, { DB_PASSWORD: "" },
        { CORS_ORIGINS: "*" }, { CORS_ORIGINS: "https://portal.test/path" },
        { NODE_ENV: "production", DB_USER: "root" },
        { NODE_ENV: "production", CORS_ORIGINS: undefined },
        { NODE_ENV: "production", CORS_ORIGINS: "http://portal.test" }
    ]) {
        assert.throws(() => parseEnv({ ...config, ...invalid }), error =>
            error.message.includes("Verifique") && !error.message.includes(config.DB_PASSWORD)
                && !error.message.includes("curto"));
    }
    assert.equal(parseEnv({ ...config, NODE_ENV: "production" }).DB_PORT, 3306);
});

test("Proteções HTTP da API", async t => {
    // Use only local stubs. These checks run in CI without database credentials.
    const query = t.mock.method(pool, "execute", async () => {
        throw new Error("Falha simulada SQL " + config.DB_PASSWORD);
    });
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise(resolve => server.close(resolve)));
    const base = "http://127.0.0.1:" + server.address().port;
    const request = (path, options) => fetch(base + path, options);
    const post = body => request("/auth/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: typeof body === "string" ? body : JSON.stringify(body)
    });

    await t.test("Cabeçalhos, cache e CORS", async () => {
        const response = await request("/health", { headers: { Origin: config.CORS_ORIGINS } });
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("access-control-allow-origin"), config.CORS_ORIGINS);
        assert.equal(response.headers.get("x-content-type-options"), "nosniff");
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.equal(response.headers.get("x-powered-by"), null);
        assert.ok(response.headers.get("ratelimit"));
        assert.ok(response.headers.get("content-security-policy"));
        const foreign = await request("/health", { headers: { Origin: "https://outro.example.test" } });
        assert.equal(foreign.headers.get("access-control-allow-origin"), null);
        assert.notEqual(response.headers.get("x-request-id"), foreign.headers.get("x-request-id"));
    });

    await t.test("JSON inválido, limite do corpo e validação antes da consulta", async () => {
        const email = "usuario@example.test";
        for (const payload of ['{"senha":', {}, { email, password: "á".repeat(37) },
            { email, password: "test", role: "ADMIN" }, { email: "sem-email", password: "abc" }]) {
            const response = await post(payload);
            assert.equal(response.status, 400);
            assert.deepEqual(Object.keys(await response.json()), ["message"]);
        }
        assert.equal((await post({ email, password: "x".repeat(102401) })).status, 413);
        assert.equal(query.mock.callCount(), 0);
    });

    await t.test("JWT sem escopo válido ou expiração é rejeitado antes do banco", async () => {
        const claims = { role: "USER", jti: randomUUID(), sub: "1", companyId: 1, tokenVersion: 0,
            iss: "omniai-api", aud: "omniai-web", exp: Math.floor(Date.now() / 1000) + 60 };
        for (const override of [{ iss: "other" }, { aud: "other" }, { exp: 1 }, { exp: undefined }]) {
            const token = jwt.sign(JSON.parse(JSON.stringify({ ...claims, ...override })), config.JWT_SECRET);
            const result = await request("/auth/me", { headers: { Authorization: "Bearer " + token } });
            assert.equal(result.status, 401);
        }
        assert.equal(query.mock.callCount(), 0);
    });

    await t.test("Falha interna retorna referência sem revelar SQL ou credenciais", async sub => {
        const logs = sub.mock.method(console, "error", () => {});
        const response = await post({ email: "falha@example.test", password: "simulada" });
        assert.equal(response.status, 500);
        const body = await response.json();
        assert.equal(body.requestId, response.headers.get("x-request-id"));
        const output = JSON.stringify([body, logs.mock.calls.map(call => call.arguments)]);
        assert.ok(!output.includes(config.DB_PASSWORD) && !output.includes("SQL") && !output.includes("simulada"));
    });

    await t.test("Falhas limitadas por conta normalizada e por IP, sucessos não contam", async sub => {
        const login = sub.mock.method(AuthService.prototype, "login", async ({ password }) =>
            password === "ok" ? { token: "fixture" } : password === "step" ? { mfaRequired: true } : null);
        const email = "pessoa@example.test";
        for (let i = 0; i < 11; i++) assert.equal((await post({ email, password: "ok" })).status, 200);
        assert.equal((await post({ email, password: "step" })).status, 403);
        for (let i = 0; i < 10; i++) assert.equal((await post({ email, password: "erro" })).status, 401);
        const blocked = await post({ email: " PESSOA@example.test ", password: "erro" });
        assert.equal(blocked.status, 429);
        assert.ok(Number(blocked.headers.get("retry-after")) > 0);
        assert.equal(login.mock.callCount(), 22);
        const other = { email: "outra@example.test", password: "ok" };
        assert.equal((await post(other)).status, 200);
        for (let i = 0; i < 30; i++) {
            const { status } = await post({});
            if (status === 429) break;
            assert.equal(status, 400);
        }
        assert.equal((await post(other)).status, 429);
    });
});

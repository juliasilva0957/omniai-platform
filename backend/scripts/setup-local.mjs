import { migrateMessaging } from "./migrate-messaging.mjs";
import { parse } from "dotenv";
import mysql from "mysql2/promise";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const config = parse(readFileSync(".env"));
const { DB_HOST: host, DB_PORT: port, DB_NAME: database } = config;
if (!["localhost", "127.0.0.1"].includes(host) || !/^[a-z0-9_]+$/i.test(database) ||
    process.env.NODE_ENV === "production") throw Error("Use apenas um banco local de desenvolvimento.");

const keyFile = ".env.mysql-public.pem";
const pinned = existsSync(keyFile) ? readFileSync(keyFile, "utf8") : undefined;
const db = await mysql.createConnection({ host, serverPublicKey: pinned, port: Number(port), database,
    user: config.DB_USER, password: config.DB_PASSWORD });
const randomKey = () => randomBytes(32).toString("hex");
const grants = {
    canais: "SELECT,INSERT,UPDATE", conversas: "SELECT,INSERT,UPDATE",
    conversas_participantes: "SELECT,INSERT,UPDATE", mensagens: "SELECT,INSERT,UPDATE",
    contatos_externos: "SELECT,INSERT", integracoes_whatsapp: "SELECT,INSERT,UPDATE",
    mensagens_leituras: "SELECT,INSERT,UPDATE",
    empresas: "SELECT,UPDATE", usuarios: "SELECT,INSERT,UPDATE", logs_auditoria: "INSERT",
    avisos: "SELECT,INSERT,UPDATE,DELETE", avisos_destinatarios: "SELECT,INSERT,UPDATE,DELETE",
    atividades: "SELECT,INSERT,UPDATE", atividades_responsaveis: "SELECT,INSERT,UPDATE,DELETE",
    notificacoes: "SELECT,INSERT,UPDATE", sessoes: "SELECT,INSERT,UPDATE",
    fatores_mfa: "SELECT,INSERT,UPDATE,DELETE", codigos_recuperacao: "SELECT,INSERT,DELETE"
};
try {
    const [[row]] = await db.query("SHOW GLOBAL STATUS LIKE 'Caching_sha2_password_rsa_public_key'");
    const serverPublicKey = row?.Value;
    if (!serverPublicKey?.startsWith("-----BEGIN PUBLIC KEY-----") || (pinned && serverPublicKey !== pinned)) {
        throw Error("Verifique a chave pública local do servidor.");
    }
    if (!pinned) writeFileSync(keyFile, serverPublicKey, { flag: "wx" });
    const migration = readFileSync("database/migrations/004_account_security.sql", "utf8");
    for (const statement of migration.split(";").filter(s => s.trim())) await db.query(statement);
    await migrateMessaging(db);
    for (const role of ["app", "test"]) {
        const file = ".env." + role;
        if (!existsSync(file)) {
            const values = { DB_HOST: host, DB_PORT: port, DB_NAME: database,
                DB_USER: "omnia_" + role + "_" + randomBytes(6).toString("hex"), DB_PASSWORD: randomKey() };
            if (role === "app") Object.assign(values, {
                NODE_ENV: "development", MFA_KEY: randomKey(), JWT_SECRET: randomKey(),
                CORS_ORIGINS: config.CORS_ORIGINS ?? "http://localhost:5173",
                REQUIRE_ADMIN_MFA: config.REQUIRE_ADMIN_MFA ?? "true"
            });
            writeFileSync(file, Object.entries(values).map(([k,v]) => k + "=" + v).join("\n") + "\n",
                { flag: "wx", mode: 0o600 });
        }
        const values = parse(readFileSync(file));
        if (!new RegExp("^omnia_" + role + "_[0-9a-f]{12}$").test(values.DB_USER)
            || values.DB_NAME !== database || values.DB_HOST !== host || values.DB_PORT !== port) {
            throw Error("Verifique a configuração local de " + role);
        }
        await db.query("CREATE USER IF NOT EXISTS ?@'localhost' IDENTIFIED BY ?", [values.DB_USER, values.DB_PASSWORD]);
        const check = await mysql.createConnection({ host, serverPublicKey, port: Number(port),
            user: values.DB_USER, password: values.DB_PASSWORD });
        await check.end();
        for (const [table, permissions] of Object.entries(grants)) {
            const rights = role === "app" ? permissions : "REFERENCES";
            await db.query("GRANT " + rights + " ON ??.?? TO ?@'localhost'", [database, table, values.DB_USER]);
        }
        if (role === "test") {
            await db.query("GRANT CREATE,DROP,ALTER,INDEX,REFERENCES,SELECT,INSERT,UPDATE,DELETE ON `omnia\\_test\\_%`.* TO ?@'localhost'", [values.DB_USER]);
        }
        console.log("Permissões locais aplicadas para " + role);
    }
} catch (error) {
    console.error("Não foi possível preparar o banco local.", error.code ?? (error.message.startsWith("Mapeie") ? error.message : "Verifique a configuração."));
    process.exitCode = 1;
} finally {
    await db.end();
}

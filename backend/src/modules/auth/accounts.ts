import bcrypt from "bcrypt";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";
import pool from "../../config/database.js";
import { env } from "../../config/env.js";
import { checkFactor, digest, enrollment, ownerIds, replaceCodes, verifyStep, type Owner } from "./factors.js";

export type Actor = Owner & { sessionId: string; role: "ADMIN" | "USER" };
export const requiresMfa = (role: string) => role === "ADMIN" && env.REQUIRE_ADMIN_MFA;

export class AccountError extends Error {
    constructor(public status: number, message: string) { super(message); }
}

export async function transaction<T>(action: (db: PoolConnection) => Promise<T>) {
    const db = await pool.getConnection();
    try {
        await db.beginTransaction();
        const result = await action(db);
        await db.commit();
        return result;
    } catch (error) {
        await db.rollback();
        throw error;
    } finally {
        db.release();
    }
}

async function audit(db: PoolConnection, actor: Owner, action: string) {
    await db.execute("INSERT INTO logs_auditoria (fk_usuario,acao,tipo_entidade,id_entidade) VALUES (?,?,'USUARIO',?)",
        [actor.id, action, actor.id]);
}

export function deviceName(agent = "") {
    const browser = /Edg\//.test(agent) ? "Edge" : /Firefox\//.test(agent) ? "Firefox" :
        /Chrome\//.test(agent) ? "Chrome" : /Safari\//.test(agent) ? "Safari" : "Aplicativo";
    const os = ["Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"].find(name => agent.includes(name));
    return os ? browser + " · " + os : browser;
}

export async function overview(actor: Actor) {
    const ids = ownerIds(actor);
    const [[security]] = await pool.execute<RowDataPacket[]>(
        `SELECT EXISTS(SELECT 1 FROM fatores_mfa WHERE fk_usuario=u.id_usuario AND fk_empresa=u.fk_empresa) AS enabled,
          (SELECT COUNT(*) FROM codigos_recuperacao WHERE fk_usuario=u.id_usuario AND fk_empresa=u.fk_empresa AND finalidade='MFA') AS remaining,
          EXISTS(SELECT 1 FROM codigos_recuperacao WHERE fk_usuario=u.id_usuario AND fk_empresa=u.fk_empresa
             AND finalidade='SENHA' AND versao=u.versao_token AND criado_em > NOW()-INTERVAL 90 DAY) AS hasKey
         FROM usuarios u WHERE id_usuario=? AND fk_empresa=?`, ids);
    // Include all active sessions and only the ten most recent closed sessions.
    const sessionQuery = `SELECT s.id,s.dispositivo AS device,s.criada_em AS createdAt,s.expira_em AS expiresAt,
           (s.revogada_em IS NULL AND s.expira_em>NOW() AND s.versao=u.versao_token) AS active
         FROM sessoes s JOIN usuarios u ON u.id_usuario=s.fk_usuario AND u.fk_empresa=s.fk_empresa
         WHERE s.fk_usuario=? AND s.fk_empresa=?`;
    const [sessions] = await pool.execute<RowDataPacket[]>(
        "(" + sessionQuery + " HAVING active=1) UNION ALL (" + sessionQuery +
        " HAVING active=0 ORDER BY createdAt DESC LIMIT 10) ORDER BY createdAt DESC", [...ids, ...ids]);
    return {
        mfa: Boolean(security.enabled), mandatory: requiresMfa(actor.role),
        hasKey: Boolean(security.hasKey), remaining: security.remaining,
        sessions: sessions.filter(s => s.active).map(s => ({ ...s, current: s.id === actor.sessionId })),
        history: sessions.filter(s => !s.active)
    };
}

export async function revoke(actor: Actor, id?: string) {
    return transaction(async db => {
        const [result] = await db.execute<ResultSetHeader>(
            `UPDATE sessoes SET revogada_em=NOW(),inscricao_mfa=NULL WHERE fk_usuario=? AND fk_empresa=?
              AND revogada_em IS NULL AND expira_em>NOW() ${id ? "AND id=?" : ""}`,
            id ? [...ownerIds(actor), id] : ownerIds(actor));
        if (!result.affectedRows && id) throw new AccountError(404, "Sessão não encontrada.");
        await audit(db, actor, id ? "ENCERRAR_SESSAO" : "ENCERRAR_TODAS_SESSOES");
        return { revoked: result.affectedRows };
    });
}

const denied = () => new AccountError(403, "Verifique a senha e o código de segurança.");
export type Action = "setup" | "confirm" | "disable" | "codes" | "key" | "password";
type Input = { password?: string; code?: string; newPassword?: string };

export async function changeSecurity(actor: Actor, action: Action, input: Input) {
    const ids = ownerIds(actor);
    return transaction(async db => {
        const [[account]] = await db.execute<RowDataPacket[]>(
            `SELECT u.senha_hash,u.versao_token,u.email,
                IF(s.inscricao_expira>NOW(),s.inscricao_mfa,NULL) AS pending
             FROM usuarios u JOIN sessoes s ON s.fk_usuario=u.id_usuario AND s.fk_empresa=u.fk_empresa
             WHERE u.id_usuario=? AND u.fk_empresa=? AND s.id=? AND s.versao=u.versao_token
             AND s.revogada_em IS NULL AND s.expira_em>NOW() AND u.situacao='ATIVO' FOR UPDATE`,
            [...ids, actor.sessionId]);
        if (!account) throw denied();
        if (action === "confirm") {
            if (!account.pending) throw new AccountError(400, "Configuração expirada. Gere outro QR Code.");
            const step = verifyStep(account.pending, actor, input.code!);
            if (step === null) throw new AccountError(400, "Código inválido. Confira o autenticador.");
            await db.execute("INSERT INTO fatores_mfa (fk_usuario,fk_empresa,segredo,ultimo_passo) VALUES (?,?,?,?)",
                [...ids, account.pending, step]);
            await db.execute(`UPDATE sessoes SET inscricao_mfa=NULL, inscricao_expira=NULL,
                revogada_em=IF(id=?,NULL,NOW()) WHERE fk_usuario=? AND fk_empresa=? AND revogada_em IS NULL`,
                [actor.sessionId, ...ids]);
            await audit(db, actor, "ATIVAR_MFA");
            return { codes: await replaceCodes(db, actor, "MFA", account.versao_token) };
        }
        if (!await bcrypt.compare(input.password!, account.senha_hash)) throw denied();
        const factor = await checkFactor(db, actor, input.code);
        if (factor === "invalid" || factor === "missing") throw denied();
        if (action === "setup") {
            if (factor !== "off") throw new AccountError(409, "Segundo fator já configurado.");
            const { secret, encrypted, qr } = await enrollment(actor, account.email);
            await db.execute("UPDATE sessoes SET inscricao_mfa=?,inscricao_expira=NOW()+INTERVAL 10 MINUTE WHERE id=? AND fk_usuario=? AND fk_empresa=?",
                [encrypted, actor.sessionId, ...ids]);
            return { secret, qr };
        }
        if (action === "key") {
            const [key] = await replaceCodes(db, actor, "SENHA", account.versao_token);
            await audit(db, actor, "GERAR_CHAVE_SENHA");
            return { key };
        }
        if (action === "password") {
            if (input.newPassword === input.password) throw new AccountError(400, "Escolha uma senha diferente.");
            await changePassword(db, actor, input.newPassword!);
            return { loginRequired: true };
        }
        if (factor === "off") throw denied();
        if (action === "codes") {
            await audit(db, actor, "RENOVAR_CODIGOS_MFA");
            return { codes: await replaceCodes(db, actor, "MFA", account.versao_token) };
        }
        if (action !== "disable") throw denied();
        await db.execute("DELETE FROM fatores_mfa WHERE fk_usuario=? AND fk_empresa=?", ids);
        await db.execute("DELETE FROM codigos_recuperacao WHERE fk_usuario=? AND fk_empresa=? AND finalidade='MFA'", ids);
        await db.execute("UPDATE sessoes SET revogada_em=NOW(),inscricao_mfa=NULL WHERE fk_usuario=? AND fk_empresa=? AND revogada_em IS NULL", ids);
        await audit(db, actor, "DESATIVAR_MFA");
        return { loginRequired: true };
    });
}

async function changePassword(db: PoolConnection, owner: Owner, password: string) {
    const ids = ownerIds(owner);
    await db.execute("UPDATE usuarios SET senha_hash=?,versao_token=versao_token+1 WHERE id_usuario=? AND fk_empresa=?",
        [await bcrypt.hash(password, 12), ...ids]);
    await db.execute("DELETE FROM codigos_recuperacao WHERE fk_usuario=? AND fk_empresa=? AND finalidade='SENHA'", ids);
    await audit(db, owner, "ALTERAR_SENHA");
}

export async function recoverPassword(email: string, key: string, newPassword: string) {
    return transaction(async db => {
        const [[owner]] = await db.execute<(Owner & RowDataPacket)[]>(
            `SELECT u.id_usuario AS id,u.fk_empresa AS companyId FROM codigos_recuperacao c
             JOIN usuarios u ON u.id_usuario=c.fk_usuario AND u.fk_empresa=c.fk_empresa
             JOIN empresas e ON e.id_empresa=u.fk_empresa
             WHERE c.digest=? AND c.finalidade='SENHA' AND c.versao=u.versao_token
             AND c.criado_em>NOW()-INTERVAL 90 DAY AND u.email=? AND u.situacao='ATIVO'
             AND e.situacao='ATIVA' FOR UPDATE`, [digest(key), email]);
        if (!owner) throw new AccountError(400, "Chave inválida ou expirada.");
        await changePassword(db, owner, newPassword);
        return { loginRequired: true };
    });
}

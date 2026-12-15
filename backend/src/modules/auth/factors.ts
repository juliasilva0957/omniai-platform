import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { env } from "../../config/env.js";

export type Owner = { id: number; companyId: number };
export const ownerIds = (owner: Owner) => [owner.id, owner.companyId];
const key = Buffer.from(env.MFA_KEY, "hex");
const aad = (owner: Owner) => Buffer.from(owner.companyId + ":" + owner.id);

function encrypt(secret: string, owner: Owner) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    cipher.setAAD(aad(owner));
    return Buffer.concat([iv, cipher.update(secret, "utf8"), cipher.final(), cipher.getAuthTag()]).toString("base64");
}

function decrypt(envelope: string, owner: Owner) {
    const bytes = Buffer.from(envelope, "base64");
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, 12));
    decipher.setAAD(aad(owner));
    decipher.setAuthTag(bytes.subarray(-16));
    return Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString();
}

export async function enrollment(owner: Owner, email: string) {
    const totp = new TOTP({ issuer: "OmniAI", label: email, secret: new Secret({ size: 20 }) });
    const secret = totp.secret.base32;
    return { secret, encrypted: encrypt(secret, owner), qr: await QRCode.toDataURL(totp.toString()) };
}

export function verifyStep(encrypted: string, owner: Owner, token: string) {
    if (!/^\d{6}$/.test(token)) return null;
    const totp = new TOTP({ secret: decrypt(encrypted, owner) });
    const timestamp = Date.now();
    const delta = totp.validate({ token, timestamp, window: 1 });
    return delta === null ? null : Math.floor(timestamp / 30000) + delta;
}

export const digest = (value: string) => createHash("sha256").update(value.trim().toLowerCase()).digest();

export async function replaceCodes(db: PoolConnection, owner: Owner, purpose: "SENHA" | "MFA", version: number) {
    await db.execute("DELETE FROM codigos_recuperacao WHERE fk_usuario=? AND fk_empresa=? AND finalidade=?",
        [...ownerIds(owner), purpose]);
    const codes = Array.from({ length: purpose === "SENHA" ? 1 : 8 }, () => randomBytes(16).toString("hex"));
    for (const code of codes) {
        await db.execute("INSERT INTO codigos_recuperacao (digest,fk_usuario,fk_empresa,finalidade,versao) VALUES (?,?,?,?,?)",
            [digest(code), ...ownerIds(owner), purpose, version]);
    }
    return codes;
}

// The caller holds the user row lock until the associated action commits.
export async function checkFactor(db: PoolConnection, owner: Owner, token?: string) {
    const ids = ownerIds(owner);
    const [[factor]] = await db.execute<RowDataPacket[]>(
        "SELECT segredo,ultimo_passo FROM fatores_mfa WHERE fk_usuario=? AND fk_empresa=? FOR UPDATE", ids);
    if (!factor) return "off";
    if (!token) return "missing";
    if (/^[a-f0-9]{32}$/i.test(token)) {
        const [result] = await db.execute<ResultSetHeader>(
            "DELETE FROM codigos_recuperacao WHERE digest=? AND fk_usuario=? AND fk_empresa=? AND finalidade='MFA'",
            [digest(token), ...ids]);
        return result.affectedRows === 1 ? "recovery" : "invalid";
    }
    const step = verifyStep(factor.segredo, owner, token);
    if (step === null || step <= factor.ultimo_passo) return "invalid";
    await db.execute("UPDATE fatores_mfa SET ultimo_passo=? WHERE fk_usuario=? AND fk_empresa=?", [step, ...ids]);
    return "valid";
}

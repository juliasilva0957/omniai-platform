import { requiresMfa } from "../modules/auth/accounts.js";

import type {
    Request,
    Response,
    NextFunction
} from "express";

import jwt from "jsonwebtoken";
import { env, jwtScope } from "../config/env.js";
import type { RowDataPacket } from "mysql2";

import conexao from "../config/database.js";

interface DatabaseAuthUser extends RowDataPacket {
    id: number;
    role: "USER" | "ADMIN";
    companyId: number;
    tokenVersion: number;
    enrolled: number;
}

export async function authMiddleware(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {

    const authorization = req.headers.authorization;

    if (!authorization?.startsWith("Bearer ")) {
        res.status(401).json({
            message: "Token de autenticação não fornecido."
        });
        return;
    }

    const token = authorization.slice(7);

    const enrollment = req.baseUrl === "/auth" && ["/security", "/security/setup", "/security/confirm", "/logout"].includes(req.path);
    const actor = await authenticate(token, enrollment);
    if (!actor || actor === "mfa") {
        res.status(actor ? 403 : 401).json({message: actor ? "Ative o segundo fator para continuar." : "Token inválido ou expirado."});
        return;
    }
    res.locals.user = actor;
    next();
}

export async function authenticate(token: string, enrollment = false) {
    let userId: number;
    let tokenCompanyId: number;
    let tokenVersion: number;
    let sessionId: string;

    try {
        const decoded = jwt.verify(token, env.JWT_SECRET, {
            ...jwtScope,
            maxAge: "1h",
            algorithms: ["HS256"]
        });

        if (
            typeof decoded === "string" ||
            !Number.isSafeInteger(decoded.exp) ||
            typeof decoded.jti !== "string" ||
            typeof decoded.sub !== "string" ||
            !/^[1-9]\d*$/.test(decoded.sub) ||
            !Number.isSafeInteger(decoded.companyId) ||
            decoded.companyId <= 0 ||
            !Number.isSafeInteger(decoded.tokenVersion) ||
            decoded.tokenVersion < 0 ||
            (
                decoded.role !== "USER" &&
                decoded.role !== "ADMIN"
            )
        ) {
            return null;
        }

        sessionId = decoded.jti;
        userId = Number(decoded.sub);
        tokenCompanyId = decoded.companyId;
        tokenVersion = decoded.tokenVersion;

        if (!Number.isSafeInteger(userId)) {
            return null;
        }

    } catch {
        return null;
    }

    {
        const [usuarios] =
            await conexao.execute<DatabaseAuthUser[]>(
                `SELECT
                    u.id_usuario AS id,
                    CASE
                        WHEN u.perfil = 'ADMINISTRADOR'
                            THEN 'ADMIN'
                        ELSE 'USER'
                    END AS role,
                    u.fk_empresa AS companyId,
                    u.versao_token AS tokenVersion,
                    (m.fk_usuario IS NOT NULL) AS enrolled
                FROM usuarios u
                INNER JOIN empresas e
                    ON u.fk_empresa = e.id_empresa
                JOIN sessoes s ON s.fk_usuario=u.id_usuario AND s.fk_empresa=u.fk_empresa
                  AND s.versao=u.versao_token AND s.revogada_em IS NULL AND s.expira_em>NOW()
                LEFT JOIN fatores_mfa m ON m.fk_usuario=u.id_usuario AND m.fk_empresa=u.fk_empresa
                WHERE s.id=? AND u.id_usuario = ?
                  AND u.fk_empresa = ?
                  AND u.situacao = 'ATIVO'
                  AND e.situacao = 'ATIVA'
                LIMIT 1`,
                [sessionId, userId, tokenCompanyId]
            );

        const usuario = usuarios[0];

        if (!usuario) {
            return null;
        }

        if (usuario.tokenVersion !== tokenVersion) {
            return null;
        }

        if (requiresMfa(usuario.role) && !usuario.enrolled &&
            !enrollment) {
            return "mfa" as const;
        }
        return {
            sessionId,
            id: usuario.id,
            role: usuario.role,
            companyId: usuario.companyId
        };

    }
}

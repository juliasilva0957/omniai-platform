
import conexao from "../../config/database.js";
import type { RowDataPacket } from "mysql2";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { deviceName, requiresMfa, transaction } from "./accounts.js";
import { checkFactor } from "./factors.js";
import { env, jwtScope } from "../../config/env.js";

import type {
    LoginCredentials,
    AuthUser,
    AuthResponse
} from "./auth.types.js";

interface DatabaseUser extends RowDataPacket {
    id: number;
    name: string;
    email: string;
    role: "USER" | "ADMIN";
    companyId: number | null;
    passwordHash: string | null;
    tokenVersion: number;
}

// Match the password verification cost even when the account is unavailable.
const fallbackHash = bcrypt.hash(randomUUID(), 12);

export class AuthService {

    async login(
        credentials: LoginCredentials, agent?: string
    ): Promise<AuthResponse | { mfaRequired: true } | null> {

        const [usuarios] =
            await conexao.execute<DatabaseUser[]>(
                `SELECT
                    u.id_usuario AS id,
                    u.nome AS name,
                    u.email,
                    CASE
                        WHEN u.perfil = 'ADMINISTRADOR'
                            THEN 'ADMIN'
                        ELSE 'USER'
                    END AS role,
                    u.fk_empresa AS companyId,
                    u.senha_hash AS passwordHash,
                    u.versao_token AS tokenVersion
                FROM usuarios u
                INNER JOIN empresas e
                    ON u.fk_empresa = e.id_empresa
                WHERE u.email = ?
                  AND u.situacao = 'ATIVO'
                  AND e.situacao = 'ATIVA'
                LIMIT 1`,
                [credentials.email]
            );

        const usuario = usuarios[0];

        const hash = usuario?.passwordHash ?? await fallbackHash;
        const valid = await bcrypt.compare(credentials.password, hash);
        if (!valid || !usuario?.passwordHash || usuario.companyId === null) return null;

        const companyId = usuario.companyId;
        return transaction(async db => {
            // Recheck after bcrypt so password, status or role changes invalidate the attempt.
            const [[current]] = await db.execute<RowDataPacket[]>(
                `SELECT u.id_usuario FROM usuarios u JOIN empresas e ON e.id_empresa=u.fk_empresa
                 WHERE u.id_usuario=? AND u.fk_empresa=? AND u.versao_token=? AND u.email=?
                 AND u.situacao='ATIVO' AND e.situacao='ATIVA' FOR UPDATE`,
                [usuario.id, companyId, usuario.tokenVersion, credentials.email]);
            if (!current) return null;
            const user: AuthUser = {
                id: usuario.id, name: usuario.name, email: usuario.email, role: usuario.role, companyId
            };
            const factor = await checkFactor(db, user, credentials.code);
            if (factor === "missing") return { mfaRequired: true as const };
            if (factor === "invalid") return null;
            user.enrollmentRequired = requiresMfa(user.role) && factor === "off";
            const id = randomUUID();
            await db.execute(
                "INSERT INTO sessoes (id,fk_usuario,fk_empresa,versao,dispositivo,expira_em) VALUES (?,?,?,?,?,NOW()+INTERVAL 1 HOUR)",
                [id, user.id, companyId, usuario.tokenVersion, deviceName(agent)]);
            const token = jwt.sign(
                { role: user.role, companyId, tokenVersion: usuario.tokenVersion },
                env.JWT_SECRET,
                { ...jwtScope, jwtid: id, subject: String(user.id), expiresIn: "1h", algorithm: "HS256" }
            );
            return { token, user };
        });
    }
}

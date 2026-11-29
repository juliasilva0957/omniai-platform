
import conexao from "../../config/database.js";

import type {
    RowDataPacket,
    ResultSetHeader,
    PoolConnection
} from "mysql2/promise";

import bcrypt from "bcrypt";

import type {
    User,
    CreateUser,
    UpdateUser,
    AdminContext,
    EditableUserStatus,
    UserAuditAction
} from "./users.types.js";

interface DatabaseUser extends RowDataPacket, User {}

interface DatabaseCompany extends RowDataPacket {
    id: number;
}

export class UsersServiceError extends Error {

    constructor(
        public readonly statusCode: number,
        message: string
    ) {
        super(message);
        this.name = "UsersServiceError";
    }
}

const USER_SELECT = `
    SELECT
        id_usuario AS id,
        nome AS name,
        email,
        CASE
            WHEN perfil = 'ADMINISTRADOR'
                THEN 'ADMIN'
            ELSE 'USER'
        END AS role,
        fk_empresa AS companyId,
        situacao AS status,
        data_criacao AS createdAt,
        data_atualizacao AS updatedAt
    FROM usuarios
`;

export class UsersService {

    // TRANSAÇÃO

    private async transaction<T>(
        admin: AdminContext,
        operation: (
            connection: PoolConnection
        ) => Promise<T>
    ): Promise<T> {

        const connection = await conexao.getConnection();

        try {
            await connection.beginTransaction();

            // Serializa alterações administrativas
            // realizadas na mesma empresa.

            const [empresas] =
                await connection.execute<DatabaseCompany[]>(
                    `SELECT id_empresa AS id
                     FROM empresas
                     WHERE id_empresa = ?
                       AND situacao = 'ATIVA'
                     FOR UPDATE`,
                    [admin.companyId]
                );

            if (!empresas[0]) {
                throw new UsersServiceError(
                    403,
                    "Empresa sem acesso ativo."
                );
            }

            // Confirma que o responsável pela operação
            // continua sendo um administrador ativo.

            const administrator = await this.findUser(
                connection,
                admin.id,
                admin.companyId,
                true
            );

            if (
                !administrator ||
                administrator.role !== "ADMIN" ||
                administrator.status !== "ATIVO"
            ) {
                throw new UsersServiceError(
                    403,
                    "Permissão administrativa inválida."
                );
            }

            const result = await operation(connection);

            await connection.commit();

            return result;

        } catch (error) {
            await connection.rollback();
            throw error;

        } finally {
            connection.release();
        }
    }

    // REGISTRO DE AUDITORIA

    private async audit(
        connection: PoolConnection,
        adminId: number,
        action: UserAuditAction,
        targetId: number
    ): Promise<void> {

        await connection.execute(
            `INSERT INTO logs_auditoria (
                fk_usuario,
                acao,
                tipo_entidade,
                id_entidade
            )
            VALUES (?, ?, ?, ?)`,
            [
                adminId,
                action,
                "USUARIO",
                targetId
            ]
        );
    }

    // BUSCA INTERNA

    private async findUser(
        connection: PoolConnection,
        id: number,
        companyId: number,
        lock = false
    ): Promise<User | null> {

        const [usuarios] =
            await connection.execute<DatabaseUser[]>(
                `${USER_SELECT}
                 WHERE id_usuario = ?
                   AND fk_empresa = ?
                   AND situacao <> 'EXCLUIDO'
                 LIMIT 1
                 ${lock ? "FOR UPDATE" : ""}`,
                [id, companyId]
            );

        return usuarios[0] ?? null;
    }

    // VALIDAÇÃO DE EXISTÊNCIA

    private async requireUser(
        connection: PoolConnection,
        id: number,
        companyId: number
    ): Promise<User> {

        const usuario = await this.findUser(
            connection,
            id,
            companyId,
            true
        );

        if (!usuario) {
            throw new UsersServiceError(
                404,
                "Usuário não encontrado."
            );
        }

        return usuario;
    }

    // PROTEÇÃO DA PRÓPRIA CONTA

    private preventSelfAction(
        admin: AdminContext,
        targetId: number,
        message: string
    ): void {

        if (admin.id === targetId) {
            throw new UsersServiceError(
                403,
                message
            );
        }
    }

    // LISTAR USUÁRIOS

    async getAll(
        companyId: number
    ): Promise<User[]> {

        const [usuarios] =
            await conexao.execute<DatabaseUser[]>(
                `${USER_SELECT}
                 WHERE fk_empresa = ?
                   AND situacao <> 'EXCLUIDO'
                 ORDER BY id_usuario`,
                [companyId]
            );

        return usuarios;
    }

    // CONSULTAR USUÁRIO POR ID

    async getById(
        id: number,
        companyId: number
    ): Promise<User | null> {

        const [usuarios] =
            await conexao.execute<DatabaseUser[]>(
                `${USER_SELECT}
                 WHERE id_usuario = ?
                   AND fk_empresa = ?
                   AND situacao <> 'EXCLUIDO'
                 LIMIT 1`,
                [id, companyId]
            );

        return usuarios[0] ?? null;
    }

    // CADASTRAR USUÁRIO

    async create(
        data: CreateUser,
        admin: AdminContext
    ): Promise<User> {

        if (data.companyId !== admin.companyId) {
            throw new UsersServiceError(
                403,
                "Empresa inválida."
            );
        }

        const passwordHash = await bcrypt.hash(
            data.password,
            12
        );

        const databaseRole =
            data.role === "ADMIN"
                ? "ADMINISTRADOR"
                : "USUARIO";

        return this.transaction(
            admin,
            async (connection) => {

                const [resultado] =
                    await connection.execute<ResultSetHeader>(
                        `INSERT INTO usuarios (
                            nome,
                            email,
                            senha_hash,
                            perfil,
                            fk_empresa,
                            situacao
                        )
                        VALUES (?, ?, ?, ?, ?, 'ATIVO')`,
                        [
                            data.name,
                            data.email,
                            passwordHash,
                            databaseRole,
                            admin.companyId
                        ]
                    );

                await this.audit(
                    connection,
                    admin.id,
                    "CRIAR_USUARIO",
                    resultado.insertId
                );

                return this.requireUser(
                    connection,
                    resultado.insertId,
                    admin.companyId
                );
            }
        );
    }

    // EDITAR USUÁRIO

    async update(
        id: number,
        data: UpdateUser,
        admin: AdminContext
    ): Promise<User> {

        return this.transaction(
            admin,
            async (connection) => {

                const usuario = await this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );

                if (
                    admin.id === id &&
                    data.role !== "ADMIN"
                ) {
                    throw new UsersServiceError(
                        403,
                        "Você não pode remover suas próprias permissões administrativas."
                    );
                }

                const databaseRole =
                    data.role === "ADMIN"
                        ? "ADMINISTRADOR"
                        : "USUARIO";

                const roleChanged =
                    usuario.role !== data.role;

                await connection.execute(
                    `UPDATE usuarios
                     SET
                        nome = ?,
                        email = ?,
                        perfil = ?,
                        versao_token = versao_token + ?
                     WHERE id_usuario = ?
                       AND fk_empresa = ?
                       AND situacao <> 'EXCLUIDO'`,
                    [
                        data.name,
                        data.email,
                        databaseRole,
                        roleChanged ? 1 : 0,
                        id,
                        admin.companyId
                    ]
                );

                await this.audit(
                    connection,
                    admin.id,
                    "EDITAR_USUARIO",
                    id
                );

                return this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );
            }
        );
    }

    // REDEFINIR SENHA

    async updatePassword(
        id: number,
        password: string,
        admin: AdminContext
    ): Promise<void> {

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        await this.transaction(
            admin,
            async (connection) => {

                await this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );

                await connection.execute(
                    `UPDATE usuarios
                     SET
                        senha_hash = ?,
                        versao_token = versao_token + 1
                     WHERE id_usuario = ?
                       AND fk_empresa = ?
                       AND situacao <> 'EXCLUIDO'`,
                    [
                        passwordHash,
                        id,
                        admin.companyId
                    ]
                );

                await this.audit(
                    connection,
                    admin.id,
                    "REDEFINIR_SENHA",
                    id
                );
            }
        );
    }

    // ATIVAR OU DESATIVAR USUÁRIO

    async updateStatus(
        id: number,
        status: EditableUserStatus,
        admin: AdminContext
    ): Promise<User> {

        return this.transaction(
            admin,
            async (connection) => {

                const usuario = await this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );

                if (status === "INATIVO") {
                    this.preventSelfAction(
                        admin,
                        id,
                        "Você não pode desativar sua própria conta."
                    );
                }

                // Evita alterações desnecessárias.

                if (usuario.status === status) {
                    return usuario;
                }

                await connection.execute(
                    `UPDATE usuarios
                     SET
                        situacao = ?,
                        versao_token = versao_token + 1
                     WHERE id_usuario = ?
                       AND fk_empresa = ?
                       AND situacao <> 'EXCLUIDO'`,
                    [
                        status,
                        id,
                        admin.companyId
                    ]
                );

                const action: UserAuditAction =
                    status === "ATIVO"
                        ? "ATIVAR_USUARIO"
                        : "DESATIVAR_USUARIO";

                await this.audit(
                    connection,
                    admin.id,
                    action,
                    id
                );

                return this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );
            }
        );
    }

    // EXCLUSÃO LÓGICA

    async delete(
        id: number,
        admin: AdminContext
    ): Promise<void> {

        await this.transaction(
            admin,
            async (connection) => {

                await this.requireUser(
                    connection,
                    id,
                    admin.companyId
                );

                this.preventSelfAction(
                    admin,
                    id,
                    "Você não pode excluir sua própria conta."
                );

                await connection.execute(
                    `UPDATE usuarios
                     SET
                        situacao = 'EXCLUIDO',
                        data_exclusao = CURRENT_TIMESTAMP,
                        versao_token = versao_token + 1
                     WHERE id_usuario = ?
                       AND fk_empresa = ?
                       AND situacao <> 'EXCLUIDO'`,
                    [
                        id,
                        admin.companyId
                    ]
                );

                await this.audit(
                    connection,
                    admin.id,
                    "EXCLUIR_USUARIO",
                    id
                );
            }
        );
    }
}

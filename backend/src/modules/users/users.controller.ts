
import type {
    Request,
    Response
} from "express";

import {
    UsersService,
    UsersServiceError
} from "./users.service.js";

import type {
    AdminContext
} from "./users.types.js";

const usersService = new UsersService();

// CONTEXTO ADMINISTRATIVO

function getAdminContext(
    res: Response
): AdminContext {

    const user = res.locals.user;

    if (
        !user ||
        typeof user.id !== "number" ||
        !Number.isSafeInteger(user.id) ||
        user.id <= 0 ||
        typeof user.companyId !== "number" ||
        !Number.isSafeInteger(user.companyId) ||
        user.companyId <= 0
    ) {
        throw new UsersServiceError(
            401,
            "Usuário ou empresa não identificados."
        );
    }

    if (user.role !== "ADMIN") {
        throw new UsersServiceError(
            403,
            "Acesso restrito a administradores."
        );
    }

    return {
        id: user.id,
        companyId: user.companyId
    };
}

// VALIDAÇÃO DE ID

function getUserId(
    req: Request
): number {

    const rawId = req.params.id;

    if (
        typeof rawId !== "string" ||
        !/^[1-9]\d*$/.test(rawId)
    ) {
        throw new UsersServiceError(
            400,
            "ID do usuário inválido."
        );
    }

    const id = Number(rawId);

    if (!Number.isSafeInteger(id)) {
        throw new UsersServiceError(
            400,
            "ID do usuário inválido."
        );
    }

    return id;
}

// VALIDAÇÃO DE NOME

function validateName(
    name: unknown
): string {

    if (
        typeof name !== "string" ||
        !name.trim() ||
        name.trim().length > 150
    ) {
        throw new UsersServiceError(
            400,
            "Informe um nome válido de até 150 caracteres."
        );
    }

    return name.trim();
}

// VALIDAÇÃO DE EMAIL

function validateEmail(
    email: unknown
): string {

    if (typeof email !== "string") {
        throw new UsersServiceError(
            400,
            "Email inválido."
        );
    }

    const normalizedEmail =
        email.trim().toLowerCase();

    if (
        normalizedEmail.length > 150 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
            normalizedEmail
        )
    ) {
        throw new UsersServiceError(
            400,
            "Informe um email válido."
        );
    }

    return normalizedEmail;
}

// VALIDAÇÃO DE SENHA

function validatePassword(
    password: unknown
): string {

    if (
        typeof password !== "string" ||
        password.length < 8 ||
        password.length > 72 ||
        Buffer.byteLength(password, "utf8") > 72
    ) {
        throw new UsersServiceError(
            400,
            "A senha deve possuir pelo menos 8 caracteres e no máximo 72 bytes."
        );
    }

    return password;
}

// VALIDAÇÃO DE PERFIL

function validateRole(
    role: unknown
): "USER" | "ADMIN" {

    if (
        role !== "USER" &&
        role !== "ADMIN"
    ) {
        throw new UsersServiceError(
            400,
            "Perfil inválido. Utilize USER ou ADMIN."
        );
    }

    return role;
}

// VALIDAÇÃO DE SITUAÇÃO

function validateStatus(
    status: unknown
): "ATIVO" | "INATIVO" {

    if (
        status !== "ATIVO" &&
        status !== "INATIVO"
    ) {
        throw new UsersServiceError(
            400,
            "Situação inválida. Utilize ATIVO ou INATIVO."
        );
    }

    return status;
}

// TRATAMENTO CENTRALIZADO DE ERROS

function handleError(
    error: unknown,
    res: Response
): void {

    if (error instanceof UsersServiceError) {

        res.status(error.statusCode).json({
            message: error.message
        });

        return;
    }

    if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "ER_DUP_ENTRY"
    ) {
        res.status(409).json({
            message: "Email já cadastrado."
        });

        return;
    }

    console.error(
        "Erro no gerenciamento de usuários:",
        error
    );

    res.status(500).json({
        message: "Erro interno no gerenciamento de usuários."
    });
}

export class UsersController {

    // GET /users

    async getAll(
        _req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const usuarios =
                await usersService.getAll(
                    admin.companyId
                );

            res.status(200).json(usuarios);

        } catch (error) {
            handleError(error, res);
        }
    }

    // GET /users/:id

    async getById(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const id = getUserId(req);

            const usuario =
                await usersService.getById(
                    id,
                    admin.companyId
                );

            if (!usuario) {
                res.status(404).json({
                    message: "Usuário não encontrado."
                });

                return;
            }

            res.status(200).json(usuario);

        } catch (error) {
            handleError(error, res);
        }
    }

    // POST /users

    async create(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const {
                name,
                email,
                password,
                role
            } = req.body ?? {};

            const usuario =
                await usersService.create(
                    {
                        name: validateName(name),
                        email: validateEmail(email),
                        password: validatePassword(password),
                        role: validateRole(role),
                        companyId: admin.companyId
                    },
                    admin
                );

            res.status(201).json(usuario);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PUT /users/:id

    async update(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const id = getUserId(req);

            const {
                name,
                email,
                role
            } = req.body ?? {};

            const usuario =
                await usersService.update(
                    id,
                    {
                        name: validateName(name),
                        email: validateEmail(email),
                        role: validateRole(role)
                    },
                    admin
                );

            res.status(200).json(usuario);

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /users/:id/password

    async updatePassword(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const id = getUserId(req);

            const { password } = req.body ?? {};

            await usersService.updatePassword(
                id,
                validatePassword(password),
                admin
            );

            res.status(200).json({
                message: "Senha redefinida com sucesso."
            });

        } catch (error) {
            handleError(error, res);
        }
    }

    // PATCH /users/:id/status

    async updateStatus(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const id = getUserId(req);

            const { status } = req.body ?? {};

            const usuario =
                await usersService.updateStatus(
                    id,
                    validateStatus(status),
                    admin
                );

            res.status(200).json(usuario);

        } catch (error) {
            handleError(error, res);
        }
    }

    // DELETE /users/:id

    async delete(
        req: Request,
        res: Response
    ): Promise<void> {

        try {
            const admin = getAdminContext(res);

            const id = getUserId(req);

            await usersService.delete(
                id,
                admin
            );

            res.status(200).json({
                message: "Usuário excluído com sucesso."
            });

        } catch (error) {
            handleError(error, res);
        }
    }
}


import { Router } from "express";

import { UsersController } from "./users.controller.js";

import {
    authMiddleware
} from "../../middlewares/auth.middleware.js";

import {
    requireRole
} from "../../middlewares/role.middleware.js";

const router = Router();

const usersController = new UsersController();

// AUTENTICAÇÃO OBRIGATÓRIA

router.use(authMiddleware);

// ACESSO EXCLUSIVO PARA ADMINISTRADORES

router.use(requireRole("ADMIN"));

// LISTAR USUÁRIOS

router.get("/", (req, res) =>
    usersController.getAll(req, res)
);

// CONSULTAR USUÁRIO

router.get("/:id", (req, res) =>
    usersController.getById(req, res)
);

// CADASTRAR USUÁRIO

router.post("/", (req, res) =>
    usersController.create(req, res)
);

// EDITAR USUÁRIO

router.put("/:id", (req, res) =>
    usersController.update(req, res)
);

// REDEFINIR SENHA

router.patch("/:id/password", (req, res) =>
    usersController.updatePassword(req, res)
);

// ATIVAR OU DESATIVAR USUÁRIO

router.patch("/:id/status", (req, res) =>
    usersController.updateStatus(req, res)
);

// EXCLUIR USUÁRIO

router.delete("/:id", (req, res) =>
    usersController.delete(req, res)
);

export default router;

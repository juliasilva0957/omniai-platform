import { Router } from "express";

import {
    NotificationsController
} from "./notifications.controller.js";

import {
    authMiddleware
} from "../../middlewares/auth.middleware.js";

const router = Router();

const notificationsController =
    new NotificationsController();

// AUTENTICAÇÃO OBRIGATÓRIA

router.use(authMiddleware);

// LISTAR NOTIFICAÇÕES

router.get("/", (req, res) =>
    notificationsController.getAll(req, res)
);

// CONTAR NÃO LIDAS

router.get("/unread-count", (req, res) =>
    notificationsController.getUnreadCount(req, res)
);

// MARCAR TODAS COMO LIDAS

router.patch("/read-all", (req, res) =>
    notificationsController.markAllAsRead(req, res)
);

// CONSULTAR NOTIFICAÇÃO

router.get("/:id", (req, res) =>
    notificationsController.getById(req, res)
);

// MARCAR COMO LIDA

router.patch("/:id/read", (req, res) =>
    notificationsController.markAsRead(req, res)
);

export default router;
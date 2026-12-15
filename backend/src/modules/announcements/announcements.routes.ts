import { Router } from "express";

import {
    AnnouncementsController
} from "./announcements.controller.js";

import {
    authMiddleware
} from "../../middlewares/auth.middleware.js";

import {
    requireRole
} from "../../middlewares/role.middleware.js";

const router = Router();

const announcementsController =
    new AnnouncementsController();

// AUTENTICAÇÃO OBRIGATÓRIA

router.use(authMiddleware);

// =========================================
// ROTAS DOS USUÁRIOS AUTENTICADOS
// =========================================

// LISTAR MEUS AVISOS

router.get("/me", (req, res) =>
    announcementsController.getMyAnnouncements(req, res)
);

// CONTAR AVISOS NÃO LIDOS

router.get("/me/unread-count", (req, res) =>
    announcementsController.getUnreadCount(req, res)
);

// CONSULTAR AVISO RECEBIDO

router.get("/me/:id", (req, res) =>
    announcementsController.getMyAnnouncementById(req, res)
);

// MARCAR AVISO COMO LIDO

router.patch("/me/:id/read", (req, res) =>
    announcementsController.markAsRead(req, res)
);

// =========================================
// ROTAS ADMINISTRATIVAS
// =========================================

router.use(requireRole("ADMIN"));

// LISTAR AVISOS

router.get("/", (req, res) =>
    announcementsController.getAll(req, res)
);

// CONSULTAR AVISO

router.get("/:id", (req, res) =>
    announcementsController.getById(req, res)
);

// CRIAR RASCUNHO

router.post("/", (req, res) =>
    announcementsController.create(req, res)
);

// EDITAR RASCUNHO

router.put("/:id", (req, res) =>
    announcementsController.update(req, res)
);

// PUBLICAR AVISO

router.patch("/:id/publish", (req, res) =>
    announcementsController.publish(req, res)
);

// ARQUIVAR AVISO

router.patch("/:id/archive", (req, res) =>
    announcementsController.archive(req, res)
);

// LISTAR DESTINATÁRIOS

router.get("/:id/recipients", (req, res) =>
    announcementsController.getRecipients(req, res)
);

// EXCLUIR RASCUNHO

router.delete("/:id", (req, res) =>
    announcementsController.delete(req, res)
);

export default router;
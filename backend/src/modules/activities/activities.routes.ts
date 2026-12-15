import { Router } from "express";

import {
    ActivitiesController
} from "./activities.controller.js";

import {
    authMiddleware
} from "../../middlewares/auth.middleware.js";

import {
    requireRole
} from "../../middlewares/role.middleware.js";

const router = Router();

const activitiesController =
    new ActivitiesController();

// AUTENTICAÇÃO OBRIGATÓRIA

router.use(authMiddleware);

// =========================================
// ROTAS DOS USUÁRIOS AUTENTICADOS
// =========================================

router.get("/me", (req, res) =>
    activitiesController.getMyActivities(req, res)
);

router.get("/me/summary", (req, res) =>
    activitiesController.getMySummary(req, res)
);

router.get("/me/:id", (req, res) =>
    activitiesController.getMyActivityById(req, res)
);

router.patch("/me/:id/status", (req, res) =>
    activitiesController.updateMyStatus(req, res)
);

// =========================================
// ROTAS ADMINISTRATIVAS
// =========================================

router.use(requireRole("ADMIN"));

router.get("/", (req, res) =>
    activitiesController.getAll(req, res)
);

router.get("/:id", (req, res) =>
    activitiesController.getById(req, res)
);

router.post("/", (req, res) =>
    activitiesController.create(req, res)
);

router.put("/:id", (req, res) =>
    activitiesController.update(req, res)
);

router.patch("/:id/cancel", (req, res) =>
    activitiesController.cancel(req, res)
);

router.get("/:id/responsibles", (req, res) =>
    activitiesController.getResponsibles(req, res)
);

export default router;
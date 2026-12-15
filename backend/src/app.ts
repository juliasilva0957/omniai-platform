import express from "express";
import cors from "cors";

import usersRoutes from "./modules/users/users.routes.js";

import companiesRoutes from "./modules/companies/companies.routes.js";

import authRoutes from "./modules/auth/auth.routes.js";

import announcementsRoutes from "./modules/announcements/announcements.routes.js";

import activitiesRoutes from "./modules/activities/activities.routes.js";

import notificationsRoutes from "./modules/notifications/notifications.routes.js";

const app = express();

// CONFIGURAÇÃO DO EXPRESS

app.use(express.json());

// CONFIGURAÇÃO DO CORS

app.use(
    cors({
        origin: "http://localhost:5173",
        methods: [
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE"
        ],
        allowedHeaders: [
            "Content-Type",
            "Authorization"
        ]
    })
);

// HEALTH CHECK

app.get("/health", (_req, res) => {

    res.status(200).json({
        status: "OK",
        message: "OmniAI está funcionando!",
        timestamp: new Date()
    });
});

// ROTAS

app.use("/users", usersRoutes);

app.use("/companies", companiesRoutes);

app.use("/auth", authRoutes);

app.use("/announcements", announcementsRoutes);

app.use("/activities", activitiesRoutes);

app.use("/notifications", notificationsRoutes);

export default app;

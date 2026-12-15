import messaging from "./modules/messaging/routes.js";
import { webhook } from "./modules/messaging/whatsapp.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { env } from "./config/env.js";
import { apiLimit, handleError, requestContext } from "./middlewares/security.js";
import usersRoutes from "./modules/users/users.routes.js";
import companiesRoutes from "./modules/companies/companies.routes.js";
import authRoutes from "./modules/auth/auth.routes.js";
import announcementsRoutes from "./modules/announcements/announcements.routes.js";
import activitiesRoutes from "./modules/activities/activities.routes.js";
import notificationsRoutes from "./modules/notifications/notifications.routes.js";

const app = express();

// CONFIGURAÇÃO DO EXPRESS

app.disable("x-powered-by");
app.use(requestContext);
app.use(helmet({ strictTransportSecurity: env.NODE_ENV === "production" }));

// CONFIGURAÇÃO DO CORS

app.use(
    cors({
        origin: env.CORS_ORIGINS,
        exposedHeaders: ["X-Request-Id", "Retry-After"],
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

app.use(apiLimit);
app.use("/webhooks/whatsapp", express.raw({type:"application/json", limit:"1mb", inflate:false}), webhook);
app.use(express.json({ limit: "100kb", inflate: false }));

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

app.use(messaging);
app.use((_req, res) => {
    res.status(404).json({ message: "Rota não encontrada." });
});
app.use(handleError);

export default app;

import { createServer } from "node:http";
import type { Express } from "express";
import { Server } from "socket.io";
import { env } from "../../config/env.js";
import pool from "../../config/database.js";
import { authenticate } from "../../middlewares/auth.middleware.js";
import { access, members } from "./store.js";
import type { Actor } from "../auth/accounts.js";

let live: Server | undefined;
const room = (company: number, user: number) => company + "/" + user;
export function refresh(company: number, users: number[] | undefined, id?: number) {
    if (users && !users.length) return;
    live?.to(users ? users.map((u) => room(company, u)) : "company/" + company).emit("sync", id);
}
export function createMessagingServer(app: Express) {
    const server = createServer(app);
    const io = new Server(server, {
        transports: ["websocket"],
        maxHttpBufferSize: 4096,
        allowRequest(req, done) {
            const origin = req.headers.origin;
            done(null, !origin || env.CORS_ORIGINS.includes(origin));
        },
    });
    live = io;
    io.use(async (socket, next) => {
        try {
            const token = socket.handshake.auth.token;
            const actor = typeof token === "string" && (await authenticate(token));
            if (!actor || actor === "mfa") return next(new Error("Sessão inválida"));
            socket.data.actor = actor;
            next();
        } catch {
            next(new Error("Falha ao validar sessão"));
        }
    });
    io.on("connection", (socket) => {
        const a: Actor = socket.data.actor;
        const tenant = "company/" + a.companyId;
        socket.join([tenant, room(a.companyId, a.id)]);
        const presence = () =>
            io
                .to(tenant)
                .emit("presence", [
                    ...new Set(
                        [...(io.sockets.adapter.rooms.get(tenant) ?? [])].map(
                            (s) => io.sockets.sockets.get(s)?.data.actor.id,
                        ),
                    ),
                ]);
        presence();
        async function valid() {
            try {
                const current = await authenticate(socket.handshake.auth.token);
                if (current && current !== "mfa" && current.id === a.id && current.companyId === a.companyId)
                    return true;
            } catch {
                /* fail closed */
            }
            socket.emit("session:revoked");
            socket.disconnect(true);
            return false;
        }
        let pending = false;
        const timer = setInterval(async () => {
            if (pending) return;
            pending = true;
            await valid();
            pending = false;
        }, 5000);
        socket.on("disconnect", () => {
            clearInterval(timer);
            presence();
        });
        let last = 0;
        socket.on("typing", async (id) => {
            if (!Number.isSafeInteger(id) || id <= 0 || Date.now() - last < 800) return;
            last = Date.now();
            try {
                if (!(await valid())) return;
                await access(pool, a, id);
                const users = await members(pool, a.companyId, id);
                if (users.some((u) => u.id === a.id))
                    socket.to(users.map((u) => room(a.companyId, u.id))).emit("typing", { id, user: a.id });
            } catch {
                /* Ignore unavailable conversations. */
            }
        });
    });
    return { server, io };
}

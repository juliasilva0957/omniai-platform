import { createHash, randomUUID } from "node:crypto";
import type { ErrorRequestHandler, Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";

export const requestContext: RequestHandler = (_req, res, next) => {
    res.locals.requestId = randomUUID();
    res.set("X-Request-Id", res.locals.requestId);
    res.set("Cache-Control", "no-store");
    next();
};

const limits = {
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { message: "Muitas solicitações. Tente novamente mais tarde." }
} as const;

export const apiLimit = rateLimit({
    ...limits, windowMs: 60_000, limit: 300, identifier: "api"
});

const loginLimits = {
    requestWasSuccessful: (_req: Request, res: Response) => res.statusCode < 400 || res.locals.mfaChallenge === true,
    ...limits, windowMs: 15 * 60_000, skipSuccessfulRequests: true,
    message: { message: "Muitas tentativas de login. Aguarde e tente novamente." }
};

export const loginIpLimit = rateLimit({
    ...loginLimits, limit: 30, identifier: "login-ip"
});

const credentials = z.strictObject({
    email: z.string().trim().toLowerCase().max(150).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/),
    code: z.string().trim().regex(/^(?:\d{6}|[a-f0-9]{32})$/i).optional(),
    password: z.string().min(1).refine(value => Buffer.byteLength(value) <= 72)
});

export const validateLogin: RequestHandler = (req, res, next) => {
    const result = credentials.safeParse(req.body);
    if (!result.success) {
        res.status(400).json({ message: "Informe email e senha válidos." });
        return;
    }
    req.body = result.data;
    next();
};

// Only use the normalized address after validateLogin. Never store the raw email as a key.
export const loginAccountLimit = rateLimit({
    ...loginLimits, limit: 10, identifier: "login-account",
    keyGenerator: req => createHash("sha256").update(req.body.email).digest("hex")
});

export const handleError: ErrorRequestHandler = (error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status: unknown = error?.status;
    if (status === 400 || status === 413 || status === 415) {
        const messages = {
            400: "Corpo da requisição inválido.",
            413: "Corpo da requisição muito grande.",
            415: "Formato da requisição não suportado."
        };
        res.status(status).json({ message: messages[status] });
        return;
    }
    console.error("Erro interno", {
        requestId: res.locals.requestId, method: req.method, route: req.route?.path
    });
    res.status(500).json({ message: "Erro interno do servidor.", requestId: res.locals.requestId });
};

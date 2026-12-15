import { Router, type RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { AccountError, changeSecurity, overview, recoverPassword, revoke, type Action } from "./accounts.js";
import { passwordGuidance, validPassword } from "./password.js";

const router = Router();
const sensitive = rateLimit({
    windowMs: 15 * 60_000, limit: 10, skipSuccessfulRequests: true,
    standardHeaders: "draft-8", legacyHeaders: false,
    message: { message: "Muitas tentativas. Aguarde 15 minutos." }
});

const password = z.string().min(1).refine(value => Buffer.byteLength(value) <= 72);
const code = z.string().trim().regex(/^(?:\d{6}|[a-f0-9]{32})$/i);
const proof = { password, code: code.optional() };
const newPassword = z.string().refine(validPassword);
const schemas = {
    setup: z.strictObject({ password }),
    confirm: z.strictObject({ code: z.string().regex(/^\d{6}$/) }),
    codes: z.strictObject(proof),
    disable: z.strictObject(proof),
    key: z.strictObject(proof),
    password: z.strictObject({ ...proof, newPassword })
};
const reset = z.strictObject({
    email: z.string().trim().toLowerCase().min(3).max(150),
    key: z.string().trim().regex(/^[a-f0-9]{32}$/i), newPassword
});

const endpoint = (handler: RequestHandler): RequestHandler => async (req, res, next) => {
    try {
        await handler(req, res, next);
    } catch (error) {
        if (error instanceof AccountError) {
            res.status(error.status).json({ message: error.message });
            return;
        }
        next(error);
    }
};

router.post("/recover", sensitive, endpoint(async (req, res) => {
    const result = reset.safeParse(req.body);
    if (!result.success) throw new AccountError(400, "Confira o email e a chave. " + passwordGuidance);
    const { email, key, newPassword } = result.data;
    res.json(await recoverPassword(email, key, newPassword));
}));

router.get("/security", authMiddleware, endpoint(async (_req, res) => {
    res.json(await overview(res.locals.user));
}));
router.post("/logout", authMiddleware, endpoint(async (_req, res) => {
    res.json(await revoke(res.locals.user, res.locals.user.sessionId));
}));
router.delete("/sessions", authMiddleware, endpoint(async (_req, res) => {
    res.json(await revoke(res.locals.user));
}));
router.delete("/sessions/:id", authMiddleware, endpoint(async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) throw new AccountError(400, "Sessão inválida.");
    res.json(await revoke(res.locals.user, id.data));
}));
for (const action of Object.keys(schemas) as Action[]) {
    router.post("/security/" + action, authMiddleware, sensitive, endpoint(async (req, res) => {
        const parsed = schemas[action].safeParse(req.body);
        if (!parsed.success) throw new AccountError(400,
            action === "password" ? passwordGuidance : "Confira a senha e o código informados.");
        res.json(await changeSecurity(res.locals.user, action, parsed.data));
    }));
}

export default router;

import type { Request, Response } from "express";
import { AuthService } from "./auth.service.js";

const authService = new AuthService();

export class AuthController {
    async login(req: Request, res: Response) {
        const result = await authService.login(req.body, req.get("user-agent"));
        if (!result) {
            res.status(401).json({ message: "Email ou senha inválidos." });
            return;
        }
        if ("mfaRequired" in result) {
            res.locals.mfaChallenge = true;
            res.status(403).json({ mfaRequired: true, message: "Informe o código do autenticador." });
            return;
        }
        res.status(200).json(result);
    }
}

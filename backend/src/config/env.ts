import { z } from "zod";
import { existsSync, readFileSync } from "node:fs";
import { config } from "dotenv";

if (process.env.NODE_ENV !== "production" && process.env.NODE_ENV !== "test") {
    config({ path: existsSync(".env.app") ? ".env.app" : ".env", quiet: true });
}
for (const name of ["DB_PASSWORD", "JWT_SECRET", "MFA_KEY", "WHATSAPP_KEY", "WHATSAPP_APP_SECRET", "WHATSAPP_VERIFY_TOKEN"]) {
    const path = process.env[name + "_FILE"];
    if (path) process.env[name] = readFileSync(path, "utf8").trimEnd();
}

const origin = z.string().trim().refine(value => {
    try {
        const url = new URL(value);
        return ["https:", "http:"].includes(url.protocol) && url.origin === value;
    } catch {
        return false;
    }
});

const schema = z.object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    DB_HOST: z.string().trim().min(1),
    DB_PORT: z.coerce.number().int().min(1).max(65535),
    DB_USER: z.string().trim().min(1),
    DB_PASSWORD: z.string().min(1),
    DB_NAME: z.string().trim().min(1),
    REQUIRE_ADMIN_MFA: z.enum(["true", "false"]).optional(),
    MFA_KEY: z.string().regex(/^[a-f0-9]{64}$/i),
    JWT_SECRET: z.string().min(32).refine(value => value === value.trim()),
    CORS_ORIGINS: z.string().transform(value => value.split(",")).pipe(z.array(origin)).optional()
}).superRefine((config, ctx) => {
    if (config.MFA_KEY === config.JWT_SECRET) {
        ctx.addIssue({ code: "custom", path: ["MFA_KEY"], message: "Use uma chave independente" });
    }
    if (config.NODE_ENV !== "production") return;
    if (!config.CORS_ORIGINS?.every(value => value.startsWith("https://"))) {
        ctx.addIssue({ code: "custom", path: ["CORS_ORIGINS"], message: "HTTPS obrigatório" });
    }
    if (config.DB_USER.toLowerCase() === "root") {
        ctx.addIssue({ code: "custom", path: ["DB_USER"], message: "Use uma conta da aplicação" });
    }
});

export function parseEnv(input: NodeJS.ProcessEnv) {
    const result = schema.safeParse(input);
    if (!result.success) {
        const fields = result.error.issues.map(issue => issue.path[0]);
        throw new Error("Verifique as variáveis de ambiente " + [...new Set(fields)].join(", "));
    }
    return {
        ...result.data,
        REQUIRE_ADMIN_MFA: result.data.NODE_ENV === "production" ||
            (result.data.REQUIRE_ADMIN_MFA ?? (result.data.NODE_ENV === "test" ? "false" : "true")) === "true",
        CORS_ORIGINS: result.data.CORS_ORIGINS ?? ["http://localhost:5173"]
    };
}

export const env = parseEnv(process.env);
export const jwtScope = { issuer: "omniai-api", audience: "omniai-web" } as const;

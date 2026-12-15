import { existsSync, readFileSync } from "node:fs";

import mysql from "mysql2/promise";
import { env } from "./env.js";

const conexao = mysql.createPool({
    host: env.DB_HOST,
    serverPublicKey: env.NODE_ENV !== "production" && existsSync(".env.mysql-public.pem")
        ? readFileSync(".env.mysql-public.pem", "utf8") : undefined,
    ssl: env.NODE_ENV === "production" ? { rejectUnauthorized: true } : undefined,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    waitForConnections: true,
    connectionLimit: 10
});

export default conexao;

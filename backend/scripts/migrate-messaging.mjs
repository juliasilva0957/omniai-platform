import { readFileSync } from "node:fs";

// MySQL commits DDL implicitly. Check all original tables before the first ALTER
// and allow a partially completed migration to resume without touching old rows.
export async function migrateMessaging(db) {
    const pending = new Set();
    for (const table of ["canais", "conversas", "mensagens"]) {
        const [columns] = await db.query("SHOW COLUMNS FROM ?? LIKE 'fk_empresa'", [table]);
        if (columns.length) continue;
        const [rows] = await db.query("SELECT 1 FROM ?? LIMIT 1", [table]);
        if (rows.length) throw new Error("Mapeie os registros existentes antes de migrar " + table);
        pending.add(table);
    }
    const sql = readFileSync(new URL("../database/migrations/005_messaging_center.sql", import.meta.url), "utf8");
    for (const statement of sql.replace(/^--.*$/gm, "").split(";").map(s => s.trim()).filter(Boolean)) {
        const table = /^ALTER TABLE (\w+)/.exec(statement)?.[1];
        if (!table || pending.has(table)) await db.query(statement);
    }
    const wa = readFileSync(new URL("../database/migrations/006_whatsapp.sql", import.meta.url), "utf8");
    const [delivery] = await db.query("SHOW COLUMNS FROM mensagens LIKE 'entrega'");
    for (const statement of wa.split(";").map(s => s.trim()).filter(Boolean)) {
        if (!delivery.length || !statement.startsWith("ALTER")) await db.query(statement);
    }
}

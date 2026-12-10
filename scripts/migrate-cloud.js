// Aplica os mesmos arquivos SQL versionados ao SQLite remoto (Turso).
import { createClient } from "@libsql/client";
import { readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";

if (!process.env.TURSO_DATABASE_URL)
  throw new Error(
    "Configure TURSO_DATABASE_URL e TURSO_AUTH_TOKEN no servidor.",
  );
const db = createClient({
  url: process.env.TURSO_DATABASE_URL,
  authToken: process.env.TURSO_AUTH_TOKEN,
});
try {
  await db.execute("PRAGMA foreign_keys = ON");
  await db.execute(
    'CREATE TABLE IF NOT EXISTS "PulseMigration" ("name" TEXT PRIMARY KEY, "checksum" TEXT NOT NULL, "appliedAt" TEXT NOT NULL)',
  );
  const root = new URL("../backend/prisma/migrations/", import.meta.url);
  for (const directory of readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const sql = readFileSync(
      new URL(`${directory.name}/migration.sql`, root),
      "utf8",
    );
    const checksum = createHash("sha256").update(sql).digest("hex");
    const previous = await db.execute({
      sql: 'SELECT "checksum" FROM "PulseMigration" WHERE "name" = ?',
      args: [directory.name],
    });
    if (previous.rows.length) {
      if (previous.rows[0].checksum !== checksum)
        throw new Error(
          `Migration já aplicada foi alterada: ${directory.name}`,
        );
      continue;
    }
    // Os SQLs deste projeto são DDL simples, sem triggers ou ponto e vírgula em strings.
    const statements = sql
      .split(";")
      .map((text) => text.trim())
      .filter(Boolean);
    await db.batch(
      [
        ...statements.map((text) => ({ sql: text, args: [] })),
        {
          sql: 'INSERT INTO "PulseMigration" ("name", "checksum", "appliedAt") VALUES (?, ?, ?)',
          args: [directory.name, checksum, new Date().toISOString()],
        },
      ],
      "write",
    );
    console.log(`Migration aplicada: ${directory.name}`);
  }
} finally {
  db.close();
}

import { existsSync, mkdirSync, openSync, closeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve, dirname } from "node:path";
import { spawnSync } from "node:child_process";

// Inicializa somente arquivos novos. O banco existente nunca é apagado.
const url = process.env.DATABASE_URL;
if (!url?.startsWith("file:"))
  throw new Error("Configure uma DATABASE_URL SQLite no .env.");
const schemaDirectory = fileURLToPath(
  new URL("../backend/prisma/", import.meta.url),
);
const database = resolve(schemaDirectory, url.slice(5));
if (!existsSync(database)) {
  mkdirSync(dirname(database), { recursive: true });
  closeSync(openSync(database, "wx"));
}
const result = spawnSync(
  process.execPath,
  [
    "node_modules/prisma/build/index.js",
    "migrate",
    "deploy",
    "--schema",
    "backend/prisma/schema.prisma",
  ],
  { stdio: "inherit" },
);
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

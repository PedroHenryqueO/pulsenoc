import { PrismaClient } from "@prisma/client";
import { PrismaLibSQL } from "@prisma/adapter-libsql";
// Uma conexão compartilhada pelos models e pelo seed.
// Sem TURSO_DATABASE_URL, a execução local continua usando SQLite e migrations.
const adapter = process.env.TURSO_DATABASE_URL
  ? new PrismaLibSQL({
      url: process.env.TURSO_DATABASE_URL,
      authToken: process.env.TURSO_AUTH_TOKEN,
    })
  : undefined;
export const prisma = new PrismaClient(adapter ? { adapter } : {});

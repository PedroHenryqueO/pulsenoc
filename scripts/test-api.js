// Integração real: banco isolado, HTTP, autenticação, relacionamentos e reinício.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

mkdirSync(".tools", { recursive: true });
const databaseUrl = `file:${resolve(".tools", `api-test-${Date.now()}.db`).replaceAll("\\", "/")}`;
const secret = randomBytes(32).toString("hex");
const env = {
  ...process.env,
  PORT: "3012",
  DATABASE_URL: databaseUrl,
  JWT_SECRET: secret,
  JWT_EXPIRES_IN: "1h",
};
const migrated = spawnSync(process.execPath, ["scripts/migrate.js"], {
  env,
  encoding: "utf8",
});
assert.equal(migrated.status, 0, migrated.stdout + migrated.stderr);
const base = "http://127.0.0.1:3012";
let server,
  output = "",
  checks = 0;
async function start() {
  output = "";
  server = spawn(process.execPath, ["backend/src/server.js"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (data) => {
    output += data;
  });
  server.stderr.on("data", (data) => {
    output += data;
  });
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const response = await fetch(`${base}/api/health`);
      if (response.ok) return;
    } catch {}
    if (server.exitCode !== null) throw new Error(output);
    await setTimeout(100);
  }
  throw new Error(`O servidor não iniciou: ${output}`);
}
async function stop() {
  if (!server || server.exitCode !== null) return;
  const exited = new Promise((resolve) => server.once("exit", resolve));
  server.kill();
  await exited;
}
async function call(path, expected, { method = "GET", token, body, raw } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(base + path, {
    method,
    headers,
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  const text = await response.text();
  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${response.status} ${text}`,
  );
  checks++;
  return text ? JSON.parse(text) : null;
}
const credentials = {
  email: "teste-a@pulsenoc.example",
  password: "TestePulse123!",
};
try {
  await start();
  for (const path of ["/api/devices", "/api/alerts", "/api/auth/me"])
    await call(path, 401);
  await call("/api/auth/register", 400, {
    method: "POST",
    body: { name: "Teste", email: "invalido", password: "123" },
  });
  const user = await call("/api/auth/register", 201, {
    method: "POST",
    body: { name: "Conta A", ...credentials },
  });
  assert.equal("passwordHash" in user, false);
  await call("/api/auth/register", 409, {
    method: "POST",
    body: { name: "Conta repetida", ...credentials },
  });
  await call("/api/auth/login", 401, {
    method: "POST",
    body: { ...credentials, password: "SenhaErrada123!" },
  });
  const { token } = await call("/api/auth/login", 200, {
    method: "POST",
    body: credentials,
  });
  await call("/api/auth/me", 200, { token });
  await call("/api/devices", 401, { token: token + "adulterado" });
  const expired = jwt.sign({}, secret, {
    subject: String(user.id),
    issuer: "pulsenoc",
    expiresIn: -10,
  });
  await call("/api/devices", 401, { token: expired });
  const deviceData = {
    name: "SW-TESTE",
    ip: "192.168.20.1",
    type: "Switch",
    location: "Sala de testes",
    status: "online",
  };
  await call("/api/devices", 400, {
    method: "POST",
    token,
    body: { ...deviceData, ip: 42 },
  });
  await call("/api/devices", 400, {
    method: "POST",
    token,
    body: { ...deviceData, userId: 999 },
  });
  const device = await call("/api/devices", 201, {
    method: "POST",
    token,
    body: deviceData,
  });
  await call(`/api/devices/${device.id}`, 200, { token });
  await call("/api/devices", 409, { method: "POST", token, body: deviceData });
  const updated = await call(`/api/devices/${device.id}`, 200, {
    method: "PATCH",
    token,
    body: { status: "offline" },
  });
  assert.equal(updated.status, "offline");
  await call(`/api/devices/${device.id}`, 400, {
    method: "PATCH",
    token,
    body: {},
  });
  await call("/api/devices/abc", 400, { token });
  const alert = await call("/api/alerts", 201, {
    method: "POST",
    token,
    body: {
      deviceId: String(device.id),
      message: "Teste de vínculo",
      severity: "critical",
      status: "open",
    },
  });
  await call(`/api/alerts/${alert.id}`, 200, { token });
  await call(`/api/devices/${device.id}`, 409, { method: "DELETE", token });
  await call(`/api/alerts/${alert.id}`, 400, {
    method: "PATCH",
    token,
    body: { status: "qualquer" },
  });
  await call("/api/auth/register", 201, {
    method: "POST",
    body: {
      name: "Conta B",
      email: "teste-b@pulsenoc.example",
      password: credentials.password,
    },
  });
  const second = await call("/api/auth/login", 200, {
    method: "POST",
    body: { email: "teste-b@pulsenoc.example", password: credentials.password },
  });
  assert.deepEqual(
    await call("/api/devices", 200, { token: second.token }),
    [],
  );
  assert.deepEqual(await call("/api/alerts", 200, { token: second.token }), []);
  for (const method of ["GET", "PATCH", "DELETE"]) {
    await call(`/api/devices/${device.id}`, 404, {
      method,
      token: second.token,
      body: method === "PATCH" ? { status: "online" } : undefined,
    });
    await call(`/api/alerts/${alert.id}`, 404, {
      method,
      token: second.token,
      body: method === "PATCH" ? { status: "resolved" } : undefined,
    });
  }
  await call("/api/alerts", 404, {
    method: "POST",
    token: second.token,
    body: {
      deviceId: device.id,
      message: "Acesso indevido",
      severity: "info",
      status: "open",
    },
  });
  const resolved = await call(`/api/alerts/${alert.id}`, 200, {
    method: "PATCH",
    token,
    body: { message: "Teste revisado", status: "resolved" },
  });
  assert.equal(resolved.status, "resolved");
  for (const path of [
    "/.env",
    "/backend/prisma/dev.db",
    "/node_modules/jsonwebtoken/package.json",
  ])
    await call(path, 404);
  await call("/api/devices", 400, { method: "POST", token, raw: "{ invalido" });
  // O processo é encerrado e iniciado de novo, sem recriar o banco.
  await stop();
  await start();
  const persisted = await call(`/api/devices/${device.id}`, 200, { token });
  assert.equal(persisted.status, "offline");
  assert.equal(
    (await call(`/api/alerts/${alert.id}`, 200, { token })).message,
    "Teste revisado",
  );
  const database = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    const saved = await database.user.findUnique({
      where: { email: credentials.email },
    });
    assert.notEqual(saved.passwordHash, credentials.password);
    assert.equal(
      await bcrypt.compare(credentials.password, saved.passwordHash),
      true,
    );
  } finally {
    await database.$disconnect();
  }
  await call(`/api/alerts/${alert.id}`, 204, { method: "DELETE", token });
  await call(`/api/devices/${device.id}`, 204, { method: "DELETE", token });
  await call(`/api/devices/${device.id}`, 404, { token });
  console.log(
    `${checks} verificações HTTP passaram; hash, isolamento por usuário e persistência após reinício confirmados.`,
  );
} finally {
  await stop();
}

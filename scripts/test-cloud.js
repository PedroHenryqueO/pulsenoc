// Testa o caminho do adaptador da nuvem sem conta remota, usando um SQLite isolado.
import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import { once } from "node:events";
import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
mkdirSync(".tools", { recursive: true });
const env = {
  ...process.env,
  HOST: "127.0.0.1",
  PORT: "3018",
  DATABASE_URL: "file:./unused.db",
  TURSO_DATABASE_URL: `file:${resolve(".tools", `cloud-test-${Date.now()}.db`).replaceAll("\\", "/")}`,
  JWT_SECRET: randomBytes(32).toString("hex"),
  MONITOR_ENABLED: "false",
  MONITOR_PUBLIC_ONLY: "true",
};
delete env.TURSO_AUTH_TOKEN;
for (let i = 0; i < 2; i++) {
  const result = spawnSync(process.execPath, ["scripts/migrate-cloud.js"], {
    env,
    encoding: "utf8",
  });
  assert.equal(result.status, 0, result.stdout + result.stderr);
}
const server = spawn(process.execPath, ["backend/src/server.js"], {
  env,
  stdio: ["ignore", "pipe", "pipe"],
});
let output = "",
  token;
server.stderr.on("data", (data) => {
  output += data;
});
async function call(path, status, method = "GET", body) {
  const response = await fetch("http://127.0.0.1:3018/api" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  assert.equal(response.status, status, text);
  return text ? JSON.parse(text) : null;
}
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      ready = (await fetch("http://127.0.0.1:3018/api/health")).ok;
      if (ready) break;
    } catch {}
    if (server.exitCode !== null) throw new Error(output);
    await sleep(100);
  }
  assert.equal(ready, true, output);
  const credentials = {
    email: "cloud@pulsenoc.example",
    password: "TesteCloud123!",
  };
  await call("/auth/register", 201, "POST", {
    name: "Teste cloud",
    ...credentials,
  });
  token = (await call("/auth/login", 200, "POST", credentials)).token;
  const data = {
    name: "Cloud teste",
    ip: "1.1.1.1",
    type: "Servidor",
    location: "Alvo público",
    monitorMethod: "tcp",
    monitorPort: 443,
  };
  await call("/devices", 400, "POST", { ...data, ip: "169.254.169.254" });
  await call("/devices", 400, "POST", { ...data, monitorMethod: "icmp" });
  const device = await call("/devices", 201, "POST", data);
  const incident = await call("/alerts", 201, "POST", {
    deviceId: device.id,
    message: "Incidente manual de teste",
    severity: "info",
    status: "open",
  });
  await call(`/devices/${device.id}`, 409, "DELETE");
  const followed = await call(
    `/alerts/${incident.id}/follow-up`,
    200,
    "PATCH",
    {
      handlingStatus: "acknowledged",
      operatorNote: "Conferido pelo operador no teste do adaptador.",
    },
  );
  assert.equal(followed.status, "open");
  assert.equal(followed.handlingStatus, "acknowledged");
  assert.ok(followed.followedUpAt);
  await call(`/alerts/${incident.id}`, 204, "DELETE");
  await call(`/devices/${device.id}`, 204, "DELETE");
  console.log(
    "Adaptador libSQL, migrations idempotentes, autenticação, CRUD relacional e bloqueio de alvos privados passaram localmente. A hospedagem real ainda precisa ser validada.",
  );
} finally {
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}

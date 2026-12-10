// Integração real do agendador: queda, alerta único, recuperação e persistência.
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { PrismaClient } from "@prisma/client";

mkdirSync(".tools", { recursive: true });
const databaseUrl = `file:${resolve(".tools", `monitor-test-${Date.now()}.db`).replaceAll("\\", "/")}`;
const env = {
  ...process.env,
  HOST: "127.0.0.1",
  PORT: "3016",
  DATABASE_URL: databaseUrl,
  JWT_SECRET: randomBytes(32).toString("hex"),
  MONITOR_ENABLED: "true",
  MONITOR_INTERVAL_SECONDS: "1",
  MONITOR_FAILURE_THRESHOLD: "3",
  MONITOR_PUBLIC_ONLY: "false",
};
delete env.TURSO_DATABASE_URL;
delete env.TURSO_AUTH_TOKEN;
const migrated = spawnSync(process.execPath, ["scripts/migrate.js"], {
  env,
  encoding: "utf8",
});
assert.equal(migrated.status, 0, migrated.stdout + migrated.stderr);
const base = "http://127.0.0.1:3016/api";
let processApi,
  service,
  token,
  output = "",
  checks = 0;
async function call(path, expected = 200, method = "GET", body, auth = token) {
  const response = await fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(auth ? { Authorization: `Bearer ${auth}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  assert.equal(response.status, expected, `${method} ${path}: ${text}`);
  checks++;
  return text ? JSON.parse(text) : null;
}
async function until(read, accept) {
  for (let i = 0; i < 60; i++) {
    const value = await read();
    if (accept(value)) return value;
    await sleep(200);
  }
  throw new Error("O coletor não chegou ao estado esperado: " + output);
}
async function startApi() {
  processApi = spawn(process.execPath, ["backend/src/server.js"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  processApi.stdout.on("data", (data) => {
    output += data;
  });
  processApi.stderr.on("data", (data) => {
    output += data;
  });
  await until(async () => {
    try {
      return (await fetch(base + "/health")).ok;
    } catch {
      return false;
    }
  }, Boolean);
}
async function stopApi() {
  if (processApi && processApi.exitCode === null) {
    const exited = once(processApi, "exit");
    processApi.kill();
    await exited;
  }
}
async function startService(port = 0) {
  service = createServer((socket) => socket.end());
  service.listen(port, "127.0.0.1");
  await once(service, "listening");
  return service.address().port;
}
async function stopService() {
  if (service?.listening)
    await new Promise((resolve) => service.close(resolve));
}
try {
  const port = await startService();
  await startApi();
  const credentials = {
    email: "monitor@pulsenoc.example",
    password: "MonitorTeste123!",
  };
  await call(
    "/auth/register",
    201,
    "POST",
    { name: "Teste monitor", ...credentials },
    null,
  );
  token = (await call("/auth/login", 200, "POST", credentials, null)).token;
  const data = {
    name: "SERVICO-TESTE",
    ip: "127.0.0.1",
    type: "Servidor",
    location: "Laboratório isolado",
    monitorMethod: "tcp",
    monitorPort: port,
  };
  await call("/devices", 400, "POST", { ...data, monitorPort: 99999 });
  const device = await call("/devices", 201, "POST", data);
  assert.equal(device.status, "unknown");
  await until(
    () => call(`/devices/${device.id}`),
    (value) => value.status === "online",
  );
  const history = await call(`/devices/${device.id}/checks`);
  assert.ok(
    history.length > 0 && history[0].success && history[0].latencyMs >= 0,
  );
  await call(`/devices/${device.id}/checks`, 401, "GET", undefined, null);
  await call(`/devices/${device.id}/check`, 401, "POST", undefined, null);
  await call(`/devices/${device.id}/checks?limit=999`, 400);
  await call(
    "/auth/register",
    201,
    "POST",
    {
      name: "Outra conta",
      email: "outra@pulsenoc.example",
      password: credentials.password,
    },
    null,
  );
  const other = (
    await call(
      "/auth/login",
      200,
      "POST",
      { email: "outra@pulsenoc.example", password: credentials.password },
      null,
    )
  ).token;
  await call(`/devices/${device.id}/checks`, 404, "GET", undefined, other);
  await call(`/devices/${device.id}/check`, 404, "POST", undefined, other);
  await stopService();
  const incidents = await until(
    () => call("/alerts"),
    (value) =>
      value.some(
        (alert) => alert.source === "automatic" && alert.status === "open",
      ),
  );
  const incident = incidents[0];
  await sleep(1300);
  assert.equal(
    (await call("/alerts")).length,
    1,
    "O mesmo incidente não pode se multiplicar a cada rodada.",
  );
  await call(`/alerts/${incident.id}`, 409, "PATCH", { status: "resolved" });
  const followUp = {
    handlingStatus: "in_progress",
    operatorNote: "Falha verificada. Conferindo o serviço.",
  };
  await call(`/alerts/${incident.id}/follow-up`, 401, "PATCH", followUp, null);
  await call(`/alerts/${incident.id}/follow-up`, 404, "PATCH", followUp, other);
  await call(`/alerts/${incident.id}/follow-up`, 400, "PATCH", {
    ...followUp,
    status: "resolved",
  });
  await call(`/alerts/${incident.id}/follow-up`, 400, "PATCH", {
    ...followUp,
    handlingStatus: "resolved",
  });
  await call(`/alerts/${incident.id}/follow-up`, 400, "PATCH", {
    ...followUp,
    operatorNote: "x".repeat(501),
  });
  const attended = await call(
    `/alerts/${incident.id}/follow-up`,
    200,
    "PATCH",
    followUp,
  );
  assert.equal(
    attended.status,
    "open",
    "Atendimento não altera o resultado do coletor.",
  );
  assert.equal(attended.handlingStatus, "in_progress");
  assert.equal(attended.operatorNote, followUp.operatorNote);
  assert.ok(attended.followedUpAt);
  await call(`/devices/${device.id}`, 409, "DELETE");
  await startService(port);
  await until(
    () => call("/alerts"),
    (value) => value[0]?.status === "resolved",
  );
  assert.ok((await call("/alerts"))[0].resolvedAt);
  assert.equal((await call("/alerts"))[0].operatorNote, followUp.operatorNote);
  const persistedId = (await call(`/devices/${device.id}/checks`)).at(-1).id;
  await stopApi();
  await startApi();
  const afterRestart = await call(`/alerts/${incident.id}`);
  assert.equal(afterRestart.status, "resolved");
  assert.equal(afterRestart.operatorNote, followUp.operatorNote);
  assert.equal(afterRestart.handlingStatus, "in_progress");
  assert.ok(
    (await call(`/devices/${device.id}/checks`)).some(
      (check) => check.id === persistedId,
    ),
  );
  await call(`/alerts/${incident.id}`, 204, "DELETE");
  // Desativar a coleta encerra o incidente e mantém o status manual escolhido.
  await stopService();
  const another = (
    await until(
      () => call("/alerts"),
      (value) => value.some((alert) => alert.status === "open"),
    )
  )[0];
  const manual = await call(`/devices/${device.id}`, 200, "PATCH", {
    monitorMethod: "none",
    status: "offline",
  });
  assert.equal(manual.status, "offline");
  assert.equal(manual.monitorMethod, "none");
  assert.deepEqual(await call(`/devices/${device.id}/checks`), []);
  const closed = await call(`/alerts/${another.id}`);
  assert.equal(closed.status, "resolved");
  assert.match(closed.message, /reconfigurado pelo operador/);
  await call(`/alerts/${another.id}`, 204, "DELETE");
  await call(`/devices/${device.id}`, 204, "DELETE");
  const db = new PrismaClient({ datasourceUrl: databaseUrl });
  try {
    assert.equal(await db.check.count({ where: { deviceId: device.id } }), 0);
  } finally {
    await db.$disconnect();
  }
  console.log(
    `${checks} respostas HTTP conferidas. Coleta periódica, histórico, alerta único, recuperação automática, isolamento, reinício e exclusão do histórico passaram.`,
  );
} finally {
  await stopApi();
  await stopService();
}

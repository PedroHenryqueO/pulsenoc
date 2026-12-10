import { prisma } from "../database.js";
import { config } from "../config.js";
import { HttpError } from "../errors.js";
import { pingProbe, tcpProbe, isPublicIPv4 } from "./probes.js";

const running = new Set();
let roundRunning = false;

export async function checkDevice(id) {
  if (running.has(id))
    throw new HttpError(
      429,
      "Uma verificação deste dispositivo já está em andamento.",
    );
  running.add(id);
  try {
    const device = await prisma.device.findUnique({ where: { id } });
    if (!device || device.monitorMethod === "none") return null;
    if (
      config.publicOnly &&
      (!isPublicIPv4(device.ip) || device.monitorMethod !== "tcp")
    )
      throw new HttpError(
        400,
        "Nesta hospedagem, use TCP com um IPv4 público.",
      );
    const result =
      device.monitorMethod === "icmp"
        ? await pingProbe(device.ip)
        : await tcpProbe(device.ip, device.monitorPort);
    return await prisma.$transaction(async (db) => {
      const current = await db.device.findUnique({ where: { id } });
      // Ignora resultados antigos se o operador editar ou excluir durante o teste.
      if (!current || current.probeRevision !== device.probeRevision)
        return null;
      const now = new Date();
      const status = result.success ? "online" : "offline";
      const gap =
        !current.checkedAt ||
        now - current.checkedAt > config.monitorInterval * 3000 + 5000;
      const failures = result.success ? 0 : gap ? 1 : current.failureCount + 1;
      const check = await db.check.create({
        data: { deviceId: id, ...result, checkedAt: now },
      });
      await db.device.update({
        where: { id },
        data: {
          status,
          latencyMs: result.latencyMs,
          checkedAt: now,
          failureCount: failures,
          stateSince:
            gap || current.status !== status || !current.stateSince
              ? now
              : current.stateSince,
        },
      });
      const open = await db.alert.findFirst({
        where: { deviceId: id, source: "automatic", status: "open" },
      });
      if (result.success && open)
        await db.alert.update({
          where: { id: open.id },
          data: { status: "resolved", resolvedAt: now },
        });
      else if (!result.success && failures >= config.monitorThreshold && !open)
        await db.alert.create({
          data: {
            deviceId: id,
            source: "automatic",
            severity: "critical",
            status: "open",
            message: `${device.monitorMethod === "icmp" ? "ICMP" : `TCP ${device.monitorPort}`} sem resposta em ${config.monitorThreshold} verificações consecutivas.`,
          },
        });
      // Histórico limitado: até 100 medições por dispositivo.
      const old = await db.check.findMany({
        where: { deviceId: id },
        orderBy: { id: "desc" },
        skip: 100,
        select: { id: true },
      });
      if (old.length)
        await db.check.deleteMany({
          where: { id: { in: old.map((item) => item.id) } },
        });
      return check;
    });
  } finally {
    running.delete(id);
  }
}

async function round() {
  if (roundRunning) return;
  roundRunning = true;
  try {
    const devices = await prisma.device.findMany({
      where: { monitorMethod: { not: "none" } },
      select: { id: true },
      take: 100,
    });
    for (let offset = 0; offset < devices.length; offset += 4) {
      const results = await Promise.allSettled(
        devices
          .slice(offset, offset + 4)
          .map((device) => checkDevice(device.id)),
      );
      for (const result of results)
        if (result.status === "rejected")
          console.error("Verificação não concluída:", result.reason.message);
    }
  } catch (error) {
    console.error("Coletor:", error.code || error.name);
  } finally {
    roundRunning = false;
  }
}

export function startMonitor() {
  if (!config.monitorEnabled) return () => {};
  void round();
  const timer = setInterval(() => void round(), config.monitorInterval * 1000);
  timer.unref();
  console.log(`Monitoramento: uma rodada a cada ${config.monitorInterval}s.`);
  return () => clearInterval(timer);
}

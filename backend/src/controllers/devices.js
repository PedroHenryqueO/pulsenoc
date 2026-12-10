import * as devices from "../models/device.js";
import { HttpError } from "../errors.js";
import { prisma } from "../database.js";
import { config } from "../config.js";
import { validateMonitorTarget } from "../middlewares/validate.js";
import { checkDevice } from "../services/monitor.js";
async function requireDevice(req) {
  const device = await devices.findDevice(req.recordId, req.user.id);
  if (!device) throw new HttpError(404, "Dispositivo não encontrado.");
  return device;
}
export async function list(req, res) {
  res.json(await devices.listDevices(req.user.id));
}
export async function read(req, res) {
  res.json(await requireDevice(req));
}
export async function create(req, res) {
  const count = await prisma.device.count({ where: { userId: req.user.id } });
  if (count >= 20)
    throw new HttpError(
      409,
      "Limite de 20 dispositivos por conta nesta versão acadêmica.",
    );
  validateMonitorTarget(req.validated);
  if (
    req.validated.monitorMethod !== "none" &&
    (await prisma.device.count({
      where: { monitorMethod: { not: "none" } },
    })) >= 100
  )
    throw new HttpError(
      409,
      "O limite de 100 alvos automáticos desta instância acadêmica foi atingido.",
    );
  if (req.validated.monitorMethod !== "none") req.validated.status = "unknown";
  else req.validated.status ??= "online";
  res.status(201).json(await devices.createDevice(req.validated, req.user.id));
}
export async function update(req, res) {
  const device = await requireDevice(req);
  const target = { ...device, ...req.validated };
  validateMonitorTarget(target);
  if (
    device.monitorMethod === "none" &&
    target.monitorMethod !== "none" &&
    (await prisma.device.count({
      where: { monitorMethod: { not: "none" } },
    })) >= 100
  )
    throw new HttpError(
      409,
      "O limite de 100 alvos automáticos desta instância acadêmica foi atingido.",
    );
  if (
    ["ip", "monitorMethod", "monitorPort"].some(
      (key) => target[key] !== device[key],
    )
  ) {
    req.validated.probeRevision = { increment: 1 };
    req.validated.checkedAt = null;
    req.validated.stateSince = null;
    req.validated.latencyMs = null;
    req.validated.failureCount = 0;
    req.validated.status =
      target.monitorMethod === "none"
        ? (req.validated.status ??
          (["online", "offline"].includes(device.status)
            ? device.status
            : "online"))
        : "unknown";
    // As medições do endereço antigo não pertencem ao novo alvo.
  } else if (target.monitorMethod !== "none") delete req.validated.status;
  res.json(
    await devices.updateDevice(req.recordId, req.user.id, req.validated),
  );
}
export async function history(req, res) {
  await requireDevice(req);
  const limit = Number(req.query.limit || 30);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    throw new HttpError(400, "O limite deve estar entre 1 e 100.");
  res.json(
    await prisma.check.findMany({
      where: { deviceId: req.recordId },
      orderBy: { id: "desc" },
      take: limit,
    }),
  );
}
export async function check(req, res) {
  const device = await requireDevice(req);
  if (device.monitorMethod === "none")
    throw new HttpError(
      409,
      "Escolha ICMP ou TCP no cadastro para verificar este dispositivo.",
    );
  if (
    device.checkedAt &&
    Date.now() - device.checkedAt < Math.min(config.monitorInterval, 5) * 1000
  )
    throw new HttpError(
      429,
      "Aguarde alguns segundos antes de verificar novamente.",
    );
  try {
    res.json(await checkDevice(device.id));
  } catch (error) {
    if (error.message.startsWith("ICMP indisponível"))
      throw new HttpError(400, error.message);
    throw error;
  }
}
export async function remove(req, res) {
  await requireDevice(req);
  await devices.removeDevice(req.recordId, req.user.id);
  res.sendStatus(204);
}

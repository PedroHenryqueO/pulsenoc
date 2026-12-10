import * as alerts from "../models/alert.js";
import { findDevice } from "../models/device.js";
import { HttpError } from "../errors.js";
async function requireAlert(req) {
  const alert = await alerts.findAlert(req.recordId, req.user.id);
  if (!alert) throw new HttpError(404, "Alerta não encontrado.");
  return alert;
}
async function checkDevice(req) {
  if (
    req.validated.deviceId !== undefined &&
    !(await findDevice(req.validated.deviceId, req.user.id))
  )
    throw new HttpError(404, "Dispositivo não encontrado.");
}
export async function list(req, res) {
  res.json(await alerts.listAlerts(req.user.id));
}
export async function read(req, res) {
  res.json(await requireAlert(req));
}
export async function create(req, res) {
  await checkDevice(req);
  res.status(201).json(await alerts.createAlert(req.validated));
}
export async function update(req, res) {
  const alert = await requireAlert(req);
  if (alert.source === "automatic")
    throw new HttpError(
      409,
      "Este registro pertence ao coletor. Alertas automáticos são resolvidos pela recuperação do alvo.",
    );
  await checkDevice(req);
  res.json(await alerts.updateAlert(req.recordId, req.user.id, req.validated));
}
export async function remove(req, res) {
  const alert = await requireAlert(req);
  if (alert.source === "automatic" && alert.status === "open")
    throw new HttpError(
      409,
      "O alvo continua sem resposta. Aguarde a recuperação antes de excluir o alerta automático.",
    );
  await alerts.removeAlert(req.recordId, req.user.id);
  res.sendStatus(204);
}
export async function followUp(req, res) {
  await requireAlert(req);
  res.json(await alerts.updateAlert(req.recordId, req.user.id, req.validated));
}

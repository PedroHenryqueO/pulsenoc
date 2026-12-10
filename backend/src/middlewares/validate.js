import { isIP } from "node:net";
import { HttpError } from "../errors.js";
import { config } from "../config.js";
import { isPublicIPv4 } from "../services/probes.js";
const deviceFields = [
  "name",
  "ip",
  "type",
  "location",
  "status",
  "monitorMethod",
  "monitorPort",
];
const alertFields = ["deviceId", "message", "severity", "status", "createdAt"];
function reject(message) {
  throw new HttpError(400, message);
}
function text(value, field, max) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    reject(`${field}: preencha um texto de até ${max} caracteres.`);
  return value.trim();
}
function choice(value, allowed, field) {
  if (!allowed.includes(value)) reject(`${field}: escolha uma opção válida.`);
  return value;
}
function body(req, fields) {
  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body))
    reject("Envie um objeto JSON.");
  if (Object.keys(req.body).some((key) => !fields.includes(key)))
    reject("A requisição contém campos não permitidos.");
  return req.body;
}
export function validId(req, _res, next) {
  if (
    !/^[1-9]\d*$/.test(req.params.id) ||
    !Number.isSafeInteger(Number(req.params.id))
  )
    reject("Identificador inválido.");
  req.recordId = Number(req.params.id);
  next();
}
export function validateDevice(req, _res, next) {
  const input = body(req, deviceFields),
    data = {},
    partial = req.method === "PATCH";
  for (const key of deviceFields) {
    if (partial && input[key] === undefined) continue;
    if (key === "name") data.name = text(input.name, "Nome", 80);
    if (key === "location")
      data.location = text(input.location, "Localização", 80);
    if (key === "ip") {
      if (typeof input.ip !== "string" || isIP(input.ip) !== 4)
        reject("Informe um endereço IPv4 válido.");
      data.ip = input.ip;
    }
    if (key === "type")
      data.type = choice(
        input.type,
        ["Roteador", "Switch", "Servidor", "Access point", "Outro"],
        "Tipo",
      );
    if (key === "status" && input.status !== undefined)
      data.status = choice(input.status, ["online", "offline"], "Status");
    if (key === "monitorMethod")
      data.monitorMethod = choice(
        input.monitorMethod ?? "none",
        ["none", "icmp", "tcp"],
        "Monitoramento",
      );
    if (
      key === "monitorPort" &&
      input.monitorPort !== undefined &&
      input.monitorPort !== null
    ) {
      const port = Number(input.monitorPort);
      if (!Number.isInteger(port) || port < 1 || port > 65535)
        reject("A porta TCP deve estar entre 1 e 65535.");
      data.monitorPort = port;
    }
  }
  if (!Object.keys(data).length)
    reject("Informe pelo menos um campo para atualizar.");
  req.validated = data;
  next();
}
export function validateMonitorTarget(device) {
  if (device.monitorMethod === "none") return;
  if (device.monitorMethod === "tcp" && !device.monitorPort)
    reject("Informe a porta TCP do serviço.");
  if (
    config.publicOnly &&
    (device.monitorMethod !== "tcp" || !isPublicIPv4(device.ip))
  )
    reject(
      "Na versão online, cadastre TCP com um IPv4 público. IPs privados e ICMP ficam disponíveis na execução local.",
    );
}
export function validateAlert(req, _res, next) {
  const input = body(req, alertFields),
    data = {},
    partial = req.method === "PATCH";
  if (!partial || input.deviceId !== undefined) {
    if (
      !/^[1-9]\d*$/.test(String(input.deviceId)) ||
      !Number.isSafeInteger(Number(input.deviceId))
    )
      reject("Selecione um dispositivo válido.");
    data.deviceId = Number(input.deviceId);
  }
  if (!partial || input.message !== undefined)
    data.message = text(input.message, "Descrição", 300);
  if (!partial || input.severity !== undefined)
    data.severity = choice(
      input.severity,
      ["info", "warning", "critical"],
      "Gravidade",
    );
  if (!partial || input.status !== undefined)
    data.status = choice(input.status, ["open", "resolved"], "Situação");
  // A data do registro é gerada no servidor; a data enviada pelo cliente é ignorada.
  if (!Object.keys(data).length)
    reject("Informe pelo menos um campo para atualizar.");
  req.validated = data;
  next();
}
export function validateCredentials(req, _res, next) {
  const registering = req.path === "/register";
  const input = body(
    req,
    registering ? ["name", "email", "password"] : ["email", "password"],
  );
  const email = text(input.email, "E-mail", 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    reject("Informe um e-mail válido.");
  if (
    typeof input.password !== "string" ||
    input.password.length < 8 ||
    Buffer.byteLength(input.password, "utf8") > 72
  )
    reject("A senha precisa ter ao menos 8 caracteres e no máximo 72 bytes.");
  req.validated = { email, password: input.password };
  if (registering) req.validated.name = text(input.name, "Nome", 80);
  next();
}

export function validateFollowUp(req, _res, next) {
  const input = body(req, ["handlingStatus", "operatorNote"]);
  const handlingStatus = choice(
    input.handlingStatus,
    ["pending", "acknowledged", "in_progress"],
    "Acompanhamento",
  );
  if (
    typeof input.operatorNote !== "string" ||
    input.operatorNote.trim().length > 500
  )
    reject("A anotação deve ser um texto de até 500 caracteres.");
  req.validated = {
    handlingStatus,
    operatorNote: input.operatorNote.trim(),
    followedUpAt: new Date(),
  };
  next();
}

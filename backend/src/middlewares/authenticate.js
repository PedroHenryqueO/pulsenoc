import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { HttpError } from "../errors.js";
import { findUserById } from "../models/user.js";
export async function authenticate(req, _res, next) {
  const authorization = req.get("Authorization") || "";
  if (!authorization.startsWith("Bearer "))
    throw new HttpError(401, "Entre no sistema para acessar este recurso.");
  let payload;
  try {
    payload = jwt.verify(authorization.slice(7), config.jwtSecret, {
      algorithms: ["HS256"],
      issuer: "pulsenoc",
    });
  } catch {
    throw new HttpError(401, "Sessão inválida ou expirada. Entre novamente.");
  }
  const id = Number(payload.sub);
  if (!Number.isSafeInteger(id) || id < 1)
    throw new HttpError(401, "Sessão inválida.");
  const user = await findUserById(id);
  if (!user) throw new HttpError(401, "Sessão inválida. Entre novamente.");
  req.user = user;
  next();
}

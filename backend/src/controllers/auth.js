import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import * as users from "../models/user.js";
import { config } from "../config.js";
import { HttpError } from "../errors.js";
export async function register(req, res) {
  const { name, email, password } = req.validated;
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await users.createUser({ name, email, passwordHash });
  res.status(201).json(user);
}
export async function login(req, res) {
  const { email, password } = req.validated;
  const user = await users.findUserByEmail(email);
  if (!user || !(await bcrypt.compare(password, user.passwordHash)))
    throw new HttpError(401, "E-mail ou senha incorretos.");
  const token = jwt.sign({}, config.jwtSecret, {
    subject: String(user.id),
    algorithm: "HS256",
    issuer: "pulsenoc",
    expiresIn: config.jwtExpiresIn,
  });
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email },
  });
}
export function me(req, res) {
  res.json(req.user);
}

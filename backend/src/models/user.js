import { prisma } from "../database.js";
const publicFields = { id: true, name: true, email: true };
export const findUserById = (id) =>
  prisma.user.findUnique({ where: { id }, select: publicFields });
export const findUserByEmail = (email) =>
  prisma.user.findUnique({ where: { email } });
export const createUser = (data) =>
  prisma.user.create({ data, select: publicFields });

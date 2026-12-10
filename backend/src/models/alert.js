import { prisma } from "../database.js";
export const listAlerts = (userId) =>
  prisma.alert.findMany({
    where: { device: { userId } },
    orderBy: { createdAt: "desc" },
  });
export const findAlert = (id, userId) =>
  prisma.alert.findFirst({ where: { id, device: { userId } } });
export const createAlert = (data) => prisma.alert.create({ data });
export const updateAlert = (id, userId, data) =>
  prisma.alert.update({ where: { id, device: { userId } }, data });
export const removeAlert = (id, userId) =>
  prisma.alert.delete({ where: { id, device: { userId } } });

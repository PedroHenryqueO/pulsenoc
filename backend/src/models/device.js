import { prisma } from "../database.js";
export const listDevices = (userId) =>
  prisma.device.findMany({ where: { userId }, orderBy: { id: "asc" } });
export const findDevice = (id, userId) =>
  prisma.device.findFirst({ where: { id, userId } });
export const createDevice = (data, userId) =>
  prisma.device.create({ data: { ...data, userId } });
export const updateDevice = (id, userId, data) =>
  prisma.$transaction(async (db) => {
    const device = await db.device.update({ where: { id, userId }, data });
    if (data.probeRevision) {
      await db.check.deleteMany({ where: { deviceId: id } });
      const incident = await db.alert.findFirst({
        where: { deviceId: id, source: "automatic", status: "open" },
      });
      if (incident)
        await db.alert.update({
          where: { id: incident.id },
          data: {
            status: "resolved",
            resolvedAt: new Date(),
            message: `${incident.message} Monitoramento reconfigurado pelo operador.`,
          },
        });
    }
    return device;
  });
export const removeDevice = (id, userId) =>
  prisma.device.delete({ where: { id, userId } });

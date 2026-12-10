import { readFileSync } from "node:fs";
import bcrypt from "bcryptjs";
import { prisma } from "../src/database.js";
const data = JSON.parse(
  readFileSync(new URL("../../mock/db.example.json", import.meta.url), "utf8"),
);
try {
  // Conta exclusivamente fictícia para a apresentação; contas novas começam vazias.
  const user = await prisma.user.upsert({
    where: { email: "demo@pulsenoc.local" },
    update: {},
    create: {
      name: "Operador de demonstração",
      email: "demo@pulsenoc.local",
      passwordHash: await bcrypt.hash("PulseNOC123!", 12),
    },
  });
  for (const device of data.devices) {
    const { id, ...fields } = device;
    const saved = await prisma.device.upsert({
      where: { userId_ip: { userId: user.id, ip: fields.ip } },
      update: {},
      create: { ...fields, userId: user.id },
    });
    for (const alert of data.alerts.filter((item) => item.deviceId === id)) {
      const existing = await prisma.alert.findFirst({
        where: { deviceId: saved.id, message: alert.message },
      });
      if (!existing)
        await prisma.alert.create({
          data: {
            deviceId: saved.id,
            message: alert.message,
            severity: alert.severity,
            status: alert.status,
            createdAt: new Date(alert.createdAt),
          },
        });
    }
  }
  console.log("Dados de demonstração preparados. Conta: demo@pulsenoc.local");
} finally {
  await prisma.$disconnect();
}

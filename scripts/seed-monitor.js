import bcrypt from "bcryptjs";
import { prisma } from "../backend/src/database.js";
if (process.env.TURSO_DATABASE_URL)
  throw new Error(
    "Esta demonstração de loopback é exclusiva da execução local.",
  );
try {
  const user = await prisma.user.upsert({
    where: { email: "monitor@pulsenoc.local" },
    update: {},
    create: {
      name: "Operador NOC",
      email: "monitor@pulsenoc.local",
      passwordHash: await bcrypt.hash("PulseNOC123!", 12),
    },
  });
  for (const target of [
    {
      name: "Web de laboratório",
      ip: "127.0.0.1",
      monitorMethod: "tcp",
      monitorPort: 4010,
    },
    {
      name: "Loopback do notebook",
      ip: "127.0.0.2",
      monitorMethod: "icmp",
      monitorPort: null,
    },
  ])
    await prisma.device.upsert({
      where: { userId_ip: { userId: user.id, ip: target.ip } },
      update: {},
      create: {
        ...target,
        type: "Servidor",
        location: "Notebook da apresentação",
        status: "unknown",
        userId: user.id,
      },
    });
  console.log(
    "Conta local de laboratório: monitor@pulsenoc.local / PulseNOC123!\nInicie npm run demo:service para o alvo TCP responder na porta 4010.",
  );
} finally {
  await prisma.$disconnect();
}

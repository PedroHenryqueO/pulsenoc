import { config } from "./config.js";
import { app } from "./app.js";
import { prisma } from "./database.js";
import { startMonitor } from "./services/monitor.js";
await prisma.$connect();
const server = app.listen(config.port, config.host, () =>
  console.log(`Etapa 1.2: http://127.0.0.1:${config.port}`),
);
const stopMonitor = startMonitor();
function shutdown() {
  stopMonitor();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

const { DATABASE_URL, JWT_SECRET, JWT_EXPIRES_IN = "1h" } = process.env;
const port = Number(process.env.PORT || 3002);
if (!DATABASE_URL || !JWT_SECRET || JWT_SECRET.length < 32) {
  throw new Error(
    "Configure DATABASE_URL e JWT_SECRET (32 caracteres ou mais) no .env. Execute npm run configurar.",
  );
}
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("PORT deve ser uma porta válida.");
if (!/^\d+[smhd]$/.test(JWT_EXPIRES_IN))
  throw new Error("JWT_EXPIRES_IN deve ser um período, como 1h.");
export const config = {
  port,
  host: process.env.HOST || "127.0.0.1",
  monitorEnabled: process.env.MONITOR_ENABLED !== "false",
  monitorInterval: Number(process.env.MONITOR_INTERVAL_SECONDS || 15),
  monitorThreshold: Number(process.env.MONITOR_FAILURE_THRESHOLD || 3),
  publicOnly: process.env.MONITOR_PUBLIC_ONLY === "true",
  jwtSecret: JWT_SECRET,
  jwtExpiresIn: JWT_EXPIRES_IN,
};
if (
  !Number.isInteger(config.monitorInterval) ||
  config.monitorInterval < 1 ||
  config.monitorInterval > 3600
)
  throw new Error("MONITOR_INTERVAL_SECONDS deve estar entre 1 e 3600.");
if (
  !Number.isInteger(config.monitorThreshold) ||
  config.monitorThreshold < 1 ||
  config.monitorThreshold > 10
)
  throw new Error("MONITOR_FAILURE_THRESHOLD deve estar entre 1 e 10.");

import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
// Servimos apenas arquivos públicos; código do servidor, banco e .env ficam fora.
export function serveFrontend(app, mode) {
  app.get("/config.json", (_req, res) =>
    res.json({
      mode,
      apiBase: "/api",
      interval: Number(process.env.MONITOR_INTERVAL_SECONDS || 15),
      monitorEnabled: mode === "api" && process.env.MONITOR_ENABLED !== "false",
      publicOnly: process.env.MONITOR_PUBLIC_ONLY === "true",
    }),
  );
  app.get("/", (_req, res) => res.sendFile(path.join(root, "index.html")));
  const files = [
    "index.html",
    "alerts.html",
    "login.html",
    "css/style.css",
    "assets/logo.svg",
    "js/api.js",
    "js/components.js",
    "js/panel.js",
    "js/alerts.js",
    "js/auth.js",
    "js/chart.js",
    "js/notifications.js",
  ];
  for (const file of files)
    app.get(`/${file}`, (_req, res) => res.sendFile(path.join(root, file)));
}

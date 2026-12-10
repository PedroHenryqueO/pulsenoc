// JSON Server fornece os métodos HTTP e grava as alterações em mock/db.json.
import jsonServer from "json-server";
import { existsSync, copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serveFrontend } from "./frontend.js";

const database = fileURLToPath(new URL("../mock/db.json", import.meta.url));
if (!existsSync(database))
  copyFileSync(new URL("../mock/db.example.json", import.meta.url), database);
// Compatibilidade com o db.json anterior, preservando os dispositivos e alertas.
const existing = JSON.parse(readFileSync(database, "utf8"));
if (!existing.checks) {
  existing.checks = [];
  writeFileSync(database, JSON.stringify(existing, null, 2));
}
const app = jsonServer.create();
serveFrontend(app, "mock");
app.use(
  jsonServer.defaults({
    static: fileURLToPath(new URL("../assets/", import.meta.url)),
    logger: false,
    noCors: true,
  }),
);
app.use(jsonServer.bodyParser);
app.use("/api", jsonServer.router(database));
const port = Number(process.env.MOCK_PORT || 3001);
app.listen(port, "127.0.0.1", () =>
  console.log(`Etapa 1.1: http://127.0.0.1:${port}`),
);

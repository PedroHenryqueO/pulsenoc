import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const target = new URL("../.env", import.meta.url);
if (existsSync(target)) {
  console.log(".env já existe e foi preservado.");
} else {
  const example = readFileSync(
    new URL("../.env.example", import.meta.url),
    "utf8",
  );
  writeFileSync(
    target,
    example.replace(
      "JWT_SECRET=",
      `JWT_SECRET=${randomBytes(32).toString("hex")}`,
    ),
  );
  console.log(
    ".env criado com segredo aleatório local. O segredo não é exibido nem versionado.",
  );
}

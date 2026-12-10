// Serviço real e local: parar este processo permite demonstrar falha e recuperação TCP.
import { createServer } from "node:http";
const port = Number(process.env.DEMO_PORT || 4010);
const server = createServer((_req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
  res.end("PulseNOC: serviço de laboratório disponível.\n");
});
server.listen(port, "127.0.0.1", () =>
  console.log(
    `Serviço de teste: 127.0.0.1:${port}. Ctrl+C simula a indisponibilidade.`,
  ),
);

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { once } from "node:events";
import {
  isPublicIPv4,
  parsePing,
  tcpProbe,
  pingProbe,
} from "../backend/src/services/probes.js";

test("ping reconhece saída em inglês/português e não confunde destino inacessível com sucesso", () => {
  assert.equal(parsePing("Reply from 127.0.0.1: bytes=32 time<1ms TTL=128"), 1);
  assert.equal(parsePing("Resposta: tempo=12,5ms TTL=64"), 12.5);
  assert.equal(parsePing("Destination host unreachable. Received = 1"), null);
  assert.equal(parsePing("Esgotado o tempo limite do pedido."), null);
});
test("nuvem recusa redes privadas, metadados e endereços especiais", () => {
  for (const address of [
    "127.0.0.1",
    "10.0.0.1",
    "192.168.1.1",
    "172.16.0.1",
    "169.254.169.254",
    "100.64.0.1",
    "192.0.2.1",
    "224.0.0.1",
    "localhost",
    "1.1.1.1;echo teste",
  ])
    assert.equal(isPublicIPv4(address), false, address);
  assert.equal(isPublicIPv4("1.1.1.1"), true);
  assert.equal(isPublicIPv4("8.8.8.8"), true);
});
test("TCP mede um serviço local real e registra a falha depois que ele encerra", async () => {
  const server = createServer((socket) => socket.end());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  try {
    const alive = await tcpProbe("127.0.0.1", port);
    assert.equal(alive.success, true);
    assert.ok(alive.latencyMs >= 0);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  const unavailable = await tcpProbe("127.0.0.1", port);
  assert.equal(unavailable.success, false);
  assert.equal(unavailable.latencyMs, null);
});
test("ICMP verifica o loopback real do sistema", async () => {
  const result = await pingProbe("127.0.0.1");
  assert.equal(result.success, true);
  assert.ok(result.latencyMs >= 0);
});

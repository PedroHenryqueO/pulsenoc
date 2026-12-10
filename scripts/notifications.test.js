import test from "node:test";
import assert from "node:assert/strict";
import { createIncidentTracker } from "../js/notifications.js";

const device = {
  id: 1,
  name: "Serviço de teste",
  monitorMethod: "tcp",
  probeRevision: 0,
  status: "online",
};
const incident = { id: 10, deviceId: 1, source: "automatic", status: "open" };

test("histórico inicial e anotações não repetem notificações", () => {
  const track = createIncidentTracker();
  assert.deepEqual(track([device], [incident]), []);
  assert.deepEqual(
    track([device], [{ ...incident, operatorNote: "Em tratamento" }]),
    [],
  );
});
test("queda e recuperação produzem um aviso cada, sem duplicar nas consultas", () => {
  const track = createIncidentTracker();
  track([device], []);
  assert.deepEqual(track([{ ...device, status: "offline" }], [incident]), [
    { type: "down", name: device.name },
  ]);
  assert.deepEqual(track([{ ...device, status: "offline" }], [incident]), []);
  const resolved = { ...incident, status: "resolved" };
  assert.deepEqual(track([device], [resolved]), [
    { type: "up", name: device.name },
  ]);
  assert.deepEqual(track([device], [resolved]), []);
});
test("incidentes manuais e um histórico já resolvido não disparam avisos", () => {
  const track = createIncidentTracker();
  track([device], []);
  assert.deepEqual(track([device], [{ ...incident, source: "manual" }]), []);
  assert.deepEqual(track([device], [{ ...incident, status: "resolved" }]), []);
});
test("reconfiguração ou desativação da coleta não anunciam recuperação", () => {
  for (const modified of [
    { ...device, probeRevision: 1 },
    { ...device, monitorMethod: "none" },
  ]) {
    const track = createIncidentTracker();
    track([device], [incident]);
    assert.deepEqual(
      track([modified], [{ ...incident, status: "resolved" }]),
      [],
    );
  }
});
test("vários alvos mantêm suas transições independentes", () => {
  const track = createIncidentTracker();
  const another = { ...device, id: 2, name: "Outro alvo" };
  track([device, another], []);
  assert.equal(
    track([device, another], [incident, { ...incident, id: 11, deviceId: 2 }])
      .length,
    2,
  );
});

import { action, feedback } from "./components.js";

// Compara resultados recebidos da API, sem repetir o histórico ao abrir a página.
export function createIncidentTracker() {
  let previous;
  return (devices, alerts) => {
    const current = new Map();
    const changes = [];
    for (const alert of alerts.filter((item) => item.source === "automatic")) {
      const device = devices.find(
        (item) => String(item.id) === String(alert.deviceId),
      );
      const revision = device?.probeRevision ?? 0;
      const old = previous?.get(String(alert.id));
      current.set(String(alert.id), { status: alert.status, revision });
      if (!previous) continue;
      const name = device?.name || "Dispositivo";
      if (!old && alert.status === "open") changes.push({ type: "down", name });
      if (
        old?.status === "open" &&
        alert.status === "resolved" &&
        old.revision === revision &&
        device?.monitorMethod !== "none" &&
        device?.status === "online"
      )
        changes.push({ type: "up", name });
    }
    previous = current;
    return changes;
  };
}

// Dois tons suaves; nenhum arquivo, biblioteca ou serviço externo de áudio.
function playSignal(context, type) {
  const notes = type === "down" ? [523, 392] : [659, 880];
  notes.forEach((frequency, index) => {
    const start = context.currentTime + index * 0.16;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.04, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      oscillator.disconnect();
      gain.disconnect();
    };
    oscillator.start(start);
    oscillator.stop(start + 0.16);
  });
}

export function setupIncidentNotifications() {
  const track = createIncidentTracker();
  let context;
  let soundEnabled = false;
  const button = action("Ativar som", "sound", "", "secondary sound-toggle");
  button.setAttribute("aria-pressed", "false");
  button.title =
    "Som apenas para novos alertas automáticos e recuperações. Reative se abrir outra página.";
  const session = document.getElementById("session");
  session.insertBefore(button, session.querySelector('[data-action="logout"]'));
  button.addEventListener("click", async () => {
    if (soundEnabled) {
      soundEnabled = false;
      button.textContent = "Ativar som";
      button.setAttribute("aria-pressed", "false");
      return;
    }
    try {
      context ??= new window.AudioContext();
      await context.resume();
      if (context.state !== "running") throw new Error("Áudio suspenso.");
      soundEnabled = true;
      button.textContent = "Silenciar";
      button.setAttribute("aria-pressed", "true");
    } catch {
      feedback(
        "O áudio não pôde ser ativado. Os avisos visuais continuam disponíveis.",
        true,
      );
    }
  });
  return (devices, alerts) => {
    const changes = track(devices, alerts);
    if (!changes.length) return;
    const down = changes.filter((item) => item.type === "down");
    const up = changes.filter((item) => item.type === "up");
    const message =
      changes.length === 1
        ? down.length
          ? `${changes[0].name}: novo alerta automático de indisponibilidade. Confira em Alertas.`
          : `${changes[0].name} voltou a responder. Alerta resolvido automaticamente.`
        : `${down.length} novo(s) alerta(s) e ${up.length} recuperação(ões). Confira em Alertas.`;
    feedback(message, down.length > 0);
    if (soundEnabled && context?.state === "running")
      playSignal(context, down.length ? "down" : "up");
  };
}

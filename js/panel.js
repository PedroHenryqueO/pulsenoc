import {
  getConfig,
  request,
  listDevices,
  listAlerts,
  saveDevice,
  deleteDevice,
} from "./api.js";
import {
  element,
  cell,
  badge,
  action,
  emptyRow,
  feedback,
  setSaving,
  setupDialog,
  setupPage,
} from "./components.js";
import { drawChart, elapsed } from "./chart.js";
import { setupIncidentNotifications } from "./notifications.js";
let notifyIncidents = () => {};
let devices = [],
  alerts = [],
  editingId = null,
  loaded = false,
  loading = false,
  config;
let chartRequest = 0;
let lastChartDevice = "";
let deviceOptionsKey = "";
const rows = document.getElementById("device-rows");
const form = document.getElementById("device-form");
const dialog = document.getElementById("device-dialog");
const search = document.getElementById("search");
const statusFilter = document.getElementById("status-filter");
const chartSelect = document.getElementById("chart-device");
setupDialog(dialog);
function methodLabel(device) {
  if (device.monitorMethod === "tcp") return `TCP · ${device.monitorPort}`;
  if (device.monitorMethod === "icmp") return "ICMP · ping";
  return "Manual";
}
function displayStatus(device) {
  if (!device.monitorMethod || device.monitorMethod === "none")
    return device.status;
  if (!device.checkedAt) return "unknown";
  if (Date.now() - new Date(device.checkedAt) > config.interval * 3000 + 5000)
    return "stale";
  return device.status;
}
function render() {
  if (!loaded) return;
  document.getElementById("online-count").textContent = devices.filter(
    (device) => displayStatus(device) === "online",
  ).length;
  document.getElementById("offline-count").textContent = devices.filter(
    (device) => displayStatus(device) === "offline",
  ).length;
  document.getElementById("open-count").textContent = alerts.filter(
    (alert) => alert.status === "open",
  ).length;
  const query = search.value.trim().toLowerCase();
  const filtered = devices.filter(
    (device) =>
      (device.name.toLowerCase().includes(query) ||
        device.ip.includes(query)) &&
      (!statusFilter.value ||
        (statusFilter.value === "unknown"
          ? ["unknown", "stale"].includes(displayStatus(device))
          : displayStatus(device) === statusFilter.value)),
  );
  rows.replaceChildren();
  for (const device of filtered) {
    const row = element("tr");
    const name = cell(device.name, "device-name");
    name.appendChild(
      element("span", `${device.type} · ${device.location}`, "subtext"),
    );
    const state = cell();
    state.appendChild(badge(displayStatus(device)));
    const response = cell(
      device.latencyMs == null ? "—" : `${device.latencyMs} ms`,
      "device-ip",
    );
    const checked = cell(
      device.checkedAt
        ? new Date(device.checkedAt).toLocaleTimeString("pt-BR")
        : "—",
      "device-ip",
    );
    const buttons = element("div", undefined, "row-actions");
    if (
      config.mode === "api" &&
      device.monitorMethod &&
      device.monitorMethod !== "none"
    )
      buttons.appendChild(action("Verificar", "check", device.id, "resolve"));
    buttons.append(
      action("Editar", "edit", device.id),
      action("Excluir", "delete", device.id, "danger"),
    );
    const controls = cell();
    controls.appendChild(buttons);
    row.append(
      name,
      cell(device.ip, "device-ip"),
      cell(methodLabel(device)),
      state,
      response,
      checked,
      controls,
    );
    rows.appendChild(row);
  }
  if (!filtered.length)
    emptyRow(
      rows,
      devices.length
        ? "Nenhum dispositivo corresponde aos filtros."
        : "Nenhum dispositivo cadastrado. Comece em “Novo dispositivo”.",
      7,
    );
  document.getElementById("device-total").textContent =
    `${filtered.length} de ${devices.length} dispositivos · ${devices.filter((d) => d.monitorMethod && d.monitorMethod !== "none").length} com coleta automática`;
  const optionsKey = JSON.stringify(
    devices.map(({ id, name, ip }) => [id, name, ip]),
  );
  if (optionsKey !== deviceOptionsKey) {
    const previousSelection = chartSelect.value;
    chartSelect.replaceChildren();
    for (const device of devices) {
      const option = element("option", `${device.name} · ${device.ip}`);
      option.value = device.id;
      chartSelect.appendChild(option);
    }
    const selected =
      devices.find((d) => String(d.id) === previousSelection) ||
      devices.find((d) => d.monitorMethod && d.monitorMethod !== "none") ||
      devices[0];
    chartSelect.value = selected ? selected.id : "";
    deviceOptionsKey = optionsKey;
  }
  chartSelect.disabled = !devices.length;
  const recent = document.getElementById("recent-alerts");
  recent.replaceChildren();
  const open = [...alerts]
    .filter((alert) => alert.status === "open")
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  if (!open.length) {
    recent.append(
      element("div", "✓", "clear-icon"),
      element("strong", "Nenhum incidente aberto"),
      element("p", "Os alertas de indisponibilidade aparecerão aqui.", "muted"),
    );
  }
  for (const alert of open.slice(0, 3)) {
    const item = element("div", undefined, "activity-item");
    const device = devices.find((d) => String(d.id) === String(alert.deviceId));
    item.append(
      element("strong", device?.name || "Dispositivo"),
      element("p", alert.message),
      element(
        "small",
        alert.source === "automatic"
          ? "Detectado pelo coletor"
          : "Registrado pelo operador",
      ),
    );
    recent.appendChild(item);
  }
  document.getElementById("updated-at").textContent =
    `Painel atualizado às ${new Date().toLocaleTimeString("pt-BR")}`;
}
async function loadChart() {
  const version = ++chartRequest;
  const device = devices.find((item) => String(item.id) === chartSelect.value);
  if (lastChartDevice !== chartSelect.value || !device) {
    for (const id of ["availability-value", "response-value", "state-value"])
      document.getElementById(id).textContent = "—";
  }
  lastChartDevice = chartSelect.value;
  if (!device) {
    drawChart(document.getElementById("response-chart"), []);
    return;
  }
  try {
    const checks =
      config.mode === "api"
        ? await request(`devices/${device.id}/checks?limit=30`)
        : await request(
            `checks?deviceId=${device.id}&_sort=checkedAt&_order=desc&_limit=30`,
          ).catch(() => []);
    if (version !== chartRequest) return;
    drawChart(
      document.getElementById("response-chart"),
      checks,
      config.interval,
    );
    document.getElementById("availability-value").textContent = checks.length
      ? `${Math.round((checks.filter((c) => c.success).length / checks.length) * 100)}%`
      : "—";
    document.getElementById("response-value").textContent =
      checks[0]?.success && checks[0].latencyMs != null
        ? `${checks[0].latencyMs} ms`
        : "—";
    const fresh = !["unknown", "stale"].includes(displayStatus(device));
    document.getElementById("state-value").textContent =
      device.stateSince && fresh ? elapsed(device.stateSince) : "—";
    document.getElementById("response-label").textContent =
      device.monitorMethod === "tcp"
        ? "Última conexão TCP"
        : "Última resposta ICMP";
    document.getElementById("chart-caption").textContent =
      `${config.mode === "mock" ? "Amostras fictícias da Etapa 1.1" : "Medições reais coletadas pelo servidor"} · ${checks.length} amostras · falhas são cruzes, sem amostra são lacunas. Tempo observado não é uptime desde o boot.`;
  } catch (error) {
    if (version !== chartRequest) return;
    for (const id of ["availability-value", "response-value", "state-value"])
      document.getElementById(id).textContent = "—";
    const text = element("p", error.message, "chart-empty");
    document.getElementById("response-chart").replaceChildren(text);
  }
}
async function load() {
  if (loading) return;
  loading = true;
  document.getElementById("refresh").disabled = true;
  try {
    [devices, alerts] = await Promise.all([listDevices(), listAlerts()]);
    notifyIncidents(devices, alerts);
    loaded = true;
    render();
    await loadChart();
  } catch (error) {
    loaded = false;
    devices = [];
    alerts = [];
    ++chartRequest;
    emptyRow(
      rows,
      "Dados indisponíveis. Confira o servidor e clique em Atualizar.",
      7,
    );
    for (const id of [
      "online-count",
      "offline-count",
      "open-count",
      "availability-value",
      "response-value",
      "state-value",
    ])
      document.getElementById(id).textContent = "—";
    document.getElementById("device-total").textContent =
      "Não foi possível carregar os dados.";
    document
      .getElementById("response-chart")
      .replaceChildren(element("p", "Histórico indisponível.", "chart-empty"));
    document
      .getElementById("recent-alerts")
      .replaceChildren(element("p", "Incidentes indisponíveis.", "muted"));
    feedback(error.message, true);
  } finally {
    loading = false;
    document.getElementById("refresh").disabled = false;
  }
}
function updateMonitorForm() {
  const automatic =
    config.mode === "api" && form.elements.monitorMethod.value !== "none";
  document.getElementById("manual-status-field").hidden = automatic;
  document.getElementById("monitor-port-field").hidden =
    form.elements.monitorMethod.value !== "tcp";
  form.elements.monitorPort.required =
    automatic && form.elements.monitorMethod.value === "tcp";
}
function openForm(device) {
  if (!loaded)
    return feedback("Atualize os dados antes de cadastrar ou editar.", true);
  form.reset();
  editingId = device?.id ?? null;
  document.getElementById("device-dialog-title").textContent = device
    ? "Editar dispositivo"
    : "Novo dispositivo";
  feedback("", false, "device-error");
  if (device)
    for (const key of [
      "name",
      "ip",
      "type",
      "location",
      "status",
      "monitorMethod",
      "monitorPort",
    ])
      form.elements.namedItem(key).value =
        key === "status" && !["online", "offline"].includes(device.status)
          ? "online"
          : (device[key] ?? (key === "monitorMethod" ? "none" : ""));
  if (!device && config.mode === "mock")
    form.elements.monitorMethod.value = "none";
  updateMonitorForm();
  dialog.showModal();
}
document
  .getElementById("new-device")
  .addEventListener("click", () => openForm());
form.elements.monitorMethod.addEventListener("change", updateMonitorForm);
search.addEventListener("input", render);
statusFilter.addEventListener("change", render);
chartSelect.addEventListener("change", loadChart);
document.getElementById("refresh").addEventListener("click", () => {
  feedback("");
  load();
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  for (const key of ["name", "ip", "location"]) data[key] = data[key].trim();
  const validIp =
    data.ip.split(".").length === 4 &&
    data.ip
      .split(".")
      .every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
  if (!data.name || !data.location || !validIp)
    return feedback(
      "Preencha nome, localização e um IPv4 válido.",
      true,
      "device-error",
    );
  if (
    devices.some(
      (device) =>
        device.ip === data.ip && String(device.id) !== String(editingId),
    )
  )
    return feedback(
      "Já existe um dispositivo com esse endereço IP.",
      true,
      "device-error",
    );
  if (config.mode === "mock") {
    delete data.monitorMethod;
    delete data.monitorPort;
  } else {
    if (data.monitorMethod === "tcp")
      data.monitorPort = Number(data.monitorPort);
    else delete data.monitorPort;
    if (data.monitorMethod !== "none") delete data.status;
  }
  setSaving(form, true);
  try {
    await saveDevice(data, editingId);
    dialog.close();
    feedback(
      editingId
        ? "Dispositivo atualizado."
        : "Dispositivo cadastrado. Aguarde a coleta automática se estiver ativada.",
    );
    await load();
  } catch (error) {
    feedback(error.message, true, "device-error");
  } finally {
    setSaving(form, false);
  }
});
rows.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const device = devices.find((item) => String(item.id) === button.dataset.id);
  if (!device) return;
  if (button.dataset.action === "edit") return openForm(device);
  if (button.dataset.action === "check") {
    button.disabled = true;
    try {
      await request(`devices/${device.id}/check`, { method: "POST" });
      feedback("Verificação concluída e salva no histórico.");
      await load();
    } catch (error) {
      feedback(error.message, true);
    } finally {
      button.disabled = false;
    }
    return;
  }
  if (alerts.some((alert) => String(alert.deviceId) === String(device.id)))
    return feedback(
      "Este dispositivo tem alertas vinculados. Exclua os alertas antes de excluir o dispositivo.",
      true,
    );
  if (
    !window.confirm(
      `Excluir o dispositivo ${device.name} e seu histórico de medições?`,
    )
  )
    return;
  button.disabled = true;
  try {
    await deleteDevice(device.id);
    feedback("Dispositivo excluído.");
    await load();
  } catch (error) {
    feedback(error.message, true);
    button.disabled = false;
  }
});
try {
  await setupPage();
  config = await getConfig();
  if (config.mode === "api") notifyIncidents = setupIncidentNotifications();
  const mock = config.mode === "mock";
  document.getElementById("monitoring-fields").hidden = mock;
  document.getElementById("collection-mode").textContent = mock
    ? "Etapa 1.1 · dados simulados"
    : `Coleta automática · ${config.interval}s`;
  document.getElementById("collector-label").textContent = mock
    ? "API simulada"
    : config.monitorEnabled
      ? "Coletor ativo no servidor"
      : "Coletor pausado";
  document.getElementById("collector-description").textContent = mock
    ? "JSON Server: inventário e amostras fictícias para demonstrar o front-end."
    : `Até 20 alvos por conta. ${config.publicOnly ? "Nuvem: somente TCP em IPv4 público. O serviço gratuito pode dormir por inatividade." : "Execução local: ICMP ou TCP, incluindo a sua rede."}`;
  if (mock)
    document.getElementById("monitor-note").textContent =
      "Etapa 1.1: dados simulados no JSON Server. O coletor real está disponível na Etapa 1.2.";
  if (config.publicOnly)
    form.elements.monitorMethod.querySelector('[value="icmp"]').disabled = true;
  await load();
  if (!mock) {
    setInterval(() => {
      if (!document.hidden && !dialog.open) void load();
    }, 5000);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) void load();
    });
  }
} catch (error) {
  feedback(error.message, true);
}

import {
  listDevices,
  listAlerts,
  saveAlert,
  deleteAlert,
  getConfig,
  request,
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
import { setupIncidentNotifications } from "./notifications.js";
let notifyIncidents = () => {};
let devices = [],
  alerts = [],
  editingId = null,
  loaded = false,
  loading = false,
  followingId = null,
  config;
const rows = document.getElementById("alert-rows"),
  form = document.getElementById("alert-form"),
  dialog = document.getElementById("alert-dialog");
const search = document.getElementById("search"),
  statusFilter = document.getElementById("status-filter"),
  severityFilter = document.getElementById("severity-filter");
setupDialog(dialog);
const followupDialog = document.getElementById("followup-dialog");
const followupForm = document.getElementById("followup-form");
setupDialog(followupDialog);
const handlingLabels = {
  pending: "Não verificado",
  acknowledged: "Verificado",
  in_progress: "Em tratamento",
};
function render() {
  if (!loaded) return;
  const query = search.value.trim().toLowerCase();
  const filtered = alerts.filter((alert) => {
    const device = devices.find(
      (item) => String(item.id) === String(alert.deviceId),
    );
    const content =
      `${device?.name} ${device?.ip} ${alert.message} ${alert.operatorNote || ""}`.toLowerCase();
    return (
      content.includes(query) &&
      (!statusFilter.value || alert.status === statusFilter.value) &&
      (!severityFilter.value || alert.severity === severityFilter.value)
    );
  });
  rows.replaceChildren();
  for (const alert of [...filtered].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  )) {
    const device = devices.find(
      (item) => String(item.id) === String(alert.deviceId),
    );
    const row = element("tr"),
      host = cell(device?.name || "Dispositivo removido", "device-name");
    row.dataset.severity = alert.severity;
    row.dataset.status = alert.status;
    host.appendChild(element("span", device?.ip || "", "subtext device-ip"));
    const severity = cell(),
      status = cell(),
      controls = cell();
    severity.appendChild(badge(alert.severity));
    status.appendChild(badge(alert.status));
    const buttons = element("div", undefined, "row-actions");
    buttons.appendChild(action("Acompanhar", "followup", alert.id));
    if (alert.status === "open" && alert.source !== "automatic")
      buttons.appendChild(action("Resolver", "resolve", alert.id, "resolve"));
    if (alert.source !== "automatic")
      buttons.appendChild(action("Editar", "edit", alert.id));
    if (alert.source !== "automatic" || alert.status === "resolved")
      buttons.appendChild(action("Excluir", "delete", alert.id, "danger"));
    else
      status.appendChild(element("span", "Aguardando recuperação", "subtext"));
    if (alert.resolvedAt)
      status.appendChild(
        element(
          "span",
          new Date(alert.resolvedAt).toLocaleString("pt-BR", {
            dateStyle: "short",
            timeStyle: "short",
          }),
          "subtext",
        ),
      );
    controls.appendChild(buttons);
    const message = cell(undefined, "message-cell");
    const copy = element("div", alert.message, "incident-copy");
    copy.appendChild(
      element(
        "span",
        alert.source === "automatic"
          ? "Automático · coletor"
          : "Manual · operador",
        "subtext",
      ),
    );
    message.appendChild(copy);
    if (alert.handlingStatus && alert.handlingStatus !== "pending") {
      const prefix =
        alert.status === "resolved"
          ? "Atendimento registrado: "
          : "Atendimento: ";
      message.appendChild(
        element(
          "span",
          prefix + handlingLabels[alert.handlingStatus],
          "followup-summary",
        ),
      );
    }
    if (alert.operatorNote)
      message.appendChild(
        element("span", `Operador: ${alert.operatorNote}`, "operator-note"),
      );
    row.append(
      host,
      message,
      severity,
      status,
      cell(
        new Date(alert.createdAt).toLocaleString("pt-BR", {
          dateStyle: "short",
          timeStyle: "short",
        }),
      ),
      controls,
    );
    rows.appendChild(row);
  }
  if (!filtered.length)
    emptyRow(
      rows,
      alerts.length
        ? "Nenhum alerta corresponde aos filtros."
        : "Nenhum alerta registrado.",
    );
  document.getElementById("alert-total").textContent =
    `${filtered.length} de ${alerts.length} alertas · ${alerts.filter((alert) => alert.status === "open").length} abertos`;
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
  } catch (error) {
    loaded = false;
    devices = [];
    alerts = [];
    emptyRow(
      rows,
      "Dados indisponíveis. Confira o servidor e clique em Atualizar.",
    );
    document.getElementById("alert-total").textContent =
      "Não foi possível carregar os dados.";
    feedback(error.message, true);
  } finally {
    loading = false;
    document.getElementById("refresh").disabled = false;
  }
}
function openForm(alert) {
  if (!loaded)
    return feedback("Atualize os dados antes de registrar ou editar.", true);
  if (!devices.length)
    return feedback(
      "Cadastre um dispositivo no Painel antes de registrar um alerta.",
      true,
    );
  form.reset();
  editingId = alert?.id ?? null;
  document.getElementById("alert-dialog-title").textContent = alert
    ? "Editar alerta"
    : "Novo alerta";
  feedback("", false, "alert-error");
  const select = form.elements.namedItem("deviceId");
  select.replaceChildren();
  const placeholder = element("option", "Selecione um dispositivo");
  placeholder.value = "";
  select.appendChild(placeholder);
  for (const device of devices) {
    const option = element("option", `${device.name} · ${device.ip}`);
    option.value = device.id;
    select.appendChild(option);
  }
  if (alert)
    for (const key of ["deviceId", "message", "severity", "status"])
      form.elements.namedItem(key).value = alert[key];
  dialog.showModal();
}
function openFollowUp(alert) {
  followingId = alert.id;
  document.getElementById("followup-help").textContent =
    config.mode === "api"
      ? "O acompanhamento registra seu atendimento. A recuperação do alvo continua sendo determinada pelo coletor."
      : "Neste modo, o acompanhamento fica salvo no JSON Server. A coleta automática pertence à Etapa 1.2.";
  const device = devices.find(
    (item) => String(item.id) === String(alert.deviceId),
  );
  document.getElementById("followup-context").textContent =
    `${device?.name || "Dispositivo"} · ${alert.message}`;
  followupForm.elements.handlingStatus.value =
    alert.handlingStatus || "pending";
  followupForm.elements.operatorNote.value = alert.operatorNote || "";
  feedback("", false, "followup-error");
  followupDialog.showModal();
}
followupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(followupForm));
  data.operatorNote = data.operatorNote.trim();
  setSaving(followupForm, true);
  try {
    if (config.mode === "api")
      await request(`alerts/${followingId}/follow-up`, {
        method: "PATCH",
        body: data,
      });
    else
      await saveAlert(
        { ...data, followedUpAt: new Date().toISOString() },
        followingId,
      );
    followupDialog.close();
    feedback("Acompanhamento salvo.");
    await load();
  } catch (error) {
    feedback(error.message, true, "followup-error");
  } finally {
    setSaving(followupForm, false);
  }
});
document
  .getElementById("new-alert")
  .addEventListener("click", () => openForm());
search.addEventListener("input", render);
statusFilter.addEventListener("change", render);
severityFilter.addEventListener("change", render);
document.getElementById("refresh").addEventListener("click", () => {
  feedback("");
  load();
});
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.message = data.message.trim();
  if (!data.message || !data.deviceId)
    return feedback(
      "Selecione o dispositivo e descreva o incidente.",
      true,
      "alert-error",
    );
  if (!editingId) data.createdAt = new Date().toISOString();
  setSaving(form, true);
  try {
    await saveAlert(data, editingId);
    dialog.close();
    feedback(editingId ? "Alerta atualizado." : "Alerta registrado.");
    await load();
  } catch (error) {
    feedback(error.message, true, "alert-error");
  } finally {
    setSaving(form, false);
  }
});
rows.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const alert = alerts.find((item) => String(item.id) === button.dataset.id);
  if (button.dataset.action === "followup") return openFollowUp(alert);
  if (button.dataset.action === "edit") return openForm(alert);
  if (
    button.dataset.action === "delete" &&
    !window.confirm("Excluir este alerta?")
  )
    return;
  button.disabled = true;
  try {
    if (button.dataset.action === "resolve")
      await saveAlert({ status: "resolved" }, alert.id);
    else await deleteAlert(alert.id);
    feedback(
      button.dataset.action === "resolve"
        ? "Alerta marcado como resolvido."
        : "Alerta excluído.",
    );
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
  await load();
  if (config.mode === "mock") {
    document.querySelector(".demo-label").textContent =
      "Etapa 1.1 · dados simulados";
    document.querySelector(".page-note").textContent =
      "Nesta etapa, os alertas são exemplos cadastrados e resolvidos manualmente. A coleta automática pertence à Etapa 1.2.";
  } else
    setInterval(() => {
      if (!document.hidden && !dialog.open && !followupDialog.open) void load();
    }, 5000);
} catch (error) {
  feedback(error.message, true);
}

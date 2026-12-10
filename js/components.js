// Valores vindos da API são texto, nunca HTML executável.
export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}
export const cell = (text, className) => element("td", text, className);
const labels = {
  online: "Online",
  offline: "Offline",
  open: "Aberto",
  resolved: "Resolvido",
  critical: "Crítico",
  warning: "Aviso",
  info: "Informativo",
  unknown: "Aguardando",
  stale: "Sem coleta recente",
};
export const badge = (value) =>
  element("span", labels[value] || value, `badge ${value}`);
export function action(label, actionName, id, className = "") {
  const button = element("button", label, className);
  button.type = "button";
  button.dataset.action = actionName;
  button.dataset.id = id;
  return button;
}
export function emptyRow(body, message, columns = 6) {
  const row = element("tr");
  const content = cell(message, "empty");
  content.colSpan = columns;
  row.appendChild(content);
  body.replaceChildren(row);
}
let feedbackTimer;
function dismissFeedback(target) {
  clearTimeout(feedbackTimer);
  if (
    typeof target.hidePopover === "function" &&
    target.matches(":popover-open")
  )
    target.hidePopover();
  target.hidden = true;
}
export function feedback(message, error = false, id = "feedback") {
  const target = document.getElementById(id);
  // Erros de formulário continuam junto ao campo; mensagens gerais viram toast.
  if (id === "feedback") {
    clearTimeout(feedbackTimer);
    if (!message) return dismissFeedback(target);
    target.classList.add("toast");
    target.classList.toggle("error", error);
    const icon = element("span", error ? "!" : "✓", "toast-icon");
    icon.setAttribute("aria-hidden", "true");
    const close = action("×", "dismiss", "", "toast-close");
    close.setAttribute("aria-label", "Fechar notificação");
    close.addEventListener("click", () => dismissFeedback(target));
    target.replaceChildren(
      icon,
      element("span", message, "toast-message"),
      close,
    );
    target.hidden = false;
    // Popover usa a camada superior nativa, inclusive acima de um dialog.
    if (typeof target.showPopover === "function") {
      target.setAttribute("popover", "manual");
      if (!target.matches(":popover-open")) target.showPopover();
    }
    feedbackTimer = setTimeout(
      () => dismissFeedback(target),
      error ? 10000 : 7000,
    );
    return;
  }
  target.textContent = message;
  target.hidden = !message;
  target.classList.toggle("error", error);
}
export function setSaving(form, saving) {
  for (const control of form.elements) control.disabled = saving;
  form.setAttribute("aria-busy", String(saving));
}
export function setupDialog(dialog) {
  dialog
    .querySelectorAll("[data-close]")
    .forEach((button) =>
      button.addEventListener("click", () => dialog.close()),
    );
}
export async function setupPage() {
  const { getConfig, request } = await import("./api.js");
  const config = await getConfig();
  const target = document.getElementById("session");
  if (config.mode === "mock") {
    target.appendChild(element("span", "Etapa 1.1"));
    return;
  }
  if (!sessionStorage.getItem("pulsenoc-token")) {
    location.replace("login.html");
    throw new Error("Entre para acessar o painel.");
  }
  const user = await request("auth/me");
  target.appendChild(element("span", user.name, "session-name"));
  const logout = action("Sair", "logout", "", "secondary");
  logout.addEventListener("click", () => {
    sessionStorage.removeItem("pulsenoc-token");
    location.href = "login.html";
  });
  target.appendChild(logout);
}

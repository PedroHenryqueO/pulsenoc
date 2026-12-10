import { getConfig, request } from "./api.js";
import { feedback, setSaving } from "./components.js";
const form = document.getElementById("auth-form");
const loginTab = document.getElementById("login-tab");
const registerTab = document.getElementById("register-tab");
let registering = false;
function switchMode(register) {
  registering = register;
  loginTab.setAttribute("aria-selected", String(!register));
  registerTab.setAttribute("aria-selected", String(register));
  document.getElementById("name-field").hidden = !register;
  form.elements.name.required = register;
  form.elements.password.autocomplete = register
    ? "new-password"
    : "current-password";
  document.getElementById("auth-title").textContent = register
    ? "Crie sua conta"
    : "Bem-vindo de volta";
  document.getElementById("auth-description").textContent = register
    ? "Organize os dispositivos e alertas da sua rede."
    : "Entre para acompanhar seus dispositivos e alertas.";
  document.getElementById("auth-submit").textContent = register
    ? "Criar conta"
    : "Entrar no PulseNOC";
  feedback("");
}
loginTab.addEventListener("click", () => switchMode(false));
registerTab.addEventListener("click", () => switchMode(true));
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const { name, email, password } = Object.fromEntries(new FormData(form));
  setSaving(form, true);
  loginTab.disabled = true;
  registerTab.disabled = true;
  try {
    if (registering) {
      await request("auth/register", {
        method: "POST",
        body: { name: name.trim(), email: email.trim(), password },
      });
      switchMode(false);
      form.elements.password.value = "";
      feedback("Conta criada. Entre com seu e-mail e senha.");
    } else {
      const data = await request("auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      sessionStorage.setItem("pulsenoc-token", data.token);
      location.href = "index.html";
    }
  } catch (error) {
    feedback(error.message, true);
  } finally {
    setSaving(form, false);
    loginTab.disabled = false;
    registerTab.disabled = false;
  }
});
try {
  const config = await getConfig();
  if (config.mode === "mock") location.replace("index.html");
} catch {
  feedback(
    "Não foi possível conectar ao servidor. Confira se ele está em execução.",
    true,
  );
}

let configuration;
export async function getConfig() {
  if (!configuration) {
    let response;
    try {
      response = await fetch("/config.json", {
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new Error(
        "Não foi possível conectar ao servidor. Confira se ele está em execução.",
      );
    }
    if (!response.ok)
      throw new Error(
        "Abra o projeto pelo servidor local para carregar a configuração.",
      );
    configuration = await response.json();
  }
  return configuration;
}

// Concentra os métodos HTTP, JSON, token e mensagens de erro.
export async function request(resource, { method = "GET", body } = {}) {
  const config = await getConfig();
  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const token = sessionStorage.getItem("pulsenoc-token");
  if (config.mode === "api" && token) headers.Authorization = `Bearer ${token}`;
  let response;
  try {
    response = await fetch(`${config.apiBase}/${resource}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error(
      "Não foi possível conectar ao servidor. Confira se ele está em execução e tente atualizar.",
    );
  }
  if (
    response.status === 401 &&
    config.mode === "api" &&
    !["auth/login", "auth/register"].includes(resource)
  ) {
    sessionStorage.removeItem("pulsenoc-token");
    location.href = "login.html";
    throw new Error("Sua sessão terminou. Entre novamente.");
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.message ||
        `Não foi possível concluir a operação (HTTP ${response.status}).`,
    );
  }
  return response.status === 204 ? null : response.json();
}
export const listDevices = () => request("devices");
export const listAlerts = () => request("alerts");
export const saveDevice = (data, id) =>
  request(id ? `devices/${id}` : "devices", {
    method: id ? "PATCH" : "POST",
    body: data,
  });
export const deleteDevice = (id) =>
  request(`devices/${id}`, { method: "DELETE" });
export const saveAlert = (data, id) =>
  request(id ? `alerts/${id}` : "alerts", {
    method: id ? "PATCH" : "POST",
    body: data,
  });
export const deleteAlert = (id) =>
  request(`alerts/${id}`, { method: "DELETE" });

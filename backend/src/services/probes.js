import { Socket, isIP } from "node:net";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { performance } from "node:perf_hooks";

const run = promisify(execFile);

// A nuvem só verifica IPv4 públicos; endereços internos e especiais são recusados.
export function isPublicIPv4(address) {
  if (isIP(address) !== 4) return false;
  const [a, b, c] = address.split(".").map(Number);
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

export function tcpProbe(ip, port, timeout = 2000) {
  return new Promise((resolve) => {
    const socket = new Socket();
    const start = performance.now();
    let finished = false;
    function done(success, detail) {
      if (finished) return;
      finished = true;
      socket.destroy();
      resolve({
        success,
        latencyMs: success
          ? Math.round((performance.now() - start) * 10) / 10
          : null,
        detail,
      });
    }
    socket.setTimeout(timeout);
    socket.once("connect", () => done(true, `Porta TCP ${port} respondeu.`));
    socket.once("timeout", () => done(false, "Tempo limite da conexão TCP."));
    socket.once("error", () =>
      done(false, `Sem conexão na porta TCP ${port}.`),
    );
    socket.connect({ host: ip, port });
  });
}

export function parsePing(output) {
  const match = output.match(/(?:time|tempo|temps|zeit)[=<]\s*([\d.,]+)\s*ms/i);
  return match ? Number(match[1].replace(",", ".")) : null;
}

export async function pingProbe(ip) {
  const args =
    process.platform === "win32"
      ? ["-n", "1", "-w", "2000", ip]
      : [
          "-n",
          "-c",
          "1",
          "-W",
          process.platform === "linux" ? "2" : "2000",
          ip,
        ];
  try {
    // Sem shell: o IPv4 validado é um argumento, não um comando concatenado.
    const { stdout } = await run("ping", args, {
      timeout: 3500,
      windowsHide: true,
    });
    const latencyMs = parsePing(stdout);
    return {
      success: latencyMs !== null,
      latencyMs,
      detail:
        latencyMs === null
          ? "Sem resposta ICMP reconhecida."
          : "Resposta ICMP recebida.",
    };
  } catch (error) {
    if (
      error.code === "ENOENT" ||
      /operation not permitted|permission denied/i.test(error.stderr || "")
    )
      throw new Error(
        "ICMP indisponível neste servidor. Use uma verificação TCP.",
      );
    return {
      success: false,
      latencyMs: null,
      detail: "Sem resposta ICMP no tempo limite.",
    };
  }
}

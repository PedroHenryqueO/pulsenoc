// SVG criado pelo DOM: sem biblioteca gráfica e sem números simulados na etapa 1.2.
const ns = "http://www.w3.org/2000/svg";
function shape(tag, attributes = {}, text) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  if (text !== undefined) node.textContent = text;
  return node;
}
export function drawChart(target, checks, interval = 15) {
  target.replaceChildren();
  if (!checks.length) {
    const message = document.createElement("p");
    message.className = "chart-empty";
    message.textContent =
      "Ainda não há medições. Ative ICMP ou TCP no cadastro e aguarde a primeira verificação.";
    target.appendChild(message);
    return;
  }
  const samples = [...checks].reverse();
  const first = new Date(samples[0].checkedAt).getTime();
  const last = new Date(samples.at(-1).checkedAt).getTime();
  const duration = Math.max(last - first, interval * 1000);
  const maximum =
    Math.max(10, ...samples.map((sample) => sample.latencyMs || 0)) * 1.2;
  const svg = shape("svg", {
    viewBox: "0 0 680 210",
    role: "img",
    "aria-label":
      "Tempo de resposta em milissegundos; cruzes indicam falhas e lacunas indicam ausência de amostras.",
  });
  for (let row = 0; row <= 3; row++) {
    const y = 18 + row * 48;
    svg.append(
      shape("line", { x1: 48, x2: 662, y1: y, y2: y, class: "chart-gridline" }),
    );
    svg.append(
      shape(
        "text",
        { x: 39, y: y + 4, "text-anchor": "end", class: "chart-axis" },
        Math.round(maximum * (1 - row / 3)),
      ),
    );
  }
  svg.append(
    shape(
      "text",
      { x: 48, y: 203, class: "chart-axis" },
      new Date(first).toLocaleTimeString("pt-BR"),
    ),
  );
  svg.append(
    shape(
      "text",
      { x: 662, y: 203, "text-anchor": "end", class: "chart-axis" },
      new Date(last).toLocaleTimeString("pt-BR"),
    ),
  );
  let previous;
  for (const sample of samples) {
    const time = new Date(sample.checkedAt).getTime();
    const x = 48 + ((time - first) / duration) * 614;
    if (!sample.success || sample.latencyMs === null) {
      svg.append(
        shape("path", {
          d: `M${x - 4} 174l8 8m0-8l-8 8`,
          class: "chart-failure",
        }),
      );
      previous = undefined;
      continue;
    }
    const y = 18 + (1 - sample.latencyMs / maximum) * 144;
    if (previous && time - previous.time < interval * 3000)
      svg.append(
        shape("line", {
          x1: previous.x,
          y1: previous.y,
          x2: x,
          y2: y,
          class: "chart-line",
        }),
      );
    const point = shape("circle", { cx: x, cy: y, r: 4, class: "chart-point" });
    point.appendChild(
      shape(
        "title",
        {},
        `${new Date(time).toLocaleTimeString("pt-BR")}: ${sample.latencyMs} ms`,
      ),
    );
    svg.appendChild(point);
    previous = { x, y, time };
  }
  target.appendChild(svg);
}
export function elapsed(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(date)) / 1000));
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}min`;
  return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}min`;
}

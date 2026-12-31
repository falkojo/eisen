// Kleine Helfer für Darstellung: sicheres HTML, Formatierung, Dialoge, Diagramm.
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const part = (v) =>
  v instanceof Raw ? v.s : Array.isArray(v) ? v.map(part).join("") : v == null || v === false ? "" : String(v).replace(/[&<>"']/g, (c) => ESC[c]);

/** Template-Tag: alles Eingesetzte wird maskiert, außer es stammt selbst aus html``. false wird nur in aria-Attributen geschrieben. */
export const html = (strings, ...values) => new Raw(strings.reduce((out, s, i) => out + (values[i - 1] === false && /aria-\w+="$/.test(out) ? "false" : part(values[i - 1])) + s));

const ICONS = {
  swap: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  bar: "M2 12h20M6 7v10M9 5v14M15 5v14M18 7v10", barOff: "M2 12h7M15 12h7M6 9.5v7.5M9 12v7M15 5v7M18 7v7.5M3.5 3.5l17 17", list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  chart: "M4 20V11M10 20V4M16 20v-6M21 20H3", gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
  check: "M5 12.5l4.5 4.5L19 7.5", plus: "M12 5v14M5 12h14", star: "M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z", back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", more: "M5 12h.01M12 12h.01M19 12h.01",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 9v4l2.5 1.5M9.5 2h5",
  timerOff: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16M12 9v4l2.5 1.5M9.5 2h5M3.5 3.5l17 17",
  grip: "M4 8h16M4 12h16M4 16h16", trash: "M4.5 7h15M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M6.5 7l.7 11.2a2 2 0 0 0 2 1.8h5.6a2 2 0 0 0 2-1.8L17.5 7M10.3 11v5M13.7 11v5", close: "M6 6l12 12M18 6L6 18",
  play: "M8 5.5v13l11-6.5z", calendar: "M4 9h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M8 3v3M16 3v3M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01",
  flame: "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.500a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.500z",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  link: "M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2",
};
export const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[name]}"/></svg>`;

const LOCALE = "en-GB";
export const fmt = (n, digits = 2) => Number(n).toLocaleString(LOCALE, { maximumFractionDigits: digits });
/** Für Eingabefelder: ohne Tausenderkomma, das beim Lesen als Dezimalkomma gälte. */
export const inputText = (n) => String(Math.round(n * 100) / 100);
export const parseNum = (s) => { const n = parseFloat(String(s).replace(",", ".")); return Number.isFinite(n) && n >= 0 ? Math.min(n, 9999) : 0; };
export const clock = (sec) => {
  const s = Math.max(0, Math.round(sec)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, pad = (x) => String(x).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
};
/** Zeitangabe zum Lesen: "45 s", ab zwei Minuten "20:00 min". */
export const timeText = (sec) => (sec < 120 ? `${fmt(sec, 0)} s` : `${clock(sec)} min`);
export const dateText = (d, options = { weekday: "short", day: "numeric", month: "short" }) => new Date(d).toLocaleDateString(LOCALE, options);
export const timeOfDay = (d) => new Date(d).toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" });
export const minutes = (w) => Math.max(1, Math.round((Date.parse(w.endedAt) - Date.parse(w.startedAt)) / 60000));
export const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
export function ago(date) {
  const day = (d) => { const x = new Date(d); return Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()); };
  const n = Math.round((day(Date.now()) - day(date)) / 864e5);
  return n <= 0 ? "Today" : n === 1 ? "Yesterday" : n < 14 ? `${n} days ago` : `${Math.floor(n / 7)} weeks ago`;
}

let toastEl = null;
const toastBox = () => (toastEl ??= document.getElementById("toast"));
export const hideToast = () => toastBox().classList.remove("show");

/** action: { label, run } für einen Knopf wie "Undo". Bei offenem Blatt steht die Meldung darin, denn alles dahinter ist gesperrt. */
export function toast(message, action) {
  const el = toastBox();
  el.innerHTML = html`<span>${message}</span>${action && html`<button>${action.label}</button>`}`;
  if (action) el.querySelector("button").onclick = () => { hideToast(); action.run(); };
  (dialog().open ? dialog() : document.body).append(el);
  el.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(hideToast, action ? 6000 : 3200);
}
/** Holt die Meldung aus einem geschlossenen Blatt zurück auf die Seite. */
export const freeToast = () => document.body.append(toastBox());

const dialog = () => document.getElementById("sheet");
export function openSheet(content, className = "") {
  const d = dialog();
  d.className = className; d.innerHTML = content;
  if (!d.open) d.showModal();
  d.focus({ preventScroll: true }); // sonst klappt am Handy sofort die Tastatur auf
  d.scrollTop = 0;
}
export const closeSheet = () => dialog().open && dialog().close();

/** Rückfrage im App-Stil. Liefert true oder false. */
export function ask(title, text, yes, danger = false, no = "Cancel") {
  return new Promise((resolve) => {
    openSheet(html`<h2>${title}</h2><p>${text}</p>
      <div class="stack"><button class="btn ${danger ? "danger" : "primary"}" value="yes">${yes}</button><button class="btn" value="no">${no}</button></div>`);
    const d = dialog(); let answer = false;
    const click = (e) => { const b = e.target.closest("button[value]"); if (b) { answer = b.value === "yes"; d.close(); } };
    d.addEventListener("click", click);
    d.addEventListener("close", () => { d.removeEventListener("click", click); resolve(answer); }, { once: true });
  });
}

/** Winziger Verlauf ohne Achsen für Listen. */
export function sparkline(values) {
  const last = values.slice(-12), lo = Math.min(...last), hi = Math.max(...last), y = (v) => (hi === lo ? 12 : 21 - ((v - lo) / (hi - lo)) * 18);
  if (last.length < 2) return "";
  return html`<svg class="spark" viewBox="0 0 64 24" aria-hidden="true"><path d="${last.map((v, i) => `${i ? "L" : "M"}${(2 + (i / (last.length - 1)) * 60).toFixed(1)} ${y(v).toFixed(1)}`).join("")}"/></svg>`;
}

/** Liniendiagramm einer Reihe. points: [{ date, value }], älteste zuerst. */
export function lineChart(el, points, format) {
  const W = el.clientWidth, H = 210, L = 4, R = 46, T = 30, B = 26;
  if (!W || !points.length) return;
  const values = points.map((p) => p.value), lo = Math.min(...values), hi = Math.max(...values);
  const raw = (hi - lo || hi || 1) / 3, mag = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map((f) => f * mag).find((s) => s >= raw);
  const y0 = Math.max(0, Math.floor(lo / step - 0.2) * step), y1 = Math.max(y0 + step, Math.ceil(hi / step + 0.1) * step);
  const t0 = Date.parse(points[0].date), t1 = Date.parse(points.at(-1).date);
  const x = (p) => (t1 === t0 ? (L + W - R) / 2 : L + 6 + ((Date.parse(p.date) - t0) / (t1 - t0)) * (W - R - L - 12));
  const y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const ticks = []; for (let v = y0; v <= y1 + step / 1e6; v += step) ticks.push(v);
  const short = { day: "numeric", month: "short" };
  el.innerHTML = html`<svg width="${W}" height="${H}" role="img" aria-label="History from ${format(values[0])} to ${format(values.at(-1))}">
    ${ticks.map((v) => html`<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${W - R + 8}" y="${y(v) + 4}">${fmt(v, 1)}</text>`)}
    <path class="line" d="${points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(1)} ${y(p.value).toFixed(1)}`).join("")}"/>
    <line class="cross" y1="${T}" y2="${H - B}"/><circle class="dot" r="5"/>
    <text class="tip" y="16"></text>
    <text x="${L}" y="${H - 4}">${dateText(points[0].date, short)}</text>
    ${t1 !== t0 && html`<text x="${W - R}" y="${H - 4}" text-anchor="end">${dateText(points.at(-1).date, short)}</text>`}</svg>`;
  const svg = el.firstElementChild, cross = svg.querySelector(".cross"), dot = svg.querySelector(".dot"), tip = svg.querySelector(".tip");
  const show = (p) => {
    const px = x(p); cross.setAttribute("x1", px); cross.setAttribute("x2", px); dot.setAttribute("cx", px); dot.setAttribute("cy", y(p.value));
    tip.textContent = `${format(p.value)}, ${dateText(p.date, short)}`;
    const half = tip.getComputedTextLength() / 2;
    tip.setAttribute("x", Math.max(L, Math.min(W - 2 * half - L, px - half)));
  };
  const move = (e) => { const mx = e.clientX - svg.getBoundingClientRect().left; show(points.reduce((a, b) => (Math.abs(x(b) - mx) < Math.abs(x(a) - mx) ? b : a))); };
  svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
  show(points.at(-1));
}

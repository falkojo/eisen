// Die zwei Flammen der Woche: stehend als SVG, bewegt auf einer Zeichenfläche. Beides nutzt dieselben Formen. Die Feier steht in party.js.
import { html } from "./ui.js";

// Umrisse im Feld 100 × 120, je Zeile eine Kurve. base ist der Punkt am Boden, aus dem die Flamme wächst.
export const SMALL = { base: 35, start: [24, 45], curves: [[47, 54, 60, 72, 60, 90], [60, 106, 49, 116, 35, 116], [20, 116, 10, 106, 10, 91], [10, 73, 29, 66, 24, 45]] };
export const LARGE = { base: 57, start: [50, 4], curves: [[80, 20, 91, 50, 91, 77], [91, 100, 76, 116, 57, 116], [38, 116, 25, 102, 25, 83], [25, 56, 58, 42, 50, 4]] };
export const FLOOR = 116, COLORS = { small: ["#ffa552", "#ffbf6e"], large: ["#ff6550", "#ff8157"], both: ["#ffeccb", "#ffd596"] }, GREY = { small: "#363d48", large: "#2b313a", both: "#48515e" };

export const mix = (a, b, x) => a + (b - a) * x;
/** Teilt jede Kurve in vier, die Form bleibt gleich. So kann sich der Umriss weich biegen, statt nur zu kippen. */
function split({ base, start, curves }) {
  const parts = [], cut = (p, x) => {
    const [a, b, c, d] = p, m = (u, v) => [mix(u[0], v[0], x), mix(u[1], v[1], x)], ab = m(a, b), bc = m(b, c), cd = m(c, d), l = m(ab, bc), r = m(bc, cd), mid = m(l, r);
    return [[a, ab, l, mid], [mid, r, cd, d]];
  };
  let from = start;
  for (const c of curves) {
    const whole = [from, [c[0], c[1]], [c[2], c[3]], [c[4], c[5]]];
    for (const half of cut(whole, 0.5)) for (const quarter of cut(half, 0.5)) parts.push(quarter.slice(1).flat());
    from = whole[3];
  }
  return { base, start, curves: parts };
}

/**
 * Umriss einer Flamme. In der Höhe h (0 Boden, 1 Spitze): size(h) Anteil der vollen Höhe, lean(h) Versatz zur Seite.
 * width: Breite, 1 ist die volle.
 */
export function outline({ base, start, curves }, size = () => 1, lean = () => 0, width = size(0.5) ** 0.8) {
  const top = FLOOR - start[1];
  const point = (x, y) => {
    const h = (FLOOR - y) / top;
    return `${(base + (x - base) * width + lean(h)).toFixed(2)} ${(FLOOR - h * top * size(h)).toFixed(2)}`;
  };
  return `M${point(...start)}${curves.map((c) => `C${point(c[0], c[1])} ${point(c[2], c[3])} ${point(c[4], c[5])}`).join("")}Z`;
}

/** Jede Flamme ist die halbe Woche: erst füllt sich die kleine, dann die große. Kleine Anteile bleiben gut sichtbar. */
export const sizes = (level) => [level * 2, level * 2 - 1].map((share) => Math.min(1, Math.max(0, share)) ** 0.7);

let ids = 0;
/** Die Flammen im Stand level (0 bis 1). */
export function flames(level) {
  const id = `f${++ids}`, [s, l] = sizes(level);
  const layer = (small, large, colors, key) => html`<clipPath id="${id}${key}"><path d="${large}"/></clipPath><path d="${large}" fill="${colors.large}"/><path d="${small}" fill="${colors.small}"/><path d="${small}" fill="${colors.both}" clip-path="url(#${id}${key})"/>`;
  const fills = Object.fromEntries(Object.keys(COLORS).map((name) => [name, `url(#${id}${name})`]));
  return html`<svg class="fire" viewBox="0 0 100 120" aria-hidden="true"><defs>${Object.entries(COLORS).map(([name, [top, bottom]]) => html`<linearGradient id="${id}${name}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${name === "large" ? 4 : 45}" y2="${FLOOR}"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`)}</defs>${level < 1 && layer(outline(SMALL), outline(LARGE), GREY, "g")}${level > 0 && layer(outline(SMALL, () => s), outline(LARGE, () => l), fills, "c")}</svg>`;
}

/* ---------- Bewegung ---------- */

export const clamp = (v) => Math.min(1, Math.max(0, v));
/** Fortschritt 0 bis 1 zwischen zwei Zeitpunkten in Sekunden. */
export const between = (t, from, to) => clamp((t - from) / (to - from));
export const smooth = (x) => x * x * x * (x * (6 * x - 15) + 10);
/** Schnellt hoch, geht über das Ziel hinaus und schwingt aus. bounce: 0 ohne Überschwingen, darüber lebhafter. */
const spring = (t, pace, bounce) => {
  if (t <= 0) return 0;
  const swing = pace * (0.35 + bounce), damp = pace * (0.95 - 0.55 * bounce);
  return 1 - Math.exp(-damp * t) * (Math.cos(swing * t) + (damp / swing) * Math.sin(swing * t));
};

const MARGIN = 70, FIELD = { x: 100 + 2 * MARGIN, y: 120 + 2 * MARGIN };
/** Ab diesem Radius brennt die ganze Flamme. */
export const BURNT = 190;
export const FINE = [split(SMALL), split(LARGE)];
/** Zeichenfläche genau über einer stehenden Flamme, mit Rand für die Bewegung. */
function stage(rect) {
  const canvas = document.createElement("canvas"), unit = rect.width / 100, sharp = Math.min(3, window.devicePixelRatio || 1);
  canvas.className = "blaze";
  canvas.width = Math.round(FIELD.x * unit * sharp); canvas.height = Math.round(FIELD.y * unit * sharp);
  canvas.style.cssText = `width:${FIELD.x * unit}px;height:${FIELD.y * unit}px;left:${-MARGIN * unit}px;top:${-MARGIN * unit}px`;
  const ctx = canvas.getContext("2d");
  ctx.scale(unit * sharp, unit * sharp); ctx.translate(MARGIN, MARGIN);
  const fills = Object.fromEntries(Object.entries(COLORS).map(([name, stops]) => {
    const fill = ctx.createLinearGradient(0, name === "large" ? 4 : 45, 0, FLOOR);
    stops.forEach((color, i) => fill.addColorStop(i, color));
    return [name, fill];
  }));
  const side = document.createElement("canvas").getContext("2d");
  side.canvas.width = canvas.width; side.canvas.height = canvas.height;
  return { canvas, ctx, side, fills, still: [new Path2D(outline(SMALL)), new Path2D(outline(LARGE))] };
}

/**
 * Malt beide Flammen und ihre Überschneidung. burn: Radius je Flamme, bis zu dem sie vom Boden aus schon brennt. Der Rand
 * ist weich, dafür entsteht die Farbe erst auf der Nebenfläche side. at: wo deren Ecke auf der Zeichenfläche liegt.
 */
export function paint(ctx, [small, large], colors, alpha, burn, side, at = [0, 0]) {
  if (alpha <= 0) return;
  const layer = (fill, path, inside, ...flames) => {
    const open = burn ? flames.filter((i) => burn[i] < BURNT) : [];
    if (burn && flames.some((i) => burn[i] <= 0)) return;
    const c = open.length ? side : ctx;
    c.save();
    if (open.length) { c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, c.canvas.width, c.canvas.height); const m = ctx.getTransform(); m.e -= at[0]; m.f -= at[1]; c.setTransform(m); } else c.globalAlpha = alpha;
    if (inside) { c.save(); c.clip(inside); }
    c.fillStyle = fill; c.fill(path);
    if (inside) c.restore();
    for (const i of open) {
      const x = [SMALL, LARGE][i].base, edge = c.createRadialGradient(x, FLOOR, 0, x, FLOOR, burn[i]);
      edge.addColorStop(0.62, "#000"); edge.addColorStop(1, "#0000");
      c.globalCompositeOperation = "destination-in"; c.fillStyle = edge; c.fillRect(-2 * MARGIN, -2 * MARGIN, 2 * FIELD.x, 2 * FIELD.y);
    }
    c.restore();
    if (open.length) { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(side.canvas, ...at); ctx.restore(); }
  };
  layer(colors.large, large, null, 1); layer(colors.small, small, null, 0); layer(colors.both, small, large, 0, 1);
  ctx.globalAlpha = 1;
}

/**
 * Züngeln: der runde Boden steht still, nur nach oben hin bewegt sich die Flamme. Wellen laufen zur Spitze, dort reckt und
 * duckt sie sich. Ungerade Tempi, damit sich nichts sichtbar wiederholt.
 */
export const flicker = (t, i) => {
  const a = 5.1 + 0.9 * i, b = 8.3 - 0.8 * i, shift = i * 2.1;
  return {
    lean: (h) => h ** 2.2 * (3.4 * Math.sin(a * t - 3.2 * h + shift) + 1.7 * Math.sin(b * t - 5 * h + 1.4 * shift)),
    reach: (h) => h ** 2 * (0.034 * Math.sin(0.83 * b * t + shift + 1) + 0.022 * Math.sin(1.31 * a * t + 2 * shift)),
  };
};

/**
 * Ein Bild. size(i, h): Anteil der vollen Höhe der Flamme i in der Höhe h, width: Breite dazu, wind: Stärke des Züngelns,
 * grey: Sichtbarkeit der grauen Form. burn: siehe paint(), kept(i): so weit war die Flamme schon vorher gefüllt.
 */
function draw({ ctx, side, fills, still }, t, size, { wind, grey, burn, kept, width = (i) => size(i, 0) ** 0.8 }) {
  ctx.clearRect(-MARGIN, -MARGIN, FIELD.x, FIELD.y);
  const paths = (part) => FINE.map((shape, i) => {
    const { lean, reach } = flicker(t, i), share = part(i);
    return size(i, 0) <= 0 || share <= 0 ? new Path2D() : new Path2D(outline(shape, (h) => share * size(i, h) * (1 + wind * reach(h)), (h) => wind * lean(h), width(i) * share ** 0.8));
  });
  const full = paths(() => 1);
  paint(ctx, burn ? full : still, GREY, grey);
  const old = kept && paths(kept);
  if (old) paint(ctx, old, fills, 1);
  paint(ctx, full, fills, 1, burn, side);
  if (old) { ctx.save(); ctx.clip(old[1]); ctx.fillStyle = fills.both; ctx.fill(old[0]); ctx.restore(); } // sonst verdeckt die kleine die Überschneidung
}

/** Ruft frame(Sekunden) für jedes Bild auf, bis es true liefert oder das Element verschwindet. */
export function loop(el, frame) {
  let start = null;
  frame(0); // sofort, sonst bliebe die Fläche ein Bild lang leer
  const next = (now) => {
    start ??= now;
    if (el.isConnected && !frame((now - start) / 1000)) requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

/** Lässt die stehende Flamme el von einem Stand zum nächsten wachsen. */
export function grow(el, from, to) {
  const holder = document.createElement("span"), scene = stage(el.getBoundingClientRect()), a = sizes(from), b = sizes(to);
  holder.className = "stage";
  el.replaceWith(holder); holder.append(el, scene.canvas); el.style.visibility = "hidden";
  loop(holder, (t) => {
    const size = (i, h) => Math.max(0, mix(a[i], b[i], spring(t - 0.4 - 0.03 * h, 9, 0.45)));
    draw(scene, t, size, { wind: smooth(between(t, 0.3, 0.7)) * (1 - smooth(between(t, 1.6, 2.6))), grey: to < 1 ? 1 : 1 - smooth(between(t, 0.5, 0.9)) });
    if (t < 2.6) return false;
    el.style.visibility = ""; scene.canvas.remove();
    return true;
  });
}

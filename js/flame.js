// Die zwei Flammen der Woche: stehend als SVG, bewegt auf einer Zeichenfläche. Beides nutzt dieselben Formen.
import { html } from "./ui.js";

// Umrisse im Feld 100 × 120, je Zeile eine Kurve. base ist der Punkt am Boden, aus dem die Flamme wächst.
const SMALL = { base: 35, start: [24, 45], curves: [[47, 54, 60, 72, 60, 90], [60, 106, 49, 116, 35, 116], [20, 116, 10, 106, 10, 91], [10, 73, 29, 66, 24, 45]] };
const LARGE = { base: 57, start: [50, 4], curves: [[80, 20, 91, 50, 91, 77], [91, 100, 76, 116, 57, 116], [38, 116, 25, 102, 25, 83], [25, 56, 58, 42, 50, 4]] };
const FLOOR = 116, COLORS = { small: ["#ffa552", "#ffbf6e"], large: ["#ff6550", "#ff8157"], both: ["#ffeccb", "#ffd596"] }, GREY = { small: "#363d48", large: "#2b313a", both: "#48515e" };

/** Umriss einer Flamme. size: 0 bis 1, lean(h): Versatz zur Seite in der Höhe h (0 Boden, 1 Spitze), thin: < 1 schmaler. */
function outline({ base, start, curves }, size = 1, lean = () => 0, thin = 1) {
  const top = FLOOR - start[1], width = size ** 0.8 * thin;
  const point = (x, y) => {
    const h = (FLOOR - y) / top;
    return `${(base + (x - base) * width + lean(h)).toFixed(2)} ${(FLOOR - h * top * size).toFixed(2)}`;
  };
  return `M${point(...start)}${curves.map((c) => `C${point(c[0], c[1])} ${point(c[2], c[3])} ${point(c[4], c[5])}`).join("")}Z`;
}

/** Jede Flamme ist die halbe Woche: erst füllt sich die kleine, dann die große. Kleine Anteile bleiben gut sichtbar. */
const sizes = (level) => [level * 2, level * 2 - 1].map((share) => Math.min(1, Math.max(0, share)) ** 0.7);

let ids = 0;
/** Die Flammen im Stand level (0 bis 1). */
export function flames(level) {
  const id = `f${++ids}`, [s, l] = sizes(level);
  const layer = (small, large, colors, key) => html`<clipPath id="${id}${key}"><path d="${large}"/></clipPath><path d="${large}" fill="${colors.large}"/><path d="${small}" fill="${colors.small}"/><path d="${small}" fill="${colors.both}" clip-path="url(#${id}${key})"/>`;
  const fills = Object.fromEntries(Object.keys(COLORS).map((name) => [name, `url(#${id}${name})`]));
  return html`<svg class="fire" viewBox="0 0 100 120" aria-hidden="true"><defs>${Object.entries(COLORS).map(([name, [top, bottom]]) => html`<linearGradient id="${id}${name}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${name === "large" ? 4 : 45}" y2="${FLOOR}"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>`)}</defs>${level < 1 && layer(outline(SMALL), outline(LARGE), GREY, "g")}${level > 0 && layer(outline(SMALL, s), outline(LARGE, l), fills, "c")}</svg>`;
}

/* ---------- Bewegung ---------- */

const clamp = (v) => Math.min(1, Math.max(0, v));
/** Fortschritt 0 bis 1 zwischen zwei Zeitpunkten in Sekunden. */
const between = (t, from, to) => clamp((t - from) / (to - from));
const smooth = (x) => x * x * x * (x * (6 * x - 15) + 10);
/** Schießt weich hoch, geht ein wenig über das Ziel hinaus und kommt zur Ruhe. */
const spring = (t) => (t <= 0 ? 0 : 1 - Math.exp(-4.6 * t) * (Math.cos(4.2 * t) + 1.095 * Math.sin(4.2 * t)));

const MARGIN = 30, FIELD = { x: 100 + 2 * MARGIN, y: 120 + 2 * MARGIN };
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
  return { canvas, ctx, fills, still: [new Path2D(outline(SMALL)), new Path2D(outline(LARGE))] };
}

function paint(ctx, [small, large], colors, alpha) {
  if (alpha <= 0) return;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = colors.large; ctx.fill(large);
  ctx.fillStyle = colors.small; ctx.fill(small);
  ctx.save(); ctx.clip(large); ctx.fillStyle = colors.both; ctx.fill(small); ctx.restore();
}

/** Ein Bild: size je Flamme, wind 0 bis 1 für die Stärke der Bewegung, grey für die Sichtbarkeit der grauen Form. */
function draw({ ctx, fills, still }, t, size, wind, grey) {
  ctx.clearRect(-MARGIN, -MARGIN, FIELD.x, FIELD.y);
  paint(ctx, still, GREY, grey);
  ctx.globalAlpha = 1;
  // Wellen laufen vom Boden zur Spitze und werden nach oben stärker, wie bei echtem Feuer.
  const path = (shape, now, pace, reach) => {
    const lean = (h) => wind * reach * h ** 1.7 * (Math.sin(pace * t - 2.6 * h) + 0.45 * Math.sin(1.83 * pace * t - 4.4 * h + 1.3));
    const breath = 1 + wind * 0.022 * Math.sin(1.4 * pace * t + 0.7);
    return new Path2D(now > 0 ? outline(shape, now * breath, lean, 1 / breath) : "");
  };
  paint(ctx, [path(SMALL, size[0], 3.6, 5.2), path(LARGE, size[1], 2.9, 7)], fills, 1);
}

/** Ruft frame(Sekunden) für jedes Bild auf, bis es true liefert oder das Element verschwindet. */
function loop(el, frame) {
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
    const s = spring((t - 0.35) * 1.1), wind = smooth(between(t, 0.35, 0.9)) * (1 - smooth(between(t, 1.6, 2.8)));
    draw(scene, t, a.map((v, i) => v + (b[i] - v) * s), wind, to < 1 ? 1 : 1 - smooth(clamp(s)));
    if (t < 2.8) return false;
    el.style.visibility = ""; scene.canvas.remove();
    return true;
  });
}

/**
 * Wochenziel erreicht. Eins nach dem anderen: die kleine Flamme, die große, dann dreht sich die Zahl weiter.
 * Zum Schluss wandert die Flamme an ihren Platz in der Zusammenfassung (home). Ein Tipp springt dorthin.
 */
export function celebrate(party, home) {
  const hold = party.querySelector(".hold"), glow = party.querySelector(".glow"), title = party.querySelector("h2"), back = party.querySelector(".back");
  const from = hold.getBoundingClientRect(), to = home.getBoundingClientRect(), scene = stage(from), digits = [...party.querySelectorAll(".turning")];
  const LEAVE = 5.3, END = 6.6;
  let skipped = 0, last = 0;
  hold.append(scene.canvas); home.style.visibility = "hidden";
  party.addEventListener("click", () => { if (last < LEAVE) skipped += LEAVE - last; });
  loop(party, (real) => {
    const t = last = real + skipped;
    const size = [spring((t - 0.8) * 1.05), spring((t - 1.9) * 0.95)], heat = 0.35 * smooth(between(t, 0.8, 2)) + 0.65 * smooth(between(t, 1.9, 3.4));
    const leave = smooth(between(t, LEAVE, END - 0.2)), wind = smooth(between(t, 0.8, 1.5)) * (1 - smooth(between(t, LEAVE, END - 0.1)));
    const shown = smooth(between(t, 0, 0.6)), quiet = 1 - smooth(between(t, LEAVE - 0.1, LEAVE + 0.4));
    draw(scene, t, size, wind, 1 - smooth(between(t, 1.9, 2.7)));
    hold.style.opacity = shown;
    hold.style.transform = `translate(${(to.left - from.left) * leave}px, ${(to.top - from.top) * leave}px) scale(${1 + (to.width / from.width - 1) * leave})`;
    glow.style.opacity = heat * quiet * (1 + 0.05 * Math.sin(2.9 * t) + 0.03 * Math.sin(5.3 * t));
    glow.style.transform = `scale(${0.7 + 0.3 * heat})`;
    title.style.opacity = shown * quiet;
    back.style.opacity = 1 - smooth(between(t, LEAVE + 0.65, END));
    digits.forEach((digit, i) => turn(digit, smooth(between(t, 3.5 - 0.12 * (i - digits.length + 1), 5 - 0.12 * (digits.length - 1 - i)))));
    if (t < END) return false;
    home.style.visibility = ""; party.remove();
    return true;
  });
}

/** Dreht eine Stelle wie auf einer Walze: die alte Ziffer kippt nach oben weg, die neue kommt von unten. */
function turn(digit, x) {
  if (digit.dataset.new) digit.style.width = `${x * 0.63}em`;
  [...digit.children].forEach((side, i) => {
    const angle = (i - x) * Math.PI / 2;
    side.style.transform = `translateY(${(Math.sin(angle) * 0.82).toFixed(4)}em) scaleY(${Math.max(0.001, Math.cos(angle)).toFixed(4)})`;
    side.style.opacity = Math.cos(angle) ** 2.2;
  });
}

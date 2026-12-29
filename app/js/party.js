// Die Feier, wenn das Wochenziel erreicht ist. Alles auf einer Zeichenfläche über dem ganzen Bildschirm, die Schrift liegt darüber.
import { BURNT, COLORS, FINE, FLOOR, GREY, LARGE, SMALL, between, clamp, flicker, loop, mix, outline, paint, sizes, smooth } from "./flame.js";

const EASE = { soft: smooth, out: (x) => 1 - (1 - x ** 1.35) ** 2.6, in: (x) => x ** 1.9, line: (x) => x };
/** Wert zur Zeit t aus Stützpunkten [Zeit, Wert, Verlauf dorthin]. "out" startet schlagartig, "in" beschleunigt. */
function track(t, keys) {
  const i = keys.findIndex(([at]) => at > t);
  if (i < 0) return keys.at(-1)[1];
  if (i === 0) return keys[0][1];
  const [from, a] = keys[i - 1], [to, b, ease = "soft"] = keys[i];
  return mix(a, b, EASE[ease](between(t, from, to)));
}
/** Wackeln wie Pudding: startet bei 1 und schwingt aus. */
const wobble = (t, pace, fade) => (t < 0 ? 0 : Math.exp(-fade * t) * Math.cos(pace * t));
/** Feste Zufallszahl 0 bis 1, damit jede Feier gleich gut aussieht. */
const chance = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const blend = (a, b, x) => { const c = rgb(a), d = rgb(b); return `rgb(${c.map((v, i) => Math.round(mix(v, d[i], x))).join()})`; };
/** Weißglut: so sehen die Flammen auf der leuchtenden Fläche aus. */
const HOT = { small: ["#ffb03f", "#ffd27a"], large: ["#ffe9bd", "#fff6e2"], both: ["#ffffff", "#fff8e8"] };

/* ---------- Bühne ---------- */

/** Fläche über dem ganzen Bildschirm. Gemessen wird in CSS-Pixeln, x und floor ist der Platz der Flamme, unit ihre Größe. */
function open(party) {
  const canvas = document.createElement("canvas"), w = party.clientWidth, h = party.clientHeight, sharp = Math.min(window.devicePixelRatio || 1, Math.sqrt(2.4e6 / (w * h)));
  canvas.width = Math.round(w * sharp); canvas.height = Math.round(h * sharp); canvas.className = "sky";
  const side = document.createElement("canvas").getContext("2d");
  side.canvas.width = canvas.width; side.canvas.height = canvas.height;
  const hold = party.querySelector(".hold").getBoundingClientRect(), unit = hold.width / 100;
  party.querySelector(".back").after(canvas);
  return { canvas, ctx: canvas.getContext("2d"), side, sharp, w, h, unit, x: hold.left + hold.width / 2, floor: hold.top + FLOOR * unit };
}

const clear = ({ ctx, sharp, w, h }) => { ctx.setTransform(sharp, 0, 0, sharp, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h); };

/**
 * Beide Flammen. pose(i): { x, y (Boden, Pixel), scale, turn, tall(h), sway } je Flamme. heat: 0 normal, 1 weißglühend,
 * wind: Stärke des Züngelns. charge: vor dem Start { level, filled }, dann ist der fehlende Teil noch grau.
 */
function flamesAt(stage, t, pose, { heat = 0, wind = 1, charge, grey = 0 }) {
  const { ctx, side, unit } = stage, shapes = [SMALL, LARGE];
  const fills = Object.fromEntries(Object.keys(COLORS).map((name) => {
    const fill = ctx.createLinearGradient(0, name === "large" ? 4 : 45, 0, FLOOR);
    COLORS[name].forEach((color, i) => fill.addColorStop(i, blend(color, HOT[name][i], heat)));
    return [name, fill];
  }));
  const poses = [pose(0), pose(1)];
  const path = (i, share = 1) => {
    const { tall = () => 1, sway = 0 } = poses[i], { lean, reach } = flicker(t, i);
    return share <= 0 ? new Path2D() : new Path2D(outline(FINE[i], (h) => share * tall(h) * (1 + wind * reach(h)), (h) => wind * lean(h) + sway * h ** 1.6, share ** 0.8 / Math.sqrt(tall(0))));
  };
  const place = (i) => {
    const { x, y, scale = 1, turn = 0 } = poses[i], k = unit * scale;
    ctx.translate(x, y); if (turn) { ctx.translate(0, -52 * k); ctx.rotate(turn); ctx.translate(0, 52 * k); }
    ctx.scale(k, k); ctx.translate(-50, -FLOOR);
  };
  const paths = [path(0), path(1)];
  ctx.save();
  if (charge) { // beide stehen noch zusammen
    const before = sizes(charge.level), old = [path(0, before[0]), path(1, before[1])];
    place(0);
    paint(ctx, paths, GREY, grey);
    paint(ctx, old, fills, 1);
    paint(ctx, paths, fills, 1, before.map((size) => (size >= 1 ? BURNT : charge.filled && mix(45 * size, BURNT, charge.filled))), side);
    ctx.clip(old[1]); ctx.fillStyle = fills.both; ctx.fill(old[0]); // sonst verdeckt die kleine die Überschneidung
  } else {
    const at = (i, action) => { ctx.save(); place(i); action(); ctx.restore(); };
    for (const i of [1, 0]) at(i, () => { ctx.fillStyle = i ? fills.large : fills.small; ctx.fill(paths[i]); });
    const base = ctx.getTransform(); // die Überschneidung leuchtet, auch wenn beide unterwegs sind
    place(1); ctx.clip(paths[1]); ctx.setTransform(base); place(0); ctx.fillStyle = fills.both; ctx.fill(paths[0]);
  }
  ctx.restore();
}

/** Glut: count Funken, die von x, y aus wegfliegen (mit wide: verteilt über den Bildschirm), abbremsen, kurz schweben und verglühen. colors: von innen nach außen. */
function embers({ ctx, h }, t, { x, y, count, force, spread = Math.PI, up = 0, wide = 0, life = 1.3, seed = 0, colors = ["#fff1d0", "#ffc46b", "#ff8a57"] }) {
  if (t <= 0 || t > life * 1.3) return;
  ctx.lineCap = "round";
  for (let i = 0; i < count; i++) {
    const a = -Math.PI / 2 + (((i + 0.5) / count) * 2 - 1) * spread + (chance(i, seed) - 0.5) * 0.35, v = force * (0.45 + 0.75 * chance(i, seed + 1)), long = life * (0.65 + 0.6 * chance(i, seed + 2)), at = t / long;
    if (at >= 1) continue;
    const spot = (s) => {
      const way = (v * (1 - Math.exp(-4.2 * s))) / 4.2;
      return [x + (chance(i, seed + 5) - 0.5) * wide + Math.cos(a) * way + 7 * Math.sin(3 * s + i) * s, (wide ? h * (0.35 + 0.65 * chance(i, seed + 6)) : y) + Math.sin(a) * way - up * s + 120 * s * s * (0.25 + 0.5 * chance(i, seed + 3)) * (up ? 0 : 1)];
    };
    const [ax, ay] = spot(t), [bx, by] = spot(Math.max(0, t - 0.045)), size = (3 + 6.5 * chance(i, seed + 4) ** 2) * (1 - at ** 2.2);
    ctx.globalAlpha = (1 - at ** 4) * (wide ? smooth(clamp(at * 5)) : 1); ctx.strokeStyle = colors[i % colors.length]; ctx.lineWidth = size;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(ax, ay + 0.01); ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Warmes Leuchten hinter der Flamme. */
function glow({ ctx, w, h }, x, y, radius, strength) {
  if (strength <= 0) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  [[0, 0.3], [0.25, 0.19], [0.5, 0.085], [0.75, 0.025], [1, 0]].forEach(([at, a]) => light.addColorStop(at, `rgba(255,112,62,${a * strength})`));
  ctx.fillStyle = light; ctx.fillRect(0, 0, w, h);
}

/* ---------- Ablauf ---------- */

// Füllen und ducken, ab GO in der Luft, HIT: Landung auf der Zahl, OFF: Absprung zurück, LAND: wieder links neben "Week".
const FILL = [0.5, 1.2], GO = 1.42, HIT = 2.04, OFF = 2.17, LAND = 2.66, DAYS = 4.4;
export const LEAVE = 5.9;
/** Streckung der Flamme in der Höhe: tief ducken, strecken, zweimal landen, auflodern. */
const TALL = [[0.7, 1], [1.2, 0.72], [1.36, 0.56], [GO, 0.55], [GO + 0.13, 1.32, "out"], [GO + 0.32, 1], [HIT - 0.03, 1.18, "in"], [HIT + 0.06, 0.48, "out"], [OFF, 0.5], [OFF + 0.12, 1.26, "out"], [OFF + 0.3, 1], [LAND - 0.02, 1.08], [LAND + 0.07, 0.62, "out"], [LAND + 0.3, 1.38, "out"], [LAND + 0.48, 1.1]];
const COLOR_IN = 0.42, COLOR_OUT = [3.7, 4.22];

/**
 * Spielt die Feier. home: Flamme in der Zusammenfassung, dorthin wandert sie am Ende. level: Füllstand vor diesem Training,
 * dort geht es los. Ein Tipp springt zum Ende.
 */
export function celebrate(party, home, level) {
  const stage = open(party), { ctx, w, h, unit, floor } = stage, title = party.querySelector("h2"), back = party.querySelector(".back"), counter = party.querySelector(".counter"), digits = [...party.querySelectorAll(".turning")], week = party.querySelector(".week"), trained = [...party.querySelectorAll(".week .done")];
  const goal = home.getBoundingClientRect(), text = title.getBoundingClientRect(), number = counter.getBoundingClientRect(), end = LEAVE + 1.1;
  const wide = text.width + 0.63 * parseFloat(getComputedStyle(title).fontSize) * party.querySelectorAll("[data-new]").length; // von 9 auf 10 kommt eine Stelle dazu
  // Auf dem Höhepunkt füllen Flamme und Schrift zusammen die Breite. 75 ist die Breite der Flamme in ihrem Feld, 53.5 deren Mitte.
  const large = w < 370 ? 1.1 : 1.2, grown = Math.max(1.05, Math.min(1.95, (w - 36 - wide * large) / (75 * unit), (floor - 26) / (152 * unit))), left = (w - 75 * unit * grown - 12 - wide * large) / 2;
  const at = { rest: stage.x, after: stage.x - (wide - text.width) / 2, number: number.left + number.width / 2, peak: left + 34 * unit * grown, text: w - left - (wide * large) / 2 - text.left - text.width / 2 };
  const top = number.top + number.height * 0.24, target = { x: goal.left + goal.width / 2, y: goal.top + (FLOOR * goal.width) / 100, scale: goal.width / 100 / unit };
  const reach = Math.hypot(Math.max(at.number, w - at.number), Math.max(top, h - top)) + 60;
  let skipped = 0, last = 0;
  home.style.visibility = "hidden";
  party.addEventListener("click", () => { if (last < LEAVE) skipped += LEAVE - last; });
  loop(party, (real) => {
    const t = last = real + skipped, shown = smooth(between(t, 0, 0.4)), way = smooth(between(t, LEAVE, end - 0.15)), quiet = 1 - smooth(between(t, LEAVE - 0.05, LEAVE + 0.35)), since = t - HIT;
    const size = track(t, [[HIT, 0], [LAND + 0.26, 1], [COLOR_OUT[0] - 0.1, 1], [COLOR_OUT[1] + 0.15, 0]]); // 1: Höhepunkt, alles groß
    clear(stage);

    // Wo die Flamme ist: ein hoher Sprung auf die Zahl, ein kurzer Satz zurück an ihren Platz.
    const up = between(t, GO, HIT), home2 = between(t, OFF, LAND), high = Math.min(210, floor - 150 * unit);
    const x = t < HIT ? mix(at.rest, at.number, up) : mix(at.number, mix(at.after, at.peak, size), smooth(home2) * 0.4 + home2 * 0.6);
    const press = 9 * wobble(since, 17, 6) * between(since, 0, 0.05); // die Zahl gibt unter ihr nach
    const y = (t < HIT ? mix(floor, top, up) - high * 4 * up * (1 - up) : mix(top + press, floor, home2) - 62 * 4 * home2 * (1 - home2));
    const scale = track(t, [[GO, 1], [HIT, 1.12]]) / 1.12 ** smooth(home2) * mix(1, grown, size);
    const shiver = t < GO ? 1.4 * between(t, 0.8, GO) ** 2 * Math.sin(75 * t) : 0; // zittert vor Spannung
    const jelly = 1 + 0.18 * wobble(t - LAND - 0.46, 11.5, 2.7) * smooth(between(t, LAND + 0.4, LAND + 0.5)) - 0.1 * smooth(between(t, LAND + 0.5, LAND + 1.1));

    // Vom Treffer aus läuft Farbe über den ganzen Bildschirm, später zieht sie sich in die Flamme zurück.
    const gone = smooth(between(t, HIT + 0.6, COLOR_OUT[0])), cx = mix(at.number, x, gone), cy = mix(top, floor - 46 * unit, gone);
    glow(stage, x, floor - 55 * unit, 380, (1 - way) * (0.35 * between(t, 0.6, GO) + 0.9 * smooth(between(t, COLOR_OUT[1] - 0.25, COLOR_OUT[1] + 0.1))));
    [["#d8403a", 0], ["#ff7446", 0.05], [null, 0.1]].forEach(([color, late]) => {
      const r = 1.3 * reach * track(t - late, [[HIT, 0], [HIT + COLOR_IN, 1, "out"], [COLOR_OUT[0], 1], [COLOR_OUT[1], 0, "in"]]);
      if (r <= 0) return;
      const sun = color ?? ctx.createRadialGradient(cx, cy, 0, cx, cy, reach);
      if (!color) [[0, "#ff9a55"], [0.35, "#fb6b45"], [1, "#d43f38"]].forEach(([spot, c]) => sun.addColorStop(spot, c));
      ctx.fillStyle = sun; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 2 * Math.PI); ctx.fill();
    });
    if (t < COLOR_OUT[0]) embers(stage, since - 0.3, { x: w / 2, y: 0, count: 16, force: 60, spread: 1.2, up: 230, wide: w, life: 1.3, seed: 9, colors: ["#fff1d0", "#ffd694"] });
    embers(stage, since, { x: at.number, y: top - 8, count: 26, force: 1500, spread: 1.32, life: 1.05, seed: 1, colors: ["#ffffff", "#ffe2a6", "#ffc46b"] });
    embers(stage, t - GO - 0.02, { x: at.rest, y: floor - 5, count: 9, force: 280, spread: 1.5, life: 0.5, seed: 5 });

    const pose = (i) => ({
      x: mix(x + shiver, target.x, way), y: mix(y, target.y, way), scale: mix(scale, target.scale, way),
      turn: 2 * Math.PI * smooth(between(t, GO + 0.04, HIT - 0.06)) - 0.28 * Math.sin(Math.PI * home2),
      tall: (n) => track(t - 0.04 * n - 0.03 * (1 - i), TALL) * jelly,
      sway: (12 * wobble(t - LAND - 0.35, 8.5, 2.2) * smooth(between(t, LAND + 0.25, LAND + 0.45)) + 9 * Math.sin(Math.PI * home2)) * (1 - way),
    });
    flamesAt(stage, t, pose, {
      heat: track(t, [[HIT, 0], [HIT + 0.12, 1], [COLOR_OUT[0] + 0.1, 1], [COLOR_OUT[1], 0]]),
      wind: track(t, [[0, 0.3], [GO, 0.3], [HIT, 0.6], [LAND + 0.4, 1.7], [COLOR_OUT[0], 1.5], [COLOR_OUT[1] + 0.3, 0.9]]) * (1 - way),
      charge: t < GO - 0.03 && { level, filled: track(t, [[FILL[0], 0], [FILL[1], 1, "in"]]) }, grey: 1 - smooth(between(t, 1.12, 1.3)),
    });

    const shake = 7 * wobble(since, 34, 9) + 4 * wobble(t - LAND, 34, 10);
    stage.canvas.style.opacity = shown;
    stage.canvas.style.transform = `translateY(${shake.toFixed(2)}px)`;
    // Die Schrift kippt unter dem Treffer kurz weg, die getroffene Zahl wird gestaucht und dreht sich davon nach unten.
    title.style.opacity = shown * quiet * mix(0.34, 1, smooth(between(t, HIT, HIT + 0.1)));
    title.style.transform = `translate(${(at.text * size).toFixed(2)}px, ${shake.toFixed(2)}px) rotate(${(3.2 * wobble(since, 15, 5.5) * between(since, 0, 0.05)).toFixed(3)}deg) scale(${mix(1, large, size).toFixed(4)})`;
    counter.style.transform = `translateY(${press.toFixed(2)}px) scaleY(${(1 - 0.34 * wobble(since, 17, 6) * between(since, 0, 0.05)).toFixed(4)})`;
    digits.forEach((digit, i) => { const wait = 0.1 * (digits.length - 1 - i); turn(digit, roll(between(t, HIT + wait, HIT + 2 + wait))); });
    // Zum Abschluss leuchten die Trainingstage nacheinander auf.
    week.style.opacity = smooth(between(t, DAYS - 0.35, DAYS)) * quiet;
    week.style.transform = `translateY(${(16 * (1 - smooth(between(t, DAYS - 0.35, DAYS + 0.05)))).toFixed(2)}px)`;
    trained.forEach((day, i) => {
      const lit = t - DAYS - 0.12 - i * Math.min(0.15, 0.62 / trained.length);
      day.classList.toggle("lit", lit > 0);
      day.style.transform = `scale(${(lit > 0 ? 1 + 0.24 * Math.exp(-6.5 * lit) * Math.sin(17 * lit + 0.5) : 1).toFixed(4)})`;
    });
    back.style.opacity = 1 - smooth(between(t, LEAVE + 0.55, end));
    if (t < end) return false;
    home.style.visibility = ""; party.remove();
    return true;
  });
}

/** Der Stoß setzt die Walze sofort in Gang, dann wird sie lange langsamer, geht einen Hauch zu weit und rastet ein. */
const roll = (x) => (x >= 1 ? 1 : 1 - (1 - clamp(x / 0.82)) ** 2 + 0.05 * Math.sin(Math.PI * between(x, 0.6, 1)) ** 2);

/** Dreht eine Stelle wie auf einer Walze nach unten: die alte Ziffer kippt unten weg, die neue kommt von oben. */
function turn(digit, x) {
  if (digit.dataset.new) digit.style.width = `${clamp(x) * 0.63}em`;
  [...digit.children].forEach((side, i) => {
    const angle = (x - i) * Math.PI / 2, facing = Math.max(0, Math.cos(angle));
    side.style.transform = `translateY(${(Math.sin(angle) * 0.82).toFixed(4)}em) scaleY(${Math.max(0.001, facing).toFixed(4)})`;
    side.style.opacity = facing ** 2.2;
  });
}

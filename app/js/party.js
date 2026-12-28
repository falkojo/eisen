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
/** Ploppt auf: von 0 über 1 hinaus auf 1. */
const pop = (t, pace = 15, fade = 7) => (t <= 0 ? 0 : 1 - wobble(t, pace, fade));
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

/* ---------- Die zwei Ideen ---------- */

const tallAt = (t, keys, i, lag = 0.04) => (h) => track(t - lag * h - 0.03 * (1 - i), keys);

/** Sprung: ducken, Salto, Landung. Von dort schießt die Farbe über den ganzen Bildschirm. */
const leap = {
  fill: [0.5, 1.2], hit: 2.02, big: [2.02, 3.55], days: 4.12, leave: 5.6,
  draw(stage, t, { level, dim, away }) {
    const { ctx, w, h, x, floor, unit } = stage, { hit } = this, go = 1.42, high = Math.max(1.15, Math.min(1.75, (floor - 26) / (152 * unit)));
    const air = between(t, go, hit), hop = Math.min(190, floor - 150 * unit) * 4 * air * (1 - air), since = t - hit;
    const scale = track(t, [[go, 1], [hit, 1.3], [hit + 0.3, high, "out"], [3.4, high * 0.97], [3.95, 1.04], [4.2, 1]]);
    const heat = track(t, [[hit, 0], [hit + 0.12, 1], [3.45, 1], [3.85, 0]]);
    const keys = [[0.7, 1], [1.2, 0.72], [1.36, 0.56], [go, 0.55], [go + 0.13, 1.32, "out"], [go + 0.32, 1], [hit - 0.03, 1.2, "in"], [hit + 0.07, 0.5, "out"], [hit + 0.15, 0.52], [hit + 0.34, 1.34, "out"], [hit + 0.5, 1.1]];
    const jelly = 1 + 0.2 * wobble(since - 0.5, 11.5, 2.7) * smooth(between(since, 0.42, 0.52)) - 0.1 * smooth(between(since, 0.5, 1.1));
    const shiver = t < go ? 1.5 * between(t, 0.8, go) ** 2 * Math.sin(75 * t) : 0; // zittert vor Spannung
    // Die Farbwelle läuft von der Landung aus über alles und zieht sich später in die Flamme zurück.
    const reach = Math.hypot(Math.max(x, w - x), Math.max(floor, h - floor)) + 40, wave = (late) => reach * track(t - late, [[hit, 0], [hit + 0.42, 1, "out"], [3.3, 1], [3.85, 0, "in"]]), cy = floor - 46 * unit * track(t, [[3.3, 0], [3.8, 1]]);
    glow(stage, x, floor - 60 * unit, 380, dim * (0.35 * between(t, 0.6, go) + 0.9 * smooth(between(t, 3.6, 3.95))));
    for (const [r, color] of [[wave(0), "#d8403a"], [wave(0.05), "#ff7446"], [wave(0.1), null]]) {
      if (r <= 0) continue;
      if (color) ctx.fillStyle = color;
      else { const sun = ctx.createRadialGradient(x, floor - 60 * unit, 0, x, floor - 60 * unit, reach); sun.addColorStop(0, "#ff9a55"); sun.addColorStop(0.35, "#fb6b45"); sun.addColorStop(1, "#d43f38"); ctx.fillStyle = sun; }
      ctx.beginPath(); ctx.arc(x, cy, r, 0, 2 * Math.PI); ctx.fill();
    }
    if (since > 0.1 && t < 3.6) embers(stage, since - 0.1, { x, y: floor - 70 * unit, count: 16, force: 60, spread: 1.2, up: 230, wide: w, life: 1.35, seed: 9, colors: ["#fff1d0", "#ffd694"] });
    embers(stage, since, { x, y: floor - 24 * unit, count: 26, force: 1500, spread: 1.85, life: 1.05, seed: 1, colors: ["#ffffff", "#ffe2a6", "#ffc46b"] });
    embers(stage, t - go - 0.02, { x, y: floor - 6, count: 9, force: 300, spread: 1.5, life: 0.5, seed: 5 });
    const pose = (i) => ({ x: x + shiver, y: floor - hop, scale: scale, turn: 2 * Math.PI * smooth(between(t, go + 0.04, hit - 0.06)), tall: (n) => tallAt(t, keys, i)(n) * jelly, sway: 13 * wobble(since - 0.4, 8.5, 2.2) * smooth(between(since, 0.3, 0.5)) });
    flamesAt(stage, t, away(pose), { heat, wind: track(t, [[0, 0.3], [go, 0.3], [hit, 0.6], [hit + 0.5, 1.7], [3.6, 1.5], [4.2, 0.9]]) * dim, charge: t < go - 0.03 && { level, filled: track(t, [[this.fill[0], 0], [this.fill[1], 1, "in"]]) }, grey: 1 - smooth(between(t, 1.12, 1.3)) });
    return { shake: 9 * wobble(since, 34, 9), push: hit };
  },
};

/** Tanz: die zwei Flammen lösen sich, umkreisen sich immer schneller und werden eins. Dann steigt Feuer über den ganzen Bildschirm. */
const dance = {
  fill: [0.5, 1.15], hit: 2.98, big: [2.98, 4.35], days: 4.95, leave: 6.4,
  draw(stage, t, { level, dim, away }) {
    const { ctx, w, h, x, floor, unit } = stage, { hit } = this, go = 1.32, since = t - hit, high = Math.max(1.15, Math.min(1.7, (floor - 26) / (150 * unit)));
    const turnAt = (s) => 2 * Math.PI * 2.75 * between(s, go + 0.1, hit - 0.04) ** 1.75, wide = (s) => track(s, [[go, 0], [go + 0.42, 1, "out"], [hit - 0.5, 0.86], [hit - 0.03, 0, "in"]]), rise = (s) => track(s, [[go, 0], [go + 0.5, 34], [hit - 0.16, 86], [hit, 74]]);
    // Ort jeder Flamme auf ihrer Bahn. Ganz am Anfang und am Ende liegen beide genau übereinander.
    const orbit = (i, s) => {
      const a = turnAt(s) + (i ? 0 : Math.PI), r = wide(s);
      return { dx: Math.cos(a) * r * Math.min(118, w * 0.29) - (i ? 7 : -15) * unit * r, dy: Math.sin(a) * r * 30 - rise(s) * smooth(between(s, go, go + 0.3)), near: Math.sin(a) * r, speed: r * between(s, go, hit) };
    };
    const wall = (late) => track(t - late, [[hit, 0], [hit + 0.5, 1, "out"], [4.05, 1], [4.75, 0, "in"]]);
    glow(stage, x, floor - 60 * unit - rise(t), 400, dim * track(t, [[0.6, 0], [go, 0.35], [hit, 1.1], [4.4, 1]]));
    // Schweife: jede Flamme zieht ihre Farbe hinter sich her.
    if (t > go + 0.1 && t < hit + 0.12) for (const i of [1, 0]) {
      const tail = new Path2D(), cx = ((i ? 57 : 35) - 50) * unit, mid = (i ? 38 : 27) * unit;
      for (let k = 0; k < 96; k++) { // ein Stück Bahn, das spitz ausläuft
        const at = orbit(i, t - 0.0032 * k), r = (i ? 25 : 18) * unit * (1 - k / 96) ** 1.1;
        tail.moveTo(x + at.dx + cx + r, floor + at.dy - mid); tail.arc(x + at.dx + cx, floor + at.dy - mid, r, 0, 2 * Math.PI);
      }
      ctx.globalAlpha = 0.42 * clamp(2 * orbit(i, t).speed) * (1 - between(t, hit - 0.1, hit + 0.1)); ctx.fillStyle = COLORS[i ? "large" : "small"][0]; ctx.fill(tail);
    }
    ctx.globalAlpha = 1;
    // Drei Schichten Feuer von unten, die Zungen haben die Form der Flamme.
    [["#d8403a", 0, 1.12, 2.3], ["#f9683f", 0.08, 1.05, 2.9], ["#ff9552", 0.16, 0.24, 2.2]].forEach(([color, late, top, size], n) => {
      const up = wall(late); if (up <= 0) return;
      const step = 52 * size, count = Math.ceil(w / step) + 1, y0 = h + 118 * size - up * (h * top + 118 * size);
      ctx.fillStyle = color; ctx.fillRect(0, y0, w, h - y0 + 5);
      for (let k = 0; k < count; k++) {
        const s = size * (0.8 + 0.3 * chance(k, n)), { lean, reach } = flicker(t * 0.8 + 3 * k + n, 1);
        ctx.save(); ctx.translate(w / 2 + (k - (count - 1) / 2 + (n % 2 ? 0.3 : -0.1)) * step, y0 + 38 * s); ctx.scale((k + n) % 2 ? s : -s, s); ctx.translate(-57, -FLOOR);
        ctx.fill(new Path2D(outline(LARGE, (q) => 1 + 2 * reach(q), (q) => 2.4 * lean(q), 1))); ctx.restore();
      }
    });
    if (since > 0 && t < 4.5) embers(stage, since - 0.15, { x, y: floor - 20, count: 20, force: 120, spread: 1.5, up: 240, wide: w, life: 1.45, seed: 3, colors: ["#fff1d0", "#ffd694", "#ffffff"] });
    embers(stage, since, { x, y: floor - 70 * unit, count: 26, force: 1450, spread: 2, life: 1, seed: 2, colors: ["#ffffff", "#ffe2a6", "#ffc46b"] });
    const joined = track(t, [[hit - 0.04, 1], [hit + 0.12, 0.62, "out"], [hit + 0.34, 1.36, "out"], [hit + 0.54, 1.06]]) * (1 + 0.16 * wobble(since - 0.54, 11, 2.8) * smooth(between(since, 0.46, 0.56)));
    const before = [[0.7, 1], [1.12, 0.8], [go - 0.04, 0.74], [go + 0.14, 1.2, "out"], [go + 0.4, 1]], scale = track(t, [[hit - 0.05, 1], [hit + 0.32, high, "out"], [4.1, high * 0.97], [4.7, 1.04], [4.95, 1]]);
    const pose = (i) => {
      const at = orbit(i, t), old = orbit(i, t - 0.03), drift = (at.dx - old.dx) / 14;
      return { x: x + at.dx, y: floor + (since < 0 ? at.dy : -74 * (1 - between(since, 0, 0.14)) ** 0.6), scale: scale * (1 + 0.17 * at.near), turn: clamp(Math.abs(drift)) * Math.sign(drift) * 0.42 * wide(t), tall: (n) => tallAt(t, before, i)(n) * joined, sway: -16 * Math.tanh(drift * 0.8) * wide(t) + 10 * wobble(since - 0.45, 8, 2.3) * smooth(between(since, 0.35, 0.5)) };
    };
    const heat = track(t, [[hit - 0.5, 0], [hit, 1, "in"], [4.15, 1], [4.6, 0]]);
    flamesAt(stage, t, away(pose), { heat, wind: track(t, [[0, 0.3], [go, 0.4], [go + 0.4, 1.3], [hit + 0.5, 1.7], [4.4, 1.3], [5, 0.9]]) * dim, charge: t < go - 0.03 && { level, filled: track(t, [[this.fill[0], 0], [this.fill[1], 1, "in"]]) }, grey: 1 - smooth(between(t, 1.06, 1.24)) });
    return { shake: 5 * wobble(since, 30, 9), push: hit };
  },
};
export const IDEAS = { leap, dance };

/**
 * Spielt die Feier. home: Flamme in der Zusammenfassung, dorthin wandert sie am Ende. level: Füllstand vor diesem Training,
 * dort geht es los. Ein Tipp springt zum Ende.
 */
export function celebrate(party, home, level, idea = leap) {
  const stage = open(party), title = party.querySelector("h2"), back = party.querySelector(".back"), digits = [...party.querySelectorAll(".turning")], week = party.querySelector(".week"), days = [...party.querySelectorAll(".week li")], trained = days.filter((d) => d.classList.contains("done"));
  const goal = home.getBoundingClientRect(), { hit, big, leave } = idea, first = idea.days, end = leave + 1.1;
  let skipped = 0, last = 0;
  home.style.visibility = "hidden";
  party.addEventListener("click", () => { if (last < leave) skipped += leave - last; });
  loop(party, (real) => {
    const t = last = real + skipped, shown = smooth(between(t, 0, 0.4)), quiet = 1 - smooth(between(t, leave - 0.05, leave + 0.35)), way = smooth(between(t, leave, end - 0.15));
    clear(stage);
    if (t < 0.4) stage.ctx.globalAlpha = 1;
    const target = { x: goal.left + goal.width / 2, y: goal.top + (FLOOR * goal.width) / 100, scale: goal.width / 100 / stage.unit };
    const away = (pose) => (i) => { const p = pose(i); return { ...p, x: mix(p.x, target.x, way), y: mix(p.y, target.y, way), scale: mix(p.scale ?? 1, target.scale, way), sway: (p.sway ?? 0) * (1 - way) }; };
    const { shake } = idea.draw(stage, t, { level, dim: 1 - way, away });
    stage.canvas.style.opacity = shown;
    stage.canvas.style.transform = `translateY(${shake.toFixed(2)}px)`;
    // Die Zahl: gedämpft, bis die Flamme aufschlägt, dann groß und hell.
    const grown = pop(t - hit - 0.03, 13, 5.5) * (1 - smooth(between(t, big[1], big[1] + 0.5)));
    title.style.opacity = shown * quiet * mix(0.34, 1, smooth(between(t, hit, hit + 0.12)));
    title.style.transform = `translateY(${(shake * 1.4 + 20 * grown).toFixed(2)}px) scale(${(1 + 0.5 * grown).toFixed(4)})`;
    digits.forEach((digit, i) => { const wait = 0.12 * (digits.length - 1 - i); turn(digit, roll(between(t, hit + 0.12 + wait, hit + 1.45 + wait), 0.06)); });
    // Zum Abschluss leuchten die Trainingstage nacheinander auf.
    week.style.opacity = smooth(between(t, first - 0.35, first)) * quiet;
    week.style.transform = `translateY(${(16 * (1 - smooth(between(t, first - 0.35, first + 0.05)))).toFixed(2)}px)`;
    trained.forEach((day, i) => {
      const since = t - first - 0.12 - i * Math.min(0.15, 0.62 / trained.length);
      day.classList.toggle("lit", since > 0);
      day.style.transform = `scale(${(since > 0 ? 1 + 0.24 * Math.exp(-6.5 * since) * Math.sin(17 * since + 0.5) : 1).toFixed(4)})`;
    });
    back.style.opacity = 1 - smooth(between(t, leave + 0.55, end));
    if (t < end) return false;
    home.style.visibility = ""; party.remove();
    return true;
  });
}

/** Läuft zügig an, wird lange langsamer, geht einen Hauch zu weit und rastet ein. */
const roll = (x, over) => {
  const main = clamp(x / 0.8), eased = main < 0.3 ? 2.2 * main * main : 1 - (1 - 2.2 * 0.09) * ((1 - main) / 0.7) ** (0.7 * 1.32 / (1 - 0.198));
  return x >= 1 ? 1 : eased + over * Math.sin(Math.PI * between(x, 0.62, 1)) ** 2;
};

/** Dreht eine Stelle wie auf einer Walze: die alte Ziffer kippt nach oben weg, die neue kommt von unten. */
function turn(digit, x) {
  if (digit.dataset.new) digit.style.width = `${clamp(x) * 0.63}em`;
  [...digit.children].forEach((side, i) => {
    const angle = (i - x) * Math.PI / 2, facing = Math.max(0, Math.cos(angle));
    side.style.transform = `translateY(${(Math.sin(angle) * 0.82).toFixed(4)}em) scaleY(${Math.max(0.001, facing).toFixed(4)})`;
    side.style.opacity = facing ** 2.2;
  });
}

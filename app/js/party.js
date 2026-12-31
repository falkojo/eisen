// Die Feier, wenn das Wochenziel erreicht ist. Alles auf einer Zeichenfläche über dem ganzen Bildschirm, die Schrift liegt darüber.
import { BURNT, COLORS, FINE, FLOOR, GREY, LARGE, SMALL, TONES, between, clamp, flicker, loop, mix, outline, paint, rgb, sizes, smooth, tint } from "./flame.js";

const EASE = { soft: smooth, out: (x) => 1 - (1 - x ** 1.35) ** 2.6, in: (x) => x ** 1.9, line: (x) => x };
/** Wert zur Zeit t aus Stützpunkten [Zeit, Wert, Verlauf dorthin]. "out" startet schlagartig, "in" beschleunigt. */
function track(t, keys) {
  const i = keys.findIndex(([at]) => at > t);
  if (i < 0) return keys.at(-1)[1];
  if (i === 0) return keys[0][1];
  const [from, a] = keys[i - 1], [to, b, ease = "soft"] = keys[i];
  return mix(a, b, EASE[ease](between(t, from, to)));
}
/** Bahn ohne Ruck: Stützpunkte [Zeit, Wert, Tempo dort (sonst 0)], dazwischen gehen Ort und Tempo stetig ineinander über. */
function glide(t, keys) {
  const i = keys.findIndex(([at]) => at > t);
  if (i < 0) return keys.at(-1)[1];
  if (i === 0) return keys[0][1];
  const [from, a, va = 0] = keys[i - 1], [to, b, vb = 0] = keys[i], d = to - from, x = (t - from) / d, y = x * x, z = y * x;
  return (2 * z - 3 * y + 1) * a + (z - 2 * y + x) * d * va + (3 * y - 2 * z) * b + (z - y) * d * vb;
}
/** Wackeln wie Pudding: startet bei 1 und schwingt aus. */
const wobble = (t, pace, fade) => (t < 0 ? 0 : Math.exp(-fade * t) * Math.cos(pace * t));
/** Feste Zufallszahl 0 bis 1, damit jede Feier gleich gut aussieht. */
const chance = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const blend = (a, b, x) => { const c = rgb(a), d = rgb(b); return `rgb(${c.map((v, i) => Math.round(mix(v, d[i], x))).join()})`; };
/** Weißglut: so sehen die Flammen auf der leuchtenden Fläche aus. */
const HOT = { small: ["#ffb03f", "#ffd27a"], large: ["#ffe9bd", "#fff6e2"], both: ["#ffffff", "#fff8e8"] };

/** Farben der Feier: Ringe und Fläche nach der Landung, Leuchten, Funken. */
const WARM = {
  flames: COLORS, hot: HOT, glow: "255,112,62", rings: ["#d8403a", "#ff7446"],
  flood: (ctx, x, y, reach) => { const sun = ctx.createRadialGradient(x, y, 0, x, y, reach); [[0, "#ff9a55"], [0.35, "#fb6b45"], [1, "#d43f38"]].forEach(([at, c]) => sun.addColorStop(at, c)); return sun; },
};
/** Beide haben ihr Ziel geschafft: alles in den zwei Farben, die Fläche geht von der einen in die andere über. */
export function pairTheme(colors, mine, theirs) {
  const [own, deep] = TONES[mine] ?? TONES.blue, [, other] = TONES[theirs] ?? TONES.pink, end = mine === theirs ? tint(other, "#0a0c10", 0.35) : other, small = colors.small[0];
  const pale = (c) => [tint(c, "#ffffff", 0.35), tint(c, "#ffffff", 0.6)];
  return {
    flames: colors, hot: { small: pale(small), large: pale(own), both: ["#ffffff", "#ffffff"] }, glow: rgb(tint(own, small, 0.5)).join(), rings: [end, deep], sparks: ["#ffffff", own, small],
    flood: (ctx, x, y, reach, w, h) => { const sun = ctx.createLinearGradient(0, h * 0.72, w, h * 0.28); sun.addColorStop(0.12, deep); sun.addColorStop(0.88, end); return sun; },
  };
}

/* ---------- Bühne ---------- */

/** Fläche über dem ganzen Bildschirm. Gemessen wird in CSS-Pixeln, x und floor ist der Platz der Flamme, unit ihre Größe. */
function open(party) {
  const canvas = document.createElement("canvas"), w = party.clientWidth, h = party.clientHeight, sharp = Math.min(window.devicePixelRatio || 1, Math.sqrt(2e6 / (w * h)));
  canvas.width = Math.round(w * sharp); canvas.height = Math.round(h * sharp); canvas.className = "sky";
  const side = document.createElement("canvas").getContext("2d");
  const hold = party.querySelector(".hold").getBoundingClientRect(), unit = hold.width / 100;
  const x = hold.left + hold.width / 2, floor = hold.top + FLOOR * unit;
  side.canvas.width = side.canvas.height = Math.ceil(170 * unit * sharp); // nur so groß wie die Flamme beim Füllen
  party.querySelector(".back").after(canvas);
  return { canvas, ctx: canvas.getContext("2d"), side, sideAt: [x - 85 * unit, floor - 140 * unit].map((v) => Math.round(v * sharp)), sharp, w, h, unit, x, floor };
}

const clear = ({ ctx, sharp, w, h }) => { ctx.setTransform(sharp, 0, 0, sharp, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, w, h); };

/**
 * Beide Flammen. pose(i): { x, y (Boden, Pixel), scale, turn, tall(h), sway } je Flamme. heat: 0 normal, 1 weißglühend,
 * wind: Stärke des Züngelns. charge: vor dem Start { level, filled }, dann ist der fehlende Teil noch grau.
 * settle: Stand zu zweit, in den sich die Flammen auf dem Weg zurück (way 0 bis 1) verwandeln.
 */
function flamesAt(stage, t, pose, { heat = 0, wind = 1, charge, grey = 0, theme = WARM, settle, way = 0 }) {
  const { ctx, side, sideAt, unit } = stage;
  const fills = Object.fromEntries(Object.keys(COLORS).map((name) => {
    const colors = theme.flames[name].map((color, i) => (settle ? tint(color, settle.colors[name][i], way) : color));
    const fill = ctx.createLinearGradient(0, name === "large" ? 4 : 45, 0, FLOOR);
    colors.forEach((color, i) => fill.addColorStop(i, blend(color, theme.hot[name][i], heat)));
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
  const part = settle ? sizes(settle).map((size) => mix(1, size, way)) : [1, 1], paths = [path(0, part[0]), path(1, part[1])];
  ctx.save();
  if (charge) { // beide stehen noch zusammen
    const before = sizes(charge.level), old = [path(0, before[0]), path(1, before[1])];
    place(0);
    paint(ctx, paths, GREY, grey);
    paint(ctx, old, fills, 1);
    paint(ctx, paths, fills, 1, before.map((size) => (size >= 1 ? BURNT : charge.filled && mix(45 * size, BURNT, charge.filled))), side, sideAt);
    ctx.clip(old[1]); ctx.fillStyle = fills.both; ctx.fill(old[0]); // sonst verdeckt die kleine die Überschneidung
  } else {
    const at = (i, action) => { ctx.save(); place(i); action(); ctx.restore(); };
    if (settle && way > 0) for (const i of [1, 0]) at(i, () => { ctx.globalAlpha = way; ctx.fillStyle = i ? GREY.large : GREY.small; ctx.fill(path(i)); });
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
function glow({ ctx }, x, y, radius, strength, color) {
  if (strength <= 0) return;
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  [[0, 0.3], [0.25, 0.19], [0.5, 0.085], [0.75, 0.025], [1, 0]].forEach(([at, a]) => light.addColorStop(at, `rgba(${color},${a * strength})`));
  ctx.fillStyle = light; ctx.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

/* ---------- Ablauf ---------- */

// Füllen, tief ducken und Spannung sammeln, GO: Absprung, SPLIT: oben teilt sie sich und die zwei Flammen tanzen,
// DIP: vereint holen sie Schwung, TOP: höchster Punkt, HIT: Landung links neben "Week".
const FILL = [0.35, 0.9], GO = 1.42, SPLIT = GO + 0.24, PEAK = GO + 0.44, DIP = 3.04, TOP = 3.36, HIT = 3.72, COLOR_IN = 0.42, COLOR_OUT = [5.36, 5.88], DAYS = 6.21;
export const LEAVE = 7.55;
/** Streckung der Flamme in der Höhe: ducken, hochschnellen, Schwung holen, landen, auflodern. Im Flug kommt das Tempo dazu. */
const TALL = [[0.5, 1], [0.8, 1.05], [1.18, 0.56], [GO - 0.07, 0.48], [GO + 0.05, 1.26], [PEAK - 0.08, 0.94], [PEAK + 0.2, 1], [DIP - 0.2, 1], [DIP + 0.01, 0.74], [DIP + 0.18, 1.08], [TOP, 1], [HIT, 1], [HIT + 0.08, 0.46, "out"], [HIT + 0.15, 0.48], [HIT + 0.38, 1.42, "out"], [HIT + 0.56, 1.1]];

/**
 * Spielt die Feier. home: Flamme in der Zusammenfassung, dorthin wandert sie am Ende. level: Füllstand vor diesem Training,
 * dort geht es los. Ein Tipp springt zum Ende. theme: Farben, settle: siehe flamesAt().
 */
export function celebrate(party, home, level, { theme = WARM, settle } = {}) {
  const stage = open(party), { ctx, w, h, unit, floor } = stage, title = party.querySelector("h2"), back = party.querySelector(".back"), counter = party.querySelector(".counter"), digits = [...party.querySelectorAll(".turning")], week = party.querySelector(".week"), trained = [...party.querySelectorAll(".week .done")];
  const goal = home.getBoundingClientRect(), text = title.getBoundingClientRect(), end = LEAVE + 1.1;
  const wide = text.width + 0.63 * parseFloat(getComputedStyle(title).fontSize) * party.querySelectorAll("[data-new]").length; // von 9 auf 10 kommt eine Stelle dazu
  // Auf dem Höhepunkt füllen Flamme und Schrift zusammen die Breite. 75 ist die Breite der Flamme in ihrem Feld.
  const large = w < 370 ? 1.1 : 1.2, grown = Math.max(1.05, Math.min(1.95, (w - 36 - wide * large) / (75 * unit), (floor - 26) / (152 * unit))), left = (w - 75 * unit * grown - 12 - wide * large) / 2;
  const at = { rest: stage.x, after: stage.x - (wide - text.width) / 2, land: stage.x - 9, peak: left + 34 * unit * grown, text: w - left - (wide * large) / 2 - text.left - text.width / 2 };
  const lift = Math.min(112, floor - 150 * unit), peak = Math.min(205, floor - 135 * unit), high = Math.min(265, floor - 128 * unit), big = 1.2; // Tanz und Sprung über der Schrift
  const fall = HIT - TOP
  const target = { x: goal.left + goal.width / 2, y: goal.top + (FLOOR * goal.width) / 100, scale: goal.width / 100 / unit };
  const reach = Math.hypot(w - at.land, Math.max(floor, h - floor)) + 60;

  // Eine durchgehende Bahn vom Abheben bis zur Landung: Höhe über dem Boden, Mitte, Abstand und Winkel der zwei Flammen.
  const height = (t) => glide(t, [[GO, 0, (2 * peak) / (PEAK - GO)], [PEAK, peak], [PEAK + 0.5, lift + 6], [DIP - 0.32, lift + 24], [DIP, lift - 12], [TOP, high], [HIT, 0, (-2 * high) / fall]]);
  const middle = (t) => glide(t, [[GO, at.rest, (w / 2 - at.rest) * 1.7], [GO + 0.9, w / 2], [DIP, w / 2], [HIT, at.land, (at.land - w / 2) / (HIT - DIP)]]);
  const orbit = (i, t) => {
    const u = between(t, SPLIT - 0.06, DIP), a = 2 * Math.PI * (0.35 * u + 2.4 * u ** 2) + (i ? 0 : Math.PI), r = glide(t, [[SPLIT, 0], [SPLIT + 0.52, 1], [DIP - 0.6, 0.96, -0.3], [DIP + 0.05, 0, -0.8]]);
    return { x: middle(t) + Math.cos(a) * r * Math.min(116, w * 0.29) - (i ? 7 : -15) * unit * r, y: floor - height(t) + Math.sin(a) * r * 28, near: Math.sin(a) * r, r };
  };
  let skipped = 0, last = 0, time = 0, before = 0;
  home.style.visibility = "hidden";
  party.addEventListener("click", () => { if (last < LEAVE) skipped += LEAVE - last; });
  loop(party, (real) => {
    time += Math.min(0.05, real - before); before = real; // ein verspätetes Bild bremst kurz, statt zu springen
    const t = last = time + skipped, shown = smooth(between(t, 0, 0.4)), way = smooth(between(t, LEAVE, end - 0.15)), quiet = 1 - smooth(between(t, LEAVE - 0.05, LEAVE + 0.35)), since = t - HIT;
    const size = track(t, [[HIT + 0.12, 0], [HIT + 0.42, 1, "out"], [COLOR_OUT[0] - 0.1, 1], [COLOR_OUT[1] + 0.15, 0]]); // 1: Höhepunkt, alles groß
    clear(stage);

    const air = floor - height(t), x = since < 0 ? middle(t) : mix(mix(at.land, at.after, smooth(between(t, COLOR_OUT[0], COLOR_OUT[1]))), at.peak, size);
    const scale = mix(track(t, [[GO, 1], [GO + 0.6, 1.08], [DIP - 0.2, 1.08], [TOP, big], [COLOR_OUT[0], big], [COLOR_OUT[1], 1]]), grown, size);
    const shiver = 1.7 * between(t, 0.85, GO - 0.08) ** 1.5 * (1 - smooth(between(t, GO - 0.1, GO))) * Math.sin(80 * t); // zittert vor Spannung
    const jelly = 1 + 0.18 * wobble(since - 0.54, 11.5, 2.7) * smooth(between(since, 0.46, 0.56)) - 0.1 * smooth(between(since, 0.56, 1.2));

    // Von der Landung aus läuft Farbe über den ganzen Bildschirm, später zieht sie sich in die Flamme zurück.
    const cy = floor - 46 * unit * smooth(between(t, HIT + 0.6, COLOR_OUT[0]));
    glow(stage, x, air - 55 * unit, 380, (1 - way) * track(t, [[0.4, 0], [0.9, 0.3], [GO - 0.05, 0.85], [GO + 0.1, 1.15], [PEAK + 0.4, 0.75], [DIP, 1.15], [HIT, 0.7], [COLOR_OUT[1], 0.7], [COLOR_OUT[1] + 0.2, 0.9]]), theme.glow);
    [[theme.rings[0], 0], [theme.rings[1], 0.05], [null, 0.1]].forEach(([color, late]) => {
      const spread = (l) => 1.3 * reach * track(t - l, [[HIT, 0], [HIT + COLOR_IN, 1, "out"], [COLOR_OUT[0], 1], [COLOR_OUT[1], 0, "in"]]), r = spread(late);
      if (r <= 0 || (color && spread(0.1) >= reach)) return; // die innerste deckt schon alles zu
      ctx.fillStyle = color ?? theme.flood(ctx, x, cy, reach, w, h); ctx.beginPath(); ctx.arc(x, cy, r, 0, 2 * Math.PI); ctx.fill();
    });
    // Schweife: beim Tanz zieht jede Flamme ihre Farbe hinter sich her.
    if (t > GO && t < DIP + 0.1) for (const i of [1, 0]) {
      const tail = new Path2D(), cx = ((i ? 57 : 35) - 50) * unit, mid = (i ? 38 : 27) * unit, steps = 34;
      let old;
      for (let k = 0; k <= steps; k++) { // ein Stück Bahn, das spitz ausläuft: Kreise, dazwischen Vierecke
        const spot = orbit(i, t - 0.0092 * k), q = { x: spot.x + cx, y: spot.y - mid, r: (i ? 25 : 18) * unit * (1 - k / steps) ** 1.1 };
        tail.moveTo(q.x + q.r, q.y); tail.arc(q.x, q.y, q.r, 0, 2 * Math.PI);
        const dx = old && q.x - old.x, dy = old && q.y - old.y, long = old && Math.hypot(dx, dy);
        if (long > 0.01) {
          const nx = dy / long, ny = -dx / long;
          tail.moveTo(old.x + nx * old.r, old.y + ny * old.r); tail.lineTo(q.x + nx * q.r, q.y + ny * q.r); tail.lineTo(q.x - nx * q.r, q.y - ny * q.r); tail.lineTo(old.x - nx * old.r, old.y - ny * old.r); tail.closePath();
        }
        old = q;
      }
      ctx.globalAlpha = 0.42 * smooth(between(t, GO, GO + 0.14)) * (1 - smooth(between(t, DIP - 0.25, DIP + 0.08))); ctx.fillStyle = theme.flames[i ? "large" : "small"][0]; ctx.fill(tail);
    }
    ctx.globalAlpha = 1;
    if (t < COLOR_OUT[0]) embers(stage, since - 0.3, { x: w / 2, y: 0, count: 16, force: 60, spread: 1.2, up: 230, wide: w, life: 1.3, seed: 9, colors: theme.sparks ?? ["#fff1d0", "#ffd694"] });
    embers(stage, t - GO, { x: at.rest, y: floor - 5, count: 14, force: 520, spread: 1.55, life: 0.62, seed: 7, colors: theme.sparks });
    embers(stage, t - SPLIT - 0.06, { x: middle(SPLIT + 0.06), y: floor - height(SPLIT + 0.06) - 34 * unit, count: 12, force: 480, spread: Math.PI, life: 0.6, seed: 13, colors: theme.sparks });
    embers(stage, t - DIP - 0.1, { x: w / 2, y: floor - lift - 16 * unit, count: 12, force: 560, spread: Math.PI, life: 0.6, seed: 5, colors: theme.sparks });
    embers(stage, since, { x: at.land, y: floor - 20 * unit, count: 26, force: 1500, spread: 1.4, life: 1.05, seed: 1, colors: theme.sparks ?? ["#ffffff", "#ffe2a6", "#ffc46b"] });

    const rise = (s) => (height(s + 0.012) - height(s - 0.012)) / 0.024; // Tempo nach oben, streckt die Flamme
    const stretch = (s) => 1 + 0.32 * Math.tanh((rise(Math.min(s, HIT - 0.02)) / 1100) ** 2 * 1.6) * (1 - between(s, HIT, HIT + 0.06));
    const late = track(t, [[GO - 0.25, 1], [GO - 0.08, 0.35], [GO + 0.15, 0.35], [GO + 0.4, 1]]); // die Spitze folgt etwas später, beim Absprung kaum
    const pose = (i) => {
      const now = orbit(i, t), drift = (now.x - orbit(i, t - 0.03).x) / 14, dancing = now.r;
      return {
        x: mix((since < 0 ? now.x : x) + shiver, target.x, way), y: mix(now.y, target.y, way),
        scale: mix(scale * (1 + 0.17 * now.near), target.scale, way),
        turn: 0.42 * Math.tanh(drift) * dancing + track(t, [[0.85, 0], [GO - 0.1, -0.07], [GO + 0.06, 0.2], [PEAK, 0]]) - 2 * Math.PI * smooth(between(t, DIP + 0.04, HIT - 0.05)),
        tall: (n) => { const s = t - (0.04 * n + 0.03 * (1 - i)) * late; return track(s, TALL) * stretch(s) * jelly; },
        sway: -16 * Math.tanh(drift * 0.8) * dancing + 12 * wobble(since - 0.42, 8.5, 2.2) * smooth(between(since, 0.32, 0.52)) * (1 - way),
      };
    };
    flamesAt(stage, t, pose, {
      heat: track(t, [[0.95, 0], [GO - 0.04, 0.4], [SPLIT + 0.02, 0.55], [PEAK + 0.25, 0], [DIP - 0.5, 0], [DIP + 0.05, 0.9], [TOP - 0.1, 0.85], [HIT - 0.06, 0.3], [HIT + 0.08, 1], [COLOR_OUT[0] + 0.1, 1], [COLOR_OUT[1], 0]]),
      wind: track(t, [[0, 0.3], [0.9, 0.4], [GO - 0.05, 0.9], [GO + 0.1, 0.4], [PEAK + 0.3, 1.3], [DIP, 0.6], [HIT, 0.6], [HIT + 0.5, 1.7], [COLOR_OUT[0], 1.5], [COLOR_OUT[1] + 0.3, 0.9]]) * (1 - way),
      charge: t < GO && { level, filled: track(t, [[FILL[0], 0], [FILL[1], 1, "in"]]) }, grey: 1 - smooth(between(t, 0.96, 1.14)), theme, settle, way,
    });

    const shake = 11 * wobble(since, 32, 8);
    stage.canvas.style.opacity = shown;
    stage.canvas.style.transform = `translateY(${shake.toFixed(2)}px)`;
    // Der Aufprall wirft die Schrift hoch, die Zahl am weitesten, und setzt sie in Gang.
    const bounce = (s) => 4 * (between(s, 0, 0.3) * (1 - between(s, 0, 0.3)) + 0.25 * between(s, 0.3, 0.48) * (1 - between(s, 0.3, 0.48)));
    title.style.opacity = shown * quiet * mix(0.34, 1, smooth(between(since, 0, 0.1)));
    title.style.transform = `translate(${(at.text * size).toFixed(2)}px, ${(shake * 0.5 - 13 * bounce(since - 0.02) + 4 * wobble(t - GO, 26, 9) * between(t, GO, GO + 0.03)).toFixed(2)}px) rotate(${(-3 * bounce(since - 0.02)).toFixed(3)}deg) scale(${mix(1, large, size).toFixed(4)})`;
    counter.style.transform = `translateY(${(-9 * bounce(since - 0.05)).toFixed(2)}px)`;
    digits.forEach((digit, i) => { const wait = 0.04 + 0.1 * (digits.length - 1 - i); turn(digit, roll(between(since, wait, 1.7 + wait))); });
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

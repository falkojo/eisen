// Drehrad für Minuten und Sekunden mit den üblichen Pausen darüber.
// Die Minuten sind eine scrollbare Spalte, das Einrasten übernimmt CSS. Die Sekunden dreht dieses Skript selbst: langsam folgt das Rad
// genau dem Finger, ein schneller Wisch trägt viel weiter, und nach 59 geht es bei 0 weiter.
import { clock, html } from "./ui.js";

const ROW = 48, MINUTES = 15, SECONDS = 60, QUICK = [60, 90, 120, 150, 180];
// Bis SLOW Reihen pro Sekunde 1:1, ab FAST mit GAIN-facher Übersetzung. Nach dem Loslassen läuft das Rad mit COAST Sekunden aus.
const SLOW = 4, FAST = 11, GAIN = 3, COAST = 0.32, MAX_ROLL = 45;
const pad = (n) => String(n).padStart(2, "0"), wrap = (n) => ((n % SECONDS) + SECONDS) % SECONDS;

/** id sagt beim Melden, welches Drehrad gedreht wurde. */
export const wheel = (id, seconds) => html`<div class="turner" data-wheel="${id}" data-value="${seconds}">
  <div class="quick">${QUICK.map((s) => html`<button data-sec="${s}" aria-pressed="${s === seconds}">${clock(s)}</button>`)}</div>
  <div class="wheel"><div class="reel" tabindex="0" role="spinbutton" aria-label="Minutes" aria-valuemin="0" aria-valuemax="${MINUTES}">${Array.from({ length: MINUTES + 1 }, (_, i) => html`<span>${i}</span>`)}</div>
    <div class="drum" tabindex="0" role="spinbutton" aria-label="Seconds" aria-valuemin="0" aria-valuemax="59">${Array.from({ length: 7 }, () => html`<span></span>`)}</div><b>min</b><b>sec</b></div></div>`;

const reelOf = (root) => root.querySelector(".reel"), drumOf = (root) => root.querySelector(".drum");
/** Stellung jedes Sekundenrads in Reihen, darf unter 0 und über 59 laufen. */
const positions = new WeakMap();
const at = (drum) => positions.get(drum) ?? 0;
let changed = () => {}, roll = 0;

function setDrum(drum, position) {
  positions.set(drum, position);
  const middle = Math.round(position);
  [...drum.children].forEach((row, i) => {
    const n = middle + i - 3;
    row.textContent = pad(wrap(n)); row.style.transform = `translateY(${(n - position) * ROW}px)`;
  });
  changed(drum.closest(".turner"));
}
/** Lässt das Rad bis zur Reihe `target` auslaufen. */
function rollTo(drum, target, coast = COAST) {
  const from = at(drum), start = performance.now(), id = ++roll;
  const frame = (now) => {
    if (id !== roll || !drum.isConnected) return;
    const rest = (from - target) * Math.exp(-Math.max(0, now - start) / 1000 / coast), done = Math.abs(rest) < 0.02;
    setDrum(drum, done ? wrap(target) : target + rest);
    if (done) roll = 0; else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/** Stellt ein Rad ohne Umweg auf einen Wert. */
export function turnTo(root, seconds) {
  roll = 0;
  reelOf(root).scrollTop = Math.floor(seconds / 60) * ROW;
  setDrum(drumOf(root), seconds % 60);
}
/** Stellt frisch eingefügte Räder auf ihren Wert. Muss nach jedem Einfügen laufen. */
export function placeWheels(root) { for (const w of root.querySelectorAll(".turner")) turnTo(w, +w.dataset.value); }

/** onTurn(id, seconds) bei jeder neuen Zahl, onStop() wenn das Rad steht und kein Finger mehr darauf liegt. */
export function initWheel(onTurn, onStop) {
  let timer, held = false, turned = false, grab = null;
  const settle = () => { clearTimeout(timer); if (turned && !held) timer = setTimeout(() => { if (roll) return settle(); turned = false; onStop(); }, 350); };
  changed = (root) => {
    const minutes = Math.max(0, Math.min(MINUTES, Math.round(reelOf(root).scrollTop / ROW))), seconds = wrap(Math.round(at(drumOf(root)))), value = minutes * 60 + seconds;
    reelOf(root).setAttribute("aria-valuenow", minutes); drumOf(root).setAttribute("aria-valuenow", seconds);
    if (value !== +root.dataset.value) {
      root.dataset.value = value; turned = true;
      for (const b of root.querySelectorAll(".quick button")) b.setAttribute("aria-pressed", +b.dataset.sec === value);
      onTurn(root.dataset.wheel, value);
    }
    settle();
  };
  document.addEventListener("scroll", (e) => { if (e.target.classList?.contains("reel")) changed(e.target.closest(".turner")); }, true);
  document.addEventListener("touchstart", (e) => { if (e.target.closest?.(".wheel")) { held = true; clearTimeout(timer); } }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) document.addEventListener(type, (e) => { if (held && !e.touches.length) { held = false; settle(); } }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    const drum = e.target.closest(".drum");
    if (!drum || grab || e.button) return;
    // Ein laufendes Rad hält beim Berühren an. Das ist dann kein Tippen auf eine Zahl.
    grab = { id: e.pointerId, drum, y: e.clientY, startY: e.clientY, time: e.timeStamp, speed: 0, moved: roll > 0 };
    roll = 0;
    try { drum.setPointerCapture(e.pointerId); } catch { /* Zeiger schon losgelassen */ }
  });
  document.addEventListener("pointermove", (e) => {
    if (e.pointerId !== grab?.id) return;
    if (!grab.moved && Math.abs(e.clientY - grab.startY) < 6) return;
    grab.moved = true;
    const seconds = Math.max(1, e.timeStamp - grab.time) / 1000, rows = (grab.y - e.clientY) / ROW, finger = Math.abs(rows) / seconds;
    const step = rows * (1 + (GAIN - 1) * Math.max(0, Math.min(1, (finger - SLOW) / (FAST - SLOW))));
    grab.speed = grab.speed * 0.4 + (step / seconds) * 0.6; grab.y = e.clientY; grab.time = e.timeStamp;
    setDrum(grab.drum, at(grab.drum) + step);
  });
  const release = (e) => {
    if (e.pointerId !== grab?.id) return;
    const { drum, moved, speed, time } = grab, here = at(drum);
    grab = null;
    if (!moved && e.type === "pointerup") {
      const box = drum.getBoundingClientRect();
      return rollTo(drum, Math.round(here) + Math.round((e.clientY - box.top - box.height / 2) / ROW), 0.08);
    }
    // Wer vor dem Loslassen anhält oder langsam dreht, bleibt auf der Zahl unter dem Finger.
    const flick = e.type === "pointerup" && e.timeStamp - time < 70 && Math.abs(speed) > SLOW;
    if (flick) rollTo(drum, Math.round(here + Math.max(-MAX_ROLL, Math.min(MAX_ROLL, speed * COAST)))); else rollTo(drum, Math.round(here), 0.06);
  };
  document.addEventListener("pointerup", release); document.addEventListener("pointercancel", release);

  // Eine Pause aus der Reihe oder eine Minute antippen springt direkt dorthin.
  document.addEventListener("click", (e) => {
    const quick = e.target.closest(".quick button"), minute = e.target.closest(".reel span");
    if (quick) turnTo(quick.closest(".turner"), +quick.dataset.sec);
    else if (minute) minute.parentElement.scrollTo({ top: [...minute.parentElement.children].indexOf(minute) * ROW, behavior: "smooth" });
  });
  document.addEventListener("keydown", (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key], { classList } = e.target;
    if (!step || !(classList?.contains("reel") || classList?.contains("drum"))) return;
    e.preventDefault();
    if (classList.contains("reel")) e.target.scrollTop += step * ROW; else { roll = 0; setDrum(e.target, wrap(Math.round(at(e.target)) + step)); }
  });
}

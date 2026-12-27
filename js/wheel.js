// Drehrad für Minuten und Sekunden mit den üblichen Pausen darüber. Es sind zwei scrollbare Spalten, das Einrasten übernimmt CSS.
import { clock, html } from "./ui.js";

const ITEM = 48, MAX = { min: 15, sec: 59 }, QUICK = [60, 90, 120, 150, 180];
const column = (unit, value, name) => html`<div class="reel" data-unit="${unit}" tabindex="0" role="spinbutton" aria-label="${name}" aria-valuemin="0" aria-valuemax="${MAX[unit]}" aria-valuenow="${value}">${Array.from({ length: MAX[unit] + 1 }, (_, i) => html`<span>${unit === "sec" ? String(i).padStart(2, "0") : i}</span>`)}</div>`;

/** id sagt beim Melden, welches Drehrad gedreht wurde. */
export const wheel = (id, seconds) => html`<div class="turner" data-wheel="${id}" data-value="${seconds}">
  <div class="quick">${QUICK.map((s) => html`<button data-sec="${s}" aria-pressed="${s === seconds}">${clock(s)}</button>`)}</div>
  <div class="wheel">${column("min", Math.floor(seconds / 60), "Minutes")}${column("sec", seconds % 60, "Seconds")}<b>min</b><b>sec</b></div></div>`;

const reel = (root, unit) => root.querySelector(`[data-unit=${unit}]`);
function turnTo(root, seconds) {
  reel(root, "min").scrollTop = Math.floor(seconds / 60) * ITEM;
  reel(root, "sec").scrollTop = (seconds % 60) * ITEM;
}

/** Stellt frisch eingefügte Räder auf ihren Wert. Muss nach jedem Einfügen laufen. */
export function placeWheels(root) {
  for (const w of root.querySelectorAll(".turner")) turnTo(w, +w.dataset.value);
}

/** onTurn(id, seconds) bei jeder neuen Zahl, onStop() wenn das Rad steht und kein Finger mehr darauf liegt. */
export function initWheel(onTurn, onStop) {
  let timer, held = false, turned = false;
  const settle = () => { clearTimeout(timer); if (turned && !held) timer = setTimeout(() => { turned = false; onStop(); }, 350); };
  document.addEventListener("touchstart", (e) => { if (e.target.closest?.(".wheel")) { held = true; clearTimeout(timer); } }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) document.addEventListener(type, (e) => { if (held && !e.touches.length) { held = false; settle(); } }, { passive: true });
  document.addEventListener("scroll", (e) => {
    const moved = e.target.classList?.contains("reel") && e.target, root = moved && moved.closest(".turner");
    if (!root) return;
    const read = (unit) => Math.max(0, Math.min(MAX[unit], Math.round(reel(root, unit).scrollTop / ITEM)));
    const value = read("min") * 60 + read("sec");
    if (value !== +root.dataset.value) {
      root.dataset.value = value; moved.setAttribute("aria-valuenow", read(moved.dataset.unit));
      for (const b of root.querySelectorAll(".quick button")) b.setAttribute("aria-pressed", +b.dataset.sec === value);
      turned = true; onTurn(root.dataset.wheel, value);
    }
    settle();
  }, true);
  // Eine Pause aus der Reihe oder eine Zahl im Rad antippen springt direkt dorthin.
  document.addEventListener("click", (e) => {
    const quick = e.target.closest(".quick button"), number = e.target.closest(".reel span");
    if (quick) turnTo(quick.closest(".turner"), +quick.dataset.sec);
    else if (number) number.parentElement.scrollTo({ top: [...number.parentElement.children].indexOf(number) * ITEM, behavior: "smooth" });
  });
  document.addEventListener("keydown", (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step || !e.target.classList?.contains("reel")) return;
    e.preventDefault(); e.target.scrollTop += step * ITEM;
  });
}

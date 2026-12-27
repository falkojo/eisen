// Drehrad für Minuten und Sekunden. Es sind zwei scrollbare Spalten, das Einrasten übernimmt CSS.
import { html } from "./ui.js";

const ITEM = 38, MAX = { min: 15, sec: 59 };
const column = (unit, value, name) => html`<div class="reel" data-unit="${unit}" tabindex="0" role="spinbutton" aria-label="${name}" aria-valuemin="0" aria-valuemax="${MAX[unit]}" aria-valuenow="${value}">${Array.from({ length: MAX[unit] + 1 }, (_, i) => html`<span>${unit === "sec" ? String(i).padStart(2, "0") : i}</span>`)}</div>`;

/** id sagt beim Melden, welches Drehrad gedreht wurde. */
export const wheel = (id, seconds) => html`<div class="wheel" data-wheel="${id}" data-value="${seconds}">${column("min", Math.floor(seconds / 60), "Minutes")}<b>min</b>${column("sec", seconds % 60, "Seconds")}<b>sec</b></div>`;

/** Stellt frisch eingefügte Räder auf ihren Wert. Muss nach jedem Einfügen laufen. */
export function placeWheels(root) {
  for (const w of root.querySelectorAll(".wheel")) {
    const value = +w.dataset.value;
    w.querySelector("[data-unit=min]").scrollTop = Math.floor(value / 60) * ITEM;
    w.querySelector("[data-unit=sec]").scrollTop = (value % 60) * ITEM;
  }
}

/** onTurn(id, seconds) bei jeder neuen Zahl, onStop() wenn das Rad steht. */
export function initWheel(onTurn, onStop) {
  let timer;
  document.addEventListener("scroll", (e) => {
    const reel = e.target.classList?.contains("reel") && e.target, root = reel && reel.closest(".wheel");
    if (!root) return;
    const read = (unit) => Math.max(0, Math.min(MAX[unit], Math.round(root.querySelector(`[data-unit=${unit}]`).scrollTop / ITEM)));
    const value = read("min") * 60 + read("sec");
    if (value === +root.dataset.value) return;
    root.dataset.value = value; reel.setAttribute("aria-valuenow", read(reel.dataset.unit));
    onTurn(root.dataset.wheel, value);
    clearTimeout(timer); timer = setTimeout(onStop, 350);
  }, true);
  document.addEventListener("keydown", (e) => {
    const step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!step || !e.target.classList?.contains("reel")) return;
    e.preventDefault(); e.target.scrollTop += step * ITEM;
  });
}

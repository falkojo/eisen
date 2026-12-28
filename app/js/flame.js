// Die Flamme der Wochenserie. Sie wächst mit der Serie und bekommt bei jeder Stufe eine neue Form und Farbe.
import { html } from "./ui.js";

/** Ab so vielen Wochen in Folge gilt die Stufe. */
export const STAGES = [1, 4, 10, 25, 52];
export const stageOf = (weeks) => Math.max(0, STAGES.findLastIndex((n) => weeks >= n));

// Zungen je Stufe: [Spitze x, Spitze y, Mitte x, Mitte y, Radius]. Die mittlere trägt den runden Boden, die Fläche ist 100 x 100.
const TONGUES = [
  [[53, 22, 50, 70, 24]],
  [[45, 11, 49, 66, 28], [75, 33, 63, 63, 19]],
  [[52, 6, 50, 64, 30], [20, 34, 35, 60, 19], [80, 26, 65, 60, 20]],
  [[47, 2, 50, 63, 31], [23, 20, 36, 56, 22], [77, 14, 64, 56, 22], [9, 42, 27, 62, 15], [92, 38, 73, 62, 15]],
  [[50, 0, 50, 62, 33], [28, 9, 37, 54, 24], [72, 9, 63, 54, 24], [7, 28, 26, 60, 18], [93, 28, 74, 60, 18]],
];
const CORES = [[52, 52, 50, 77, 12], [47, 46, 49, 77, 13], [51, 42, 50, 76, 14.5], [49, 39, 50, 76, 15.5], [50, 36, 50, 75, 17]];
const SPARKS = [[], [], [], [[13, 24, 3], [87, 22, 3.5]], [[10, 14, 3.5], [90, 14, 3.5], [36, 3, 2.5], [65, 3, 2.5]]];

const tongue = ([tx, ty, cx, cy, r]) => {
  const h = cy - ty, side = Math.sign(tx - 50) || 1;
  return `M${tx} ${ty}C${tx + r * (side > 0 ? 0.15 : 0.5)} ${ty + h * 0.42} ${cx + r} ${cy - h * 0.38} ${cx + r} ${cy}A${r} ${r} 0 0 1 ${cx - r} ${cy}C${cx - r} ${cy - h * 0.38} ${tx - r * (side > 0 ? 0.5 : 0.15)} ${ty + h * 0.42} ${tx} ${ty}Z`;
};
const spark = ([x, y, r]) => `M${x} ${y - r * 1.6}Q${x} ${y} ${x + r * 1.6} ${y}Q${x} ${y} ${x} ${y + r * 1.6}Q${x} ${y} ${x - r * 1.6} ${y}Q${x} ${y} ${x} ${y - r * 1.6}Z`;

/** lit: brennt, sonst grau. Die Farben stehen als .flame-0 bis .flame-4 in style.css. */
export function flame(stage, lit = true) {
  const id = `flame-${stage}-${lit ? "lit" : "off"}`;
  return html`<svg class="flame flame-${stage} ${lit ? "lit" : ""}" viewBox="0 0 100 100" aria-hidden="true"><defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="50" y1="0" x2="50" y2="95"><stop class="tip"/><stop class="base" offset="1"/></linearGradient></defs>
    <g class="outer" fill="url(#${id})">${TONGUES[stage].map((t) => html`<path d="${tongue(t)}"/>`)}</g><path class="core" d="${tongue(CORES[stage])}"/><g class="sparks">${SPARKS[stage].map((s) => html`<path d="${spark(s)}"/>`)}</g></svg>`;
}

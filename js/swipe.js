// Wischen nach rechts entfernt eine Zeile aus einer .sorter-Liste (siehe sort.js), ein eigenes Training aus der Übersicht oder das laufende Training aus der Leiste unten.
// Auf der Pausenleiste schaltet es den Timer aus.
// Senkrechtes Wischen scrollt weiter, dafür sorgt touch-action: pan-y. Der linke Rand bleibt der Zurück-Geste des iPhones.
const BACK_EDGE = 28, START = 10, OUT_MS = 170;
let swipe = null, swiped = false;

const place = (item, x) => item.style.setProperty("--x", `${x}px`);
const far = ({ x, width }) => x > width * 0.38;

/** Gewischt wird nur bis zum Loslassen. Darunter liegt die Zeile dann wieder an ihrem Platz, darüber ist sie weg. */
function end(onRemove, keep) {
  const { item, moving, width } = swipe, out = keep && moving && far(swipe);
  swipe = null;
  if (!moving) return;
  item.classList.add("settling"); place(item, out ? width : 0);
  setTimeout(() => { if (out) onRemove(item); item.classList.remove("swiping", "settling", "far"); }, OUT_MS);
}

/** onRemove(item) mit dem weggewischten Element. */
export function initSwipe(onRemove) {
  document.addEventListener("pointerdown", (e) => {
    swiped = false;
    const item = e.target.closest(".sort > .row, .with-star > .row, #resume > a, #rest:not(.work)")?.parentElement;
    if (!item || swipe || e.button || e.clientX < BACK_EDGE || item.classList.contains("settling")) return;
    swipe = { id: e.pointerId, item, startX: e.clientX, startY: e.clientY, x: 0, width: item.offsetWidth, moving: false };
  });
  document.addEventListener("pointermove", (e) => {
    if (e.pointerId !== swipe?.id) return;
    const dx = e.clientX - swipe.startX, dy = Math.abs(e.clientY - swipe.startY);
    if (!swipe.moving) {
      if (dy > START || dx < -START) { swipe = null; return; }
      if (dx < START || dx < dy) return;
      swipe.moving = swiped = true; swipe.startX = e.clientX;
      place(swipe.item, 0); swipe.item.classList.add("swiping");
      try { swipe.item.setPointerCapture(e.pointerId); } catch { /* Zeiger schon losgelassen */ }
      return;
    }
    swipe.x = Math.max(0, dx);
    place(swipe.item, swipe.x); swipe.item.classList.toggle("far", far(swipe));
  });
  document.addEventListener("pointerup", (e) => { if (e.pointerId === swipe?.id) end(onRemove, true); });
  document.addEventListener("pointercancel", (e) => { if (e.pointerId === swipe?.id) end(onRemove, false); });
  // Nach dem Wischen soll sich nicht auch noch das Menü der Übung öffnen.
  document.addEventListener("click", (e) => { if (swiped) { swiped = false; e.stopPropagation(); e.preventDefault(); } }, true);
}

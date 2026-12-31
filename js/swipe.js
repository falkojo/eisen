// Wischen nach rechts entfernt eine Zeile aus einer .sorter-Liste (siehe sort.js), einen Satz im Training, ein eigenes oder vergangenes Training aus der Übersicht oder das laufende Training aus der Leiste unten.
// Runterwischen schließt das Blatt von unten (initSheetSwipe).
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
    const item = e.target.closest(".set") ?? e.target.closest(".sort > .row, .with-star > .row, .past > .row, #resume > a, #rest:not(.work)")?.parentElement;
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

/**
 * Runterwischen schließt das Blatt von unten. Nur ganz oben im Blatt, sonst scrollt es wie gewohnt. Drehrad, Griffe
 * zum Sortieren und das Formular mit Eingaben und die
 * Übungsauswahl bleiben außen vor.
 */
export function initSheetSwipe(sheet, close) {
  const FAR = 110, FAST = 0.5; // px, px je ms
  let drag = null;
  const move = (y, animate) => { sheet.style.transition = animate ? `transform ${OUT_MS}ms ease-out` : "none"; sheet.style.transform = y ? `translateY(${y}px)` : ""; };
  sheet.addEventListener("touchstart", (e) => {
    const t = e.touches[0];
    drag = e.touches.length > 1 || sheet.scrollTop > 0 || e.target.closest(".wheel, .grip, #exercise-form, .tall") ? null : { x: t.clientX, y: t.clientY, dy: 0, at: e.timeStamp, moving: false };
    if (!drag) move(0);
  }, { passive: true });
  sheet.addEventListener("touchmove", (e) => {
    if (!drag) return;
    const t = e.touches[0], dy = t.clientY - drag.y;
    if (!drag.moving) {
      if (dy <= 0 || dy < Math.abs(t.clientX - drag.x)) { drag = null; return; }
      drag.moving = true;
    }
    if (e.cancelable) e.preventDefault(); // sonst zieht das iPhone den Inhalt mit
    drag.dy = Math.max(0, dy); move(drag.dy);
  }, { passive: false });
  const release = (e) => {
    if (!drag?.moving) { drag = null; return; }
    const { dy, at } = drag, out = e.type === "touchend" && (dy > Math.min(FAR, sheet.offsetHeight * 0.35) || (dy > 30 && dy / (e.timeStamp - at) > FAST));
    drag = null; move(out ? sheet.offsetHeight : 0, true);
    if (out) setTimeout(() => { close(); move(0); }, OUT_MS);
  };
  sheet.addEventListener("touchend", release); sheet.addEventListener("touchcancel", release);
}

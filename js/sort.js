// Verschieben per Ziehen am Griff, mit Finger, Maus oder Pfeiltasten.
//
// Aufbau: .sorter enthält .sort-Elemente mit je einem .grip. Ein Supersatz ist selbst ein .sort mit weiteren
// .sort-Elementen darin. Gezogen wird immer unter Geschwistern, deshalb bleiben Supersätze zusammen.
// Jede Übung trägt data-i, ihre Stelle in der Liste.
const EDGE = 64, SPEED = 9;
let drag = null;

const isSort = (el) => el.classList.contains("sort");
const siblings = (item) => [...item.parentElement.children].filter(isSort);

/** Setzt item an die Stelle `to` unter seinen Geschwistern und meldet die neue Reihenfolge der alten Stellen. */
function drop(item, to, onOrder) {
  const all = siblings(item), from = all.indexOf(item);
  if (to === from || !all[to]) return;
  all[to][to > from ? "after" : "before"](item);
  onOrder([...item.closest(".sorter").querySelectorAll(".sort[data-i]")].map((x) => +x.dataset.i));
}

function update() {
  const { item, all, tops, heights, from, scroller, startY, startScroll, y } = drag;
  const lowest = tops[0] - tops[from], highest = tops.at(-1) + heights.at(-1) - tops[from] - heights[from];
  const move = Math.max(lowest, Math.min(highest, y - startY + scroller.scrollTop - startScroll));
  const middle = tops[from] + heights[from] / 2 + move;
  drag.to = all.filter((x, i) => i !== from && middle > tops[i] + heights[i] / 2 + (i > from ? -1 : 1) * heights[from] / 2).length;
  item.style.transform = `translateY(${move}px)`;
  all.forEach((x, i) => {
    if (i !== from) x.style.transform = i > from && i <= drag.to ? `translateY(${-heights[from]}px)` : i < from && i >= drag.to ? `translateY(${heights[from]}px)` : "";
  });
}

/** Am oberen und unteren Rand scrollt die Liste mit. */
function autoScroll() {
  if (!drag) return;
  const { y, top, bottom, scroller } = drag, before = scroller.scrollTop;
  if (y < top + EDGE) scroller.scrollTop -= SPEED; else if (y > bottom - EDGE) scroller.scrollTop += SPEED;
  if (scroller.scrollTop !== before) update();
  requestAnimationFrame(autoScroll);
}

function end(onOrder, keep) {
  if (!drag) return;
  const { item, all, to } = drag;
  drag = null;
  item.closest(".sorter").classList.remove("sorting"); item.classList.remove("dragged");
  for (const x of all) x.style.transform = "";
  if (keep) drop(item, to, onOrder);
}

export function initSort(onOrder) {
  document.addEventListener("pointerdown", (e) => {
    const grip = e.target.closest(".grip");
    if (!grip || drag || e.button) return;
    e.preventDefault();
    const item = grip.closest(".sort"), all = siblings(item), boxes = all.map((x) => x.getBoundingClientRect()), from = all.indexOf(item);
    const sheet = item.closest("dialog"), frame = sheet?.getBoundingClientRect();
    drag = {
      id: e.pointerId, item, all, from, to: from, tops: boxes.map((b) => b.top), heights: boxes.map((b) => b.height), y: e.clientY, startY: e.clientY,
      scroller: sheet ?? document.scrollingElement, startScroll: (sheet ?? document.scrollingElement).scrollTop, top: frame?.top ?? 40, bottom: frame?.bottom ?? document.getElementById("dock").getBoundingClientRect().top,
    };
    try { grip.setPointerCapture(e.pointerId); } catch { /* Zeiger schon losgelassen */ }
    item.closest(".sorter").classList.add("sorting"); item.classList.add("dragged");
    requestAnimationFrame(autoScroll);
  });
  document.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) { drag.y = e.clientY; update(); } });
  document.addEventListener("pointerup", (e) => { if (e.pointerId === drag?.id) end(onOrder, true); });
  document.addEventListener("pointercancel", (e) => { if (e.pointerId === drag?.id) end(onOrder, false); });
  document.addEventListener("keydown", (e) => {
    const grip = e.target.closest?.(".grip"), step = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (!grip || !step) return;
    e.preventDefault();
    const item = grip.closest(".sort"), to = siblings(item).indexOf(item) + step, label = grip.ariaLabel, root = item.closest("dialog") ? "dialog" : "main";
    drop(item, to, onOrder);
    [...document.querySelectorAll(`${root} .grip`)].find((x) => x.ariaLabel === label)?.focus();
  });
}

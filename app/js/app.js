// Navigation, Aktionen, Pausentimer.
import { EQUIPMENT, MUSCLES } from "./exercises.js";
import * as model from "./model.js";
import { breathe, flare, grow } from "./flame.js";
import { cheered, pairLevel, together } from "./partner.js";
import { celebrate, pairTheme } from "./party.js";
import { dayKey, exerciseHistory, moveWorkout, setWeekGoal, weekKey } from "./stats.js";
import { initSort } from "./sort.js";
import * as store from "./store.js";
import { initSheetSwipe, initSwipe } from "./swipe.js";
import { ask, clock, closeSheet, dateText, fmt, freeToast, hideToast, html, icon, lineChart, openSheet, inputText, minutes, parseNum, timeOfDay, toast } from "./ui.js";
import * as views from "./views.js";
import { initWheel, placeWheels } from "./wheel.js";

const $ = (id) => document.getElementById(id);
const filter = { q: "", muscle: "" }, statState = { kind: "week", offset: 0, metric: null }, days = { open: {}, all: false };
const DEMO = document.documentElement.dataset.demo !== undefined;
let calendarBack = 0, picker = null, metric = null, freshId = null, fresh = false, route = {}, trail = [];

/* ---------- Navigation ---------- */

const parse = () => {
  const hash = decodeURIComponent(location.hash.slice(1)) || "start", cut = hash.indexOf("-");
  return cut < 0 ? { page: hash, id: null } : { page: hash.slice(0, cut), id: hash.slice(cut + 1) };
};
const go = (to) => { if (parse().page + (parse().id ? `-${parse().id}` : "") === to) render(); else location.hash = to; };
const planById = (id) => store.data.plans.find((p) => p.id === id);
const workoutById = (id) => store.data.workouts.find((w) => w.id === id);
/** Das Training, das die aktuelle Seite bearbeitet: das laufende oder ein altes. */
const current = () => (route.page === "bearbeiten" ? workoutById(route.id) : store.data.active);

/** Wunsch nach weniger Bewegung in den Einstellungen des Handys. */
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function content() {
  const { data } = store, { page, id } = route;
  if (page === "training" && data.active) return views.workout(data, data.active, false);
  if (page === "bearbeiten" && workoutById(id)) return views.workout(data, workoutById(id), true);
  if (page === "verlauf" && id === freshId && workoutById(id)) {
    return views.finishedSummary(data, workoutById(id), fresh && !calm());
  }
  if (page === "verlauf" && workoutById(id)) return views.history(data, workoutById(id), trail.at(-2) ?? "start");
  if (page === "plan" && planById(id)) return views.plan(data, planById(id), "trainings");
  if (page === "plan" && !id && data.plans.length) return views.combined(data);
  if (page === "trainings") return views.trainings(data);
  if (page === "uebungen") return views.exercises(data, filter);
  if (page === "statistik") return views.statistics(data, statState);
  if (page === "einstellungen") return views.settings(data, store.persistent);
  if (page === "uebung") {
    const ex = model.exerciseMap(data).get(id);
    if (ex) {
      const options = views.chartMetrics(data, ex);
      if (!(metric in options)) metric = Object.keys(options)[0] ?? null;
      return views.exercise(data, ex, metric, trail.at(-2) ?? "uebungen");
    }
  }
  route = { page: "start", id: null };
  return views.start(data, days);
}

const TAB = { start: "start", trainings: "trainings", plan: "trainings", einstellungen: "start", uebungen: "trainings", uebung: "trainings", statistik: "start", verlauf: "start" };

function render() {
  document.documentElement.dataset.color = store.data.settings.color;
  // Das iPhone nimmt dieses Symbol beim Hinzufügen zum Home-Bildschirm. Danach ändert es sich nicht mehr.
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", new URL(`../icons/plate-${store.data.settings.color}-180.png`, import.meta.url));
  $("view").innerHTML = content();
  const live = route.page === "training" || route.page === "bearbeiten";
  document.body.dataset.page = route.page;
  $("tabs").hidden = live;
  for (const a of $("tabs").querySelectorAll("a")) a.toggleAttribute("aria-current", a.dataset.tab === TAB[route.page]);
  if (store.data.active) $("resume-name").textContent = store.data.active.name;
  if ($("chart")) drawChart();
  tick();
  if (fresh && route.page === "verlauf") { fresh = false; if (!calm()) animateFlames(); } // nur beim ersten Zeichnen
  if (route.page === "start" && store.data.partner) pairOnHome();
}

/* ---------- Partner ---------- */

const homeFlame = () => document.querySelector(".brand .fire");
const themeForTwo = () => { const { settings, partner } = store.data; return pairTheme(pairLevel(store.data).colors, settings.color, partner.color); };
/** Solange der Partner trainiert, züngelt die kleine Flamme. */
const stir = (el) => { const level = pairLevel(store.data); if (el && level.training && !calm()) breathe(el, level); };
/** Auf der Startseite. before: Stand, von dem aus die Flamme wächst. Haben beide ihr Ziel erreicht, kommt einmal die Feier. */
function pairOnHome(before) {
  const { data } = store, { partner } = data, level = pairLevel(data), week = weekKey(new Date());
  if (together(data).reached && partner.celebrated !== week) {
    partner.celebrated = week; store.flush();
    if (calm()) return;
    closeSheet(); scrollTo(0, 0);
    $("view").insertAdjacentHTML("beforeend", String(views.togetherParty(data, new Date())));
    celebrate(document.querySelector(".party"), homeFlame(), before ?? { ...level, theirs: (together(data).theirs.count - 1) / partner.goal }, { theme: themeForTwo() });
  } else if (before && !calm()) grow(homeFlame(), before, level);
  else stir(homeFlame());
}
/** Neues vom Partner. Später meldet das der Server, im Entwurf die Leiste oben. change(data) trägt es ein. */
addEventListener("partner", ({ detail: { kind, change } }) => {
  const { data } = store, before = data.partner && pairLevel(data);
  change?.(data); store.flush();
  if (kind === "reset") { closeSheet(); hideToast(); trail = []; go("start"); return; }
  if (kind === "joined") { closeSheet(); toast(`You and ${data.partner.name} are connected`); keepScroll(render); return; }
  if (kind === "cheer") {
    toast(`${data.partner.name} is cheering you on`);
    if (route.page === "start" && !calm()) flare(homeFlame(), pairLevel(data), 1, () => stir(homeFlame()));
    return;
  }
  if (route.page !== "start") return;
  // Erst neu zeichnen, dann von vorher aus wachsen lassen.
  const y = scrollY; $("view").innerHTML = content(); scrollTo(0, y);
  pairOnHome(kind === "finished" ? { ...before, training: null } : undefined);
});

/** Nach dem Beenden: die Feier, wenn das Wochenziel erreicht ist, sonst wächst die Flamme ein Stück. */
function animateFlames() {
  const done = document.querySelector(".finished"), party = document.querySelector(".party"), flame = done?.querySelector(".fire"), { partner } = store.data;
  if (!flame) return;
  if (!partner) { if (party) celebrate(party, flame, Number(done.dataset.from)); else grow(flame, Number(done.dataset.from), Number(done.dataset.to)); return; }
  const now = pairLevel(store.data), before = { ...now, mine: Number(done.dataset.from) };
  if (party?.classList.contains("for-two")) { partner.celebrated = weekKey(new Date()); store.flush(); celebrate(party, flame, before, { theme: themeForTwo() }); }
  else if (party) celebrate(party, flame, Number(done.dataset.from), { settle: now });
  else grow(flame, before, now);
}

function drawChart() {
  const per = metric === "topSeconds" ? views.timeUnit(model.exerciseMap(store.data).get(route.id)) : 1;
  const { assist } = model.exerciseMap(store.data).get(route.id);
  const points = exerciseHistory(store.data, route.id).filter((p) => p[metric] > 0 || (assist && p[metric] === 0)).map((p) => ({ date: p.date, value: p[metric] / per }));
  if (points.length) lineChart($("chart"), points, (v) => views.metricText(metric, v * per));
  else $("chart").innerHTML = html`<p class="empty">No data yet.</p>`;
}

function navigate() {
  closeSheet(); hideToast();
  route = parse(); dropEmpty();
  const here = route.id ? `${route.page}-${route.id}` : route.page;
  const seen = trail.lastIndexOf(here);
  trail = seen >= 0 ? trail.slice(0, seen + 1) : [...trail, here];
  if (route.id !== freshId) freshId = null;
  render();
  scrollTo(0, 0);
  wakeLock();
}

/** Entfernt neu angelegte Trainings, die leer wieder verlassen wurden. */
const NEW_NAME = "New workout";
function dropEmpty() {
  const { data } = store, kept = data.plans.filter((p) => p.items.length || p.name !== NEW_NAME || p.id === route.id);
  if (kept.length < data.plans.length) { data.plans = kept; store.flush(); }
}

const commit = () => { store.flush(); render(); };
const keepScroll = (fn) => { const y = scrollY; fn(); scrollTo(0, y); };

/* ---------- Pause und Übungstimer ---------- */

let audio = null, lock = null, lastSecond = null;
function unlockAudio() {
  if (!store.data.settings.sound) return;
  try { audio ??= new AudioContext(); audio.resume(); } catch { audio = null; }
}
function beep() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio || !store.data.settings.sound) return;
  [0, 0.18, 0.36].forEach((delay, i) => {
    const osc = audio.createOscillator(), gain = audio.createGain(), t = audio.currentTime + delay;
    osc.frequency.value = i === 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.0001, t); gain.gain.exponentialRampToValueAtTime(0.4, t + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(gain).connect(audio.destination); osc.start(t); osc.stop(t + 0.17);
  });
}
async function wakeLock() {
  const want = route.page === "training" && !document.hidden;
  try {
    if (want && !lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", () => { lock = null; }); }
    else if (!want && lock) await lock.release();
  } catch { /* nicht unterstützt oder Stromsparmodus */ }
}

function tick() {
  const active = store.data.active, now = Date.now();
  if (active) {
    const elapsed = clock((now - Date.parse(active.startedAt)) / 1000);
    if ($("elapsed")) $("elapsed").textContent = elapsed;
    $("resume-time").textContent = elapsed;
  }
  if (active?.work && !active.entries[active.work.e]?.sets[active.work.s]) delete active.work;
  const work = active?.work, rest = active?.rest, bar = $("rest");
  bar.hidden = !(work || rest) || route.page === "bearbeiten";
  bar.classList.toggle("work", !!work);
  document.body.classList.toggle("resting", !bar.hidden);
  $("resume").hidden = !active || !bar.hidden || route.page === "training" || route.page === "bearbeiten";
  if (work) return tickWork(work, active, now);
  if (!rest) return;
  $("rest-label").textContent = "Rest";
  const left = Math.ceil((rest.endsAt - now) / 1000);
  if (left <= 0 && lastSecond > 0) beep();
  lastSecond = left;
  bar.classList.toggle("over", left <= 0);
  $("rest-time").textContent = left > 0 ? clock(left) : "Next set";
  $("rest-fill").style.transform = `scaleX(${Math.max(0, Math.min(1, (rest.endsAt - now) / (rest.total * 1000)))})`;
  if (left < -20) { delete active.rest; store.flush(); tick(); }
}

const typeOf = (entry) => model.exerciseMap(store.data).get(entry.exerciseId)?.type ?? "weight";
const suggest = (w, entry, set) => model.suggestion(model.lastSets(store.data, entry.exerciseId, Date.parse(w.startedAt)), entry, set);
const exerciseName = (entry) => model.exerciseMap(store.data).get(entry.exerciseId)?.name ?? "Exercise";

/** Übungszeit für Plank, Laufband und Co. Läuft rückwärts, wenn eine Zeit vorgegeben ist, sonst als Stoppuhr. */
function tickWork(work, active, now) {
  const elapsed = (now - work.startedAt) / 1000, left = Math.ceil(work.target - elapsed);
  if (work.target > 0 && left <= 0) {
    if (lastSecond > 0) beep();
    return workDone(work.startedAt + work.target * 1000);
  }
  lastSecond = left;
  $("rest").classList.remove("over");
  $("rest-label").textContent = exerciseName(active.entries[work.e]);
  $("rest-time").textContent = clock(work.target ? left : elapsed);
  $("rest-fill").style.transform = `scaleX(${work.target ? Math.max(0, 1 - elapsed / work.target) : 0})`;
}
function workDone(at = Date.now()) {
  const { active } = store.data, { e, s, startedAt } = active.work, entry = active.entries[e], set = entry.sets[s];
  set.seconds = Math.max(1, Math.round((at - startedAt) / 1000)); set.weight = 0; set.reps = 0;
  const next = completeSet(active, entry, set, at);
  commit(); announce(next);
}
/**
 * Hakt einen Satz des laufenden Trainings ab und startet die Pause.
 * Im Supersatz erst, wenn die Runde fertig ist, sonst kommt die nächste Übung zurück. Nach dem Aufwärmen läuft keine Pause.
 */
function completeSet(w, entry, set, at = Date.now()) {
  set.done = true; set.doneAt = at;
  delete w.work; delete w.rest;
  if (set.warmup) return undefined;
  const next = model.nextInSuperset(w.entries, entry, set);
  if (next) return next;
  // Nach dem letzten Satz einer Übung zählt schon die Pause der nächsten.
  const restSec = model.restNow(w);
  // Ein freies Training geht nach dem letzten Satz meist mit einer neuen Übung weiter, also läuft auch dort die Pause.
  if (restSec && (!w.planId || w.entries.some((x) => x.sets.some((y) => !y.done)))) {
    w.rest = { endsAt: at + restSec * 1000, total: restSec };
    lastSecond = Math.ceil((w.rest.endsAt - Date.now()) / 1000);
  }
  return undefined;
}
/** Zeigt im Supersatz, welche Übung jetzt dran ist. */
function announce(next) {
  if (!next) return;
  toast(`Next: ${exerciseName(next)}`);
  if (!document.activeElement?.matches(".set input")) $(`e-${store.data.active.entries.indexOf(next)}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
}

/** Zuletzt durch Eintippen abgehakter Satz. Ein Tippen auf den Haken direkt danach soll ihn nicht wieder öffnen. */
let auto = { set: null, at: 0 };
/** Wiederholungen eingetragen und Gewicht vorhanden: Satz ist fertig, die Pause läuft. Ändert nur die Zeile, damit der Fokus bleibt. */
function finishTypedSet(el, to) {
  const { active, settings } = store.data, { e, s, key } = el.dataset;
  if (!settings.autoRest || route.page !== "training" || !active || !el.isConnected) return;
  const row = el.closest(".set");
  if (key === "reps" && el.dataset.typed) row.dataset.reps = "1";
  // Wer noch in derselben Zeile bleibt, etwa um das Gewicht zu ändern, ist nicht fertig.
  if ((!el.dataset.typed && !row.dataset.reps) || row.contains(to)) return;
  delete el.dataset.typed;
  const entry = active.entries[+e], set = entry?.sets[+s], type = model.exerciseMap(store.data).get(entry?.exerciseId)?.type ?? "weight";
  if (!set || set.done || type === "time" || !row.dataset.reps || !set.reps || (type === "weight" && set.weight === null)) return;
  set.weight ??= 0; set.seconds = 0;
  const next = completeSet(active, entry, set);
  auto = { set, at: Date.now() };
  row.classList.add("done"); row.querySelector(".tick").setAttribute("aria-pressed", "true");
  const all = active.entries.flatMap((x) => x.sets);
  $("progress").style.width = `${(all.filter((x) => x.done).length / all.length) * 100}%`;
  $("rest-now").textContent = views.restLabel(active);
  entry.sets.forEach((x, i) => { for (const k of ["weight", "reps"]) { const field = $(`f-${e}-${i}-${k}`); if (field && !x.done) field.placeholder = suggest(active, entry, x)?.[k] ?? ""; } });
  unlockAudio(); store.flush(); tick(); announce(next);
}

/** Fragt bei Gewichten nach, die nach einem Tippfehler aussehen. false: Der Satz ist wieder offen und wartet auf das richtige. */
async function checkWeights(w) {
  for (const [e, entry] of w.entries.entries()) for (const [s, set] of entry.sets.entries()) {
    const odd = model.oddWeight(store.data, w, entry, set);
    if (!odd) continue;
    const text = odd.best ? `Your heaviest ${exerciseName(entry)} so far is ${fmt(odd.best)} kg.` : `That is a lot for ${exerciseName(entry)}.`;
    if (await ask(`${fmt(set.weight)} kg?`, text, "Keep", false, "Change")) { set.sure = set.weight; store.flush(); continue; }
    if (set.done) delete w.rest;
    set.weight = null; set.done = false;
    keepScroll(commit); $(`f-${e}-${s}-weight`)?.focus();
    return false;
  }
  return true;
}
/** Etwas später, damit der Tipp, der das Feld verlassen hat, nicht schon die Rückfrage trifft. */
const checkSoon = () => setTimeout(() => { const w = current(); if (w && ["training", "bearbeiten"].includes(route.page) && !$("sheet").open) checkWeights(w); }, 350);

/* ---------- Übungsauswahl und eigene Übungen ---------- */

function pickerRow(e) {
  const on = picker.chosen.includes(e.id);
  return html`<button class="row" data-act="pick" data-id="${e.id}" aria-pressed="${on}"><span><b>${e.name}</b><small>${views.exerciseHint(e)}</small></span>${!picker.single && html`<i class="mark">${on && icon("check")}</i>`}</button>`;
}
/** single: ein Tipp wählt die Übung sofort. without: Übung, die nicht zur Wahl steht. */
function openPicker(done, options) {
  picker = { q: "", muscle: "", chosen: [], done, ...options };
  drawPicker();
}
function drawPicker() {
  openSheet(html`<div class="picker-top"><div class="head"><h2>${picker.single ? "Replace with" : "Exercises"}</h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
    <input type="search" id="pq" data-in="pickSearch" placeholder="Search" aria-label="Search exercises" value="${picker.q}" autocomplete="off">${views.chips(picker.muscle, "pickFilter")}</div>
    <div id="pick-results">${views.exerciseRows(store.data, picker, pickerRow)}</div>
    <div class="picker-foot"><button class="btn" data-act="newExercise">New exercise</button>${!picker.single && html`<button class="btn primary" id="pick-done" data-act="pickDone"></button>`}</div>`, "tall");
  if (!picker.single) pickLabel();
  if (picker.muscle) $("sheet").querySelector(".chips [aria-pressed=true]").scrollIntoView({ block: "nearest", inline: "center" });
}
/** Schließt das Blatt. Eine neue Übung aus der Auswahl heraus führt dorthin zurück, die Auswahl bleibt. */
function dismiss() { if (picker && $("exercise-form")) drawPicker(); else closeSheet(); }
const pickLabel = () => { const n = picker.chosen.length; $("pick-done").textContent = n ? `Add ${n}` : "Add"; $("pick-done").disabled = !n; };
const pickResults = () => { $("pick-results").innerHTML = html`${views.exerciseRows(store.data, picker, pickerRow)}`; };

function exerciseForm(ex) {
  const option = (value, label, chosen) => html`<option value="${value}" ${value === chosen ? "selected" : ""}>${label}</option>`;
  openSheet(html`<h2>${ex ? "Edit exercise" : "New exercise"}</h2><form id="exercise-form" data-id="${ex?.id ?? ""}">
    <label class="field">Name<input id="x-name" name="name" required maxlength="60" autocomplete="off" value="${ex?.name ?? picker?.q ?? ""}"></label>
    <label class="field">Main muscle<select id="x-muscle" name="muscle">${Object.entries(MUSCLES).map(([k, v]) => option(k, v, ex?.muscle))}</select></label>
    <fieldset><legend>Also trains</legend><div class="wrap">${Object.entries(MUSCLES).map(([k, v]) => html`<label class="chip"><input type="checkbox" name="secondary" value="${k}" ${ex?.secondary.includes(k) ? "checked" : ""}>${v}</label>`)}</div></fieldset>
    <label class="field">Equipment<select id="x-equipment" name="equipment">${EQUIPMENT.map((v) => option(v, v, ex?.equipment))}</select></label>
    <label class="field">Track<select id="x-type" name="type">${option("weight", "Weight and reps", ex?.type)}${option("bodyweight", "Reps, optional added weight", ex?.type)}${option("time", "Time in seconds", ex?.type)}</select></label>
    <div class="stack"><button class="btn primary">Save</button><button type="button" class="btn" data-act="closeSheet">Cancel</button>${ex && html`<button type="button" class="link quiet center" data-act="deleteExercise" data-id="${ex.id}">Delete exercise</button>`}</div></form>`);
}

document.addEventListener("submit", (e) => {
  e.preventDefault();
  if (e.target.id !== "exercise-form") return;
  const f = new FormData(e.target), muscle = f.get("muscle"), name = f.get("name").trim();
  if (!name) return;
  const values = { name, muscle, secondary: f.getAll("secondary").filter((m) => m !== muscle), equipment: f.get("equipment"), type: muscle === "cardio" ? "time" : f.get("type") };
  const old = store.data.customExercises.find((x) => x.id === e.target.dataset.id);
  if (old) Object.assign(old, values);
  else {
    const ex = model.newExercise(values);
    store.data.customExercises.push(ex);
    if (picker?.single) { picker.done([ex.id]); return; }
    if (picker) { picker.chosen.push(ex.id); picker.q = ""; picker.muscle = ""; store.flush(); drawPicker(); return; }
  }
  closeSheet(); commit(); toast("Exercise saved");
});

/* ---------- Menüs im Training und im Plan ---------- */

// { where: "workout" } ist das Menü des Trainings, { where: "rest" } das Drehrad hinter der Pausenzeit, { where: "entry" | "plan", item, wheel } das einer Übung.
let menu = null;
const menuList = () => (route.page === "plan" ? planById(route.id).items : current().entries);
function openMenu(next) { menu = next; $("sheet").scrollTop = 0; drawMenu(); }
function drawMenu() {
  const sheet = $("sheet"), y = sheet.scrollTop, content = menu.where === "workout" ? views.workoutMenu(store.data, current(), route.page === "training") : menu.where === "rest" ? views.restSheet(store.data, current()) : itemMenu();
  if (sheet.open) { sheet.className = ""; sheet.innerHTML = content; sheet.scrollTop = y; } else { const kept = menu; openSheet(content); menu = kept; }
  placeWheels(sheet);
}
function itemMenu() {
  // Der Supersatz hat eine gemeinsame Pause, sie steht nur an seinem Kopf.
  if (menu.shared) return views.supersetMenu(model.restOf(menuList(), menu.item), menu.where === "entry");
  const { where, item } = menu, known = model.exerciseMap(store.data), ex = known.get(item.exerciseId), name = (x) => known.get(x.exerciseId)?.name ?? "Exercise";
  let steps;
  if (where === "entry") {
    const work = model.workSets(item), warm = item.sets.length - work.length;
    steps = [["sets", "Sets", work.length, work.length > 1 && !work.at(-1).done, work.length < 20],
      ex?.type !== "time" && ["warmup", "Warm-up sets", warm, warm > 0 && !item.sets[warm - 1].done, warm < 5]].filter(Boolean);
  } else steps = [["sets", "Sets", item.sets, item.sets > 1, item.sets < 20], ex?.type !== "time" && ["warmup", "Warm-up sets", item.warmup, item.warmup > 0, item.warmup < 5]].filter(Boolean);
  const list = menuList(), i = list.indexOf(item);
  return views.itemMenu({ title: name(item), steps, back: where === "entry", rest: route.page === "bearbeiten" || item.group ? null : item.restSec, wheel: menu.wheel, replace: route.page !== "bearbeiten", goal: where === "plan" ? { on: item.repsMin > 0, steps: views.goalSteps(item, ex) } : null,
    links: [i - 1, i].filter((at) => list[at] && list[at + 1]).map((at) => ({ at, name: name(list[at === i ? i + 1 : at]), on: model.isLinked(list, at) })) });
}
/** Verwirft das laufende Training aus der Leiste unten, "Undo" holt es zurück. */
function dropActive() {
  const { active } = store.data;
  store.data.active = null; keepScroll(commit); tick();
  toast("Workout deleted", { label: "Undo", run: () => { store.data.active ??= active; keepScroll(commit); tick(); } });
}

/** Schaltet die Pause für das ganze Training aus. Wieder an geht sie auch über das Timer-Symbol oben. */
function stopRest() {
  const { active } = store.data, rest = active?.rest, redraw = () => { keepScroll(commit); tick(); };
  if (!rest) return;
  active.restOff = true; delete active.rest; redraw();
  toast("Timer off for this workout", { label: "Undo", run: () => { delete active.restOff; if (rest.endsAt > Date.now()) active.rest = rest; redraw(); } });
}

/** Löscht ein eigenes Training. Was damit trainiert wurde, bleibt. */
function dropPlan(id) {
  const { plans } = store.data, i = plans.findIndex((p) => p.id === id), [plan] = plans.splice(i, 1);
  keepScroll(commit);
  toast(`${plan.name} deleted`, { label: "Undo", run: () => { store.data.plans.splice(i, 0, plan); keepScroll(commit); } });
}

/** Löscht ein vergangenes Training, Statistik, Kalender und Serie rechnen ohne es weiter. "Undo" setzt es zurück. */
function dropWorkout(id) {
  const { workouts } = store.data, i = workouts.findIndex((w) => w.id === id), [workout] = workouts.splice(i, 1);
  keepScroll(commit);
  toast(`${workout.name} deleted`, { label: "Undo", run: () => { store.data.workouts.splice(i, 0, workout); keepScroll(commit); } });
}

/** Nimmt eine Übung aus dem Training oder Plan. "Undo" setzt sie samt Sätzen und Supersatz zurück. */
function removeItem(i) {
  const list = menuList(), w = route.page === "plan" ? null : current(), [item] = list.splice(i, 1), { group } = item;
  const mates = group ? list.filter((x) => x.group === group) : [];
  const redraw = () => { if (w) delete w.work; keepScroll(commit); if ($("sheet").open && menu?.where === "workout") drawMenu(); };
  model.tidyGroups(list);
  if (w && $("sheet").open) menu = { where: "workout" }; else closeSheet();
  redraw();
  toast(`${exerciseName(item)} removed`, { label: "Undo", run: () => {
    for (const x of mates) x.group = group;
    list.splice(i, 0, item); model.tidyGroups(list); redraw();
  } });
}
/** Tauscht die Übung an ihrem Platz. Im Training behält die alte ihre erledigten Sätze, sie steht dann davor. */
function replaceExercise(item, id) {
  const list = menuList(), w = route.page === "plan" ? null : current();
  const { fresh, kept } = w ? model.replaceEntry(store.data, item, id, new Date(w.startedAt)) : { fresh: model.replaceItem(store.data, item, id), kept: null };
  const redraw = () => { if (w) delete w.work; keepScroll(commit); if ($("sheet").open && menu?.where === "workout") drawMenu(); };
  list[list.indexOf(item)] = fresh;
  // Vor den ganzen Supersatz, damit er zusammenbleibt.
  if (kept) list.splice(list.findIndex((x) => x === fresh || (fresh.group && x.group === fresh.group)), 0, kept);
  picker = null;
  if (w) { menu = { where: "workout" }; drawMenu(); } else closeSheet();
  redraw();
  toast(`${exerciseName(item)} replaced`, { label: "Undo", run: () => {
    const i = list.indexOf(fresh);
    if (i < 0) return;
    list[i] = item;
    if (list.includes(kept)) list.splice(list.indexOf(kept), 1);
    model.tidyGroups(list); redraw();
  } });
}
function stepMenu(key, d) {
  const { where, item } = menu, step = views.stepOf(key, model.exerciseMap(store.data).get(item.exerciseId));
  if (where === "entry") {
    delete current().work;
    if (key === "sets") { if (d > 0) item.sets.push(model.emptySet()); else item.sets.pop(); }
    else {
      const n = item.sets.filter((x) => x.warmup).length;
      if (d > 0) item.sets.splice(n, 0, model.warmupSet());
      else item.sets.splice(n - 1, 1);
    }
    return;
  }
  // Auf volle Schritte, damit aus 32 Sekunden 35 oder 30 werden.
  item[key] = Math.max(key === "warmup" ? 0 : step, d > 0 ? (Math.floor(item[key] / step) + 1) * step : (Math.ceil(item[key] / step) - 1) * step);
  if (item.repsMax < item.repsMin) item[key === "repsMin" ? "repsMax" : "repsMin"] = item[key];
}

/**
 * Drehrad. "now" hinter der Pausenzeit gilt nur für dieses Training, "item" im Menü einer Übung ist ihre
 * Voreinstellung und gilt auch beim nächsten Mal.
 */
function turnRest(id, sec) {
  if (!menu) return;
  const { data } = store, w = data.active;
  if (id === "now") {
    const now = model.currentEntry(w);
    if (!now) w.restSec = sec;
    for (const x of model.matesOf(w.entries, now)) x.restSec = sec;
  } else {
    $("m-rest").textContent = views.restText(sec);
    for (const x of model.matesOf(menuList(), menu.item)) {
      const { exerciseId } = x;
      x.restSec = sec;
      if (menu.where !== "entry") continue;
      const planned = planById(w.planId)?.items.find((x) => x.exerciseId === exerciseId);
      if (planned) planned.restSec = sec; else data.exerciseDefaults[exerciseId] = { ...model.targets(data, exerciseId), restSec: sec };
    }
  }
  store.saveSoon();
}
/** Das Rad steht: Anzeige erneuern und eine laufende Pause anpassen. Schon vergangene Zeit bleibt vergangen. */
function restTurned() {
  const w = store.data.active, sec = route.page === "training" && w?.rest && model.restNow(w);
  if (sec === 0) delete w.rest;
  else if (sec && sec !== w.rest.total) {
    w.rest.endsAt += (sec - w.rest.total) * 1000; w.rest.total = sec;
    lastSecond = Math.ceil((w.rest.endsAt - Date.now()) / 1000);
  }
  keepScroll(commit);
}
initWheel(turnRest, restTurned);


/* ---------- Aktionen (data-act) ---------- */

async function begin(plan) {
  const { data } = store;
  if (data.active) {
    if (!(await ask("A workout is already running", `Finish or delete “${data.active.name}” first.`, "Go to workout"))) return;
  } else { data.active = model.startWorkout(data, plan); store.flush(); }
  unlockAudio();
  go("training");
}

async function backup() {
  if (DEMO) { toast("This does not work in the preview, only in the finished app."); return; }
  const { data } = store, name = `duo-backup-${new Date().toLocaleDateString("sv-SE")}.json`;
  const saved = { ...data, settings: { ...data.settings, lastBackup: new Date().toISOString() } }, text = JSON.stringify(saved);
  const file = new File([text], name, { type: "application/json" });
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(file), download: name });
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    data.settings.lastBackup = saved.settings.lastBackup;
    commit();
  } catch (error) {
    if (error.name !== "AbortError") toast("The backup could not be saved here.");
  }
}

const actions = {
  go: ({ to }) => go(to),
  closeSheet: dismiss,
  startPlan: ({ id }) => begin(planById(id)),
  startFree: () => begin(null),
  details: () => { freshId = null; render(); scrollTo(0, 0); },
  newPlan: () => { const p = model.newPlan(NEW_NAME); store.data.plans.push(p); store.flush(); go(`plan-${p.id}`); },
  // Gespeichert ist längst alles, der Knopf schließt das Erstellen sichtbar ab.
  savePlan: () => { store.flush(); go("trainings"); toast("Saved"); },
  // Neue Trainings stehen auf der Startseite, bis der Stern aus ist.
  star: ({ id }) => { const p = planById(id); if (p.offHome) delete p.offHome; else p.offHome = true; keepScroll(commit); },
  deletePlan: async ({ id }) => {
    if (!(await ask("Delete workout?", "Your past workouts are kept.", "Delete", true))) return;
    store.data.plans = store.data.plans.filter((p) => p.id !== id); store.flush(); go("trainings");
  },
  showMuscle: ({ m }) => { filter.q = ""; filter.muscle = m; go("uebungen"); },
  togglePlan: ({ id }) => {
    const { data } = store, ids = views.inPlan(data).map((p) => p.id);
    data.settings.plan = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]; keepScroll(commit);
  },
  planMenu: ({ i }) => openMenu({ where: "plan", item: planById(route.id).items[+i] }),
  pickForPlan: () => openPicker((ids) => { planById(route.id).items.push(...ids.map((exerciseId) => ({ exerciseId, ...model.targets(store.data, exerciseId) }))); }),
  pickForWorkout: () => openPicker((exerciseIds) => {
    const w = current(), at = new Date(w.startedAt), entries = exerciseIds.map((exerciseId) => model.newEntry(store.data, { exerciseId }, at));
    // Vor der ersten Übung oben gewählte Pause. Übungen ohne Pause wie Cardio behalten das.
    if (w.restSec != null) for (const x of entries) if (x.restSec) x.restSec = w.restSec;
    w.entries.push(...entries);
  }),
  pick: ({ id }) => { if (picker.single) { picker.done([id]); return; } const c = picker.chosen; c.includes(id) ? c.splice(c.indexOf(id), 1) : c.push(id); pickResults(); pickLabel(); },
  pickFilter: ({ m }) => { picker.muscle = m; for (const b of $("sheet").querySelectorAll(".chips button")) b.setAttribute("aria-pressed", b.dataset.m === m); pickResults(); },
  pickDone: () => {
    const p = picker;
    if (!menu) { closeSheet(); p.done(p.chosen); commit(); return; }
    // Aus dem Menü des Trainings geht es dorthin zurück, mit Blick auf die neue Übung.
    picker = null; p.done(p.chosen); keepScroll(commit); drawMenu(); $("sheet").scrollTop = $("sheet").scrollHeight;
  },
  newExercise: () => exerciseForm(null),
  editExercise: ({ id }) => exerciseForm(store.data.customExercises.find((x) => x.id === id)),
  deleteExercise: ({ id }) => {
    const { data } = store;
    data.customExercises.find((x) => x.id === id).archived = true; // Name bleibt für alte Trainings erhalten.
    for (const p of data.plans) p.items = model.tidyGroups(p.items.filter((i) => i.exerciseId !== id));
    closeSheet(); store.flush(); go("uebungen"); toast("Exercise deleted. Past workouts are kept.");
  },
  filter: ({ m }) => { filter.muscle = m; for (const b of document.querySelectorAll("#view .chips button")) b.setAttribute("aria-pressed", b.dataset.m === m); searchResults(); },
  metric: ({ m }) => { metric = m; keepScroll(render); },
  statistics: () => { statState.kind = "week"; statState.offset = 0; go("statistik"); },
  statKind: ({ m }) => { statState.kind = m; statState.offset = 0; keepScroll(render); },
  statMetric: ({ m }) => { statState.metric = m; keepScroll(render); },
  statPage: ({ d }) => { statState.offset = Math.max(0, statState.offset + +d); keepScroll(render); },
  foldMonth: ({ m }) => { days.open[m] = !days.open[m]; keepScroll(render); },
  allMonths: () => { days.all = true; keepScroll(render); },
  calendar: () => { calendarBack = 0; openSheet(views.calendar(store.data, 0)); },
  calendarPage: ({ d }) => { calendarBack = Math.max(0, calendarBack + +d); $("sheet").innerHTML = views.calendar(store.data, calendarBack); },

  tick: ({ e, s }) => {
    const w = current(), entry = w.entries[+e], set = entry.sets[+s];
    if (set === auto.set && Date.now() - auto.at < 700) return;
    let next;
    if (!set.done && !set.warmup) {
      const missing = model.fillSet(typeOf(entry), set, suggest(w, entry, set));
      if (missing) { toast({ weight: "Enter the weight first", reps: "Enter the reps first", seconds: "Enter a time first" }[missing]); $(`f-${e}-${s}-${missing}`).focus(); return; }
    }
    if (w !== store.data.active) set.done = !set.done;
    else if (set.done) { set.done = false; delete w.rest; }
    else { unlockAudio(); next = completeSet(w, entry, set); }
    commit(); announce(next);
  },
  workStart: ({ e }) => {
    const w = store.data.active, entry = w.entries[+e], s = entry.sets.findIndex((x) => !x.done);
    if (s < 0) return;
    const target = entry.sets[s].seconds ?? suggest(w, entry, entry.sets[s])?.seconds ?? entry.repsMin ?? 0;
    delete w.rest; w.work = { e: +e, s, startedAt: Date.now(), target }; lastSecond = target;
    unlockAudio(); store.flush(); tick();
  },
  workDone: () => { const { work } = store.data.active; workDone(work.target ? Math.min(Date.now(), work.startedAt + work.target * 1000) : Date.now()); },
  workCancel: () => { delete store.data.active.work; store.flush(); tick(); },
  addSet: ({ e }) => { current().entries[+e].sets.push(model.emptySet()); commit(); },
  supersetMenu: ({ i }) => openMenu({ where: route.page === "plan" ? "plan" : "entry", item: menuList()[+i], shared: true }),
  entryMenu: ({ e }) => openMenu({ where: "entry", item: current().entries[+e] }),
  menuStep: ({ key, d }) => { stepMenu(key, +d); keepScroll(commit); drawMenu(); },
  workoutMenu: () => openMenu({ where: "workout" }),
  menuRest: () => { menu.wheel = !menu.wheel; drawMenu(); },
  menuReplace: () => {
    const { item } = menu;
    openPicker(([id]) => replaceExercise(item, id), { single: true, without: item.exerciseId, muscle: model.exerciseMap(store.data).get(item.exerciseId)?.muscle ?? "" });
  },
  menuRemove: () => removeItem(menuList().indexOf(menu.item)),
  timer: () => openMenu({ where: "rest" }),
  // Die laufende Pause unten: im Training öffnet sie das Drehrad, sonst führt der Link dorthin.
  restBar: () => { if (route.page === "training" && !store.data.active.work) actions.timer(); },
  restAdd: ({ d }) => { const { rest } = store.data.active; rest.endsAt = Math.max(Date.now(), rest.endsAt) + +d * 1000; rest.total = Math.max(rest.total + +d, (rest.endsAt - Date.now()) / 1000); lastSecond = 1; store.flush(); tick(); },

  finish: async () => {
    if (!(await checkWeights(store.data.active))) return;
    const w = store.data.active, sets = w.entries.flatMap((x) => x.sets), done = sets.filter((s) => s.done), open = sets.length - done.length;
    // Ohne Einträge zählt das Training für Woche und Kalender, Gewichte und Verlauf bleiben unberührt.
    if (!done.length && !(await ask("Finish without entries?", "Nothing is checked off. The workout still counts for your week, but without weights.", "Finish"))) return;
    if (done.length && open && !(await ask("Finish workout?", open === 1 ? "One set is still open and will not be saved." : `${open} sets are still open and will not be saved.`, "Finish"))) return;
    // Vergessen zu beenden: dann zählt der letzte Satz als Ende.
    const last = Math.max(0, ...done.map((s) => s.doneAt ?? 0)), end = last && Date.now() - last > 45 * 60000 ? Math.max(last, Date.parse(w.startedAt)) : Date.now();
    const { rest, work, restSec, restOff, ...finished } = model.finishWorkout(w, new Date(end));
    finished.goal = store.data.settings.weekGoal;
    store.data.workouts.push(finished); store.data.active = null; store.flush();
    navigator.storage?.persist?.().catch(() => {});
    freshId = finished.id; fresh = true; trail = ["start"]; location.replace(`#verlauf-${finished.id}`);
  },
  discard: async () => {
    if (!(await ask("Delete workout?", "All sets of this workout will be lost.", "Delete", true))) return;
    store.data.active = null; store.flush(); go("start");
  },
  editDone: async () => {
    if (!(await checkWeights(current()))) return;
    const w = current(), cleaned = model.finishWorkout(w, new Date(w.endedAt));
    if (w.entries.length && !cleaned.entries.length) { toast("At least one set must be checked off."); return; }
    store.data.workouts[store.data.workouts.indexOf(w)] = cleaned; store.flush(); go(`verlauf-${w.id}`);
  },
  deleteWorkout: async ({ id }) => {
    if (!(await ask("Delete workout?", "It will also disappear from your stats.", "Delete", true))) return;
    store.data.workouts = store.data.workouts.filter((w) => w.id !== id); store.flush(); go("start");
  },
  color: ({ color }) => { store.data.settings.color = color; keepScroll(commit); },
  step: ({ key, d, min, max }) => { 
    const s = store.data.settings, next = Math.min(+max, Math.max(+min, s[key] + +d));
    if (key === "weekGoal") setWeekGoal(store.data, next); else s[key] = next;
    keepScroll(commit);
  },
  together: () => { openSheet(views.togetherSheet(store.data)); stir($("sheet").querySelector(".fire")); },
  cheer: () => {
    const { partner } = store.data, button = $("sheet").querySelector("[data-act=cheer]"), flame = $("sheet").querySelector(".fire");
    if (cheered(partner)) return;
    partner.cheered = dayKey(new Date()); store.flush();
    button.disabled = true; button.textContent = "Cheered on";
    if (!calm()) flare(flame, pairLevel(store.data), 0, () => stir(flame));
  },
  partner: () => openSheet(views.partnerSheet(store.data)),
  invite: () => {
    if (!store.data.settings.name) { $("my-name").focus(); return; }
    store.data.invited = true; keepScroll(commit); openSheet(views.partnerSheet(store.data)); dispatchEvent(new Event("invited"));
  },
  uninvite: () => { delete store.data.invited; closeSheet(); keepScroll(commit); dispatchEvent(new Event("invited")); },
  disconnect: async () => {
    if (!(await ask(`Disconnect from ${store.data.partner.name}?`, "Your shared weeks end. Your own stay.", "Disconnect", true))) return;
    delete store.data.partner; keepScroll(commit); dispatchEvent(new Event("invited"));
  },
  backup,
  wipe: async () => {
    if (!(await ask("Delete all data?", "All workouts and your own exercises will be removed from this device. Without a backup they are gone.", "Delete all", true))) return;
    store.replaceAll(model.emptyData()); go("start");
  },
};

document.addEventListener("click", (e) => {
  if (e.target === $("sheet")) { // Tippen neben das Blatt, nicht auf seinen Rand
    const { top, left, right } = $("sheet").getBoundingClientRect(), beside = e.clientY < top || e.clientX < left || e.clientX > right;
    if (beside && !$("sheet").classList.contains("tall")) dismiss();
    return;
  }
  const el = e.target.closest("[data-act]");
  if (el && !el.disabled) actions[el.dataset.act](el.dataset);
});
$("sheet").addEventListener("cancel", (e) => { e.preventDefault(); dismiss(); });
$("sheet").addEventListener("close", () => { picker = null; menu = null; freeToast(); });

/* ---------- Reihenfolge ---------- */

initSort((order) => {
  const list = route.page === "plan" ? planById(route.id).items : current().entries;
  list.splice(0, list.length, ...order.map((i) => list[i]));
  if (route.page === "training") delete current().work;
  keepScroll(commit);
  if ($("sheet").open) drawMenu();
});

initSheetSwipe($("sheet"), closeSheet);
initSwipe((item) => (item.id === "resume" ? dropActive() : item.id === "rest-box" ? stopRest() : item.dataset.workout ? dropWorkout(item.dataset.workout) : item.dataset.id ? dropPlan(item.dataset.id) : removeItem(+item.dataset.i)));

/* ---------- Eingaben (data-in) ---------- */

const searchResults = () => { $("results").innerHTML = html`${views.exerciseRows(store.data, filter, views.exerciseRow)}`; };

const inputs = {
  set: (el) => {
    el.dataset.typed = "1";
    const { e, s, key } = el.dataset, entry = current().entries[+e], set = entry.sets[+s], ex = model.exerciseMap(store.data).get(entry.exerciseId);
    if (!el.value.trim() && !set.done) set[key] = null;
    else set[key] = key === "weight" ? parseNum(el.value) : Math.round(parseNum(el.value) * (key === "seconds" ? views.timeUnit(ex) : 1));
    // Wiederholungen eingetragen, Gewicht noch blass: das blasse Gewicht gilt.
    if (key === "reps" && set.reps && set.weight === null) {
      const weight = suggest(current(), entry, set)?.weight;
      if (weight != null) { set.weight = weight; $(`f-${e}-${s}-weight`).value = inputText(weight); }
    }
  },
  restOn: (el) => {
    const w = store.data.active;
    if (el.checked) delete w.restOff; else { w.restOff = true; delete w.rest; }
    keepScroll(commit); drawMenu(); tick();
  },
  menuGoal: (el) => {
    const { item } = menu, ex = model.exerciseMap(store.data).get(item.exerciseId);
    [item.repsMin, item.repsMax] = !el.checked ? [0, 0] : ex?.muscle === "cardio" ? [1200, 1200] : ex?.type === "time" ? [30, 60] : [8, 12];
    keepScroll(commit); drawMenu();
  },
  menuLink: (el) => { model.toggleLink(menuList(), +el.dataset.at); keepScroll(commit); drawMenu(); },
  planName: (el) => { planById(route.id).name = el.value.trim() || "Workout"; },
  workoutName: (el) => { timed(el).name = el.value.trim() || "Workout"; },
  myName: (el) => { store.data.settings.name = el.value.trim(); },
  toggle: (el) => { store.data.settings[el.dataset.key] = el.checked; },
  search: (el) => { filter.q = el.value; searchResults(); },
  pickSearch: (el) => { picker.q = el.value; pickResults(); },
  restore: async (el) => {
    const file = el.files[0]; el.value = "";
    if (!file) return;
    let next;
    try { next = model.normalize(JSON.parse(await file.text())); } catch { toast("This file is not a valid backup."); return; }
    if (await ask("Restore backup?", `It replaces all data on this device and contains ${next.workouts.length} ${next.workouts.length === 1 ? "past workout" : "past workouts"}.`, "Replace", true)) { store.replaceAll(next); go("start"); toast("Backup restored"); }
  },
};
document.addEventListener("input", (e) => { const fn = inputs[e.target.dataset?.in]; if (fn) { fn(e.target); store.saveSoon(); } });
document.addEventListener("focusin", (e) => { if (e.target.matches?.(".set input, .rename")) setTimeout(() => e.target.select(), 0); });
document.addEventListener("focusout", (e) => { if (e.target.dataset?.in === "set") { finishTypedSet(e.target, e.relatedTarget); if (e.target.dataset.key === "weight") checkSoon(); } });
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches?.(".rename")) e.target.blur(); });
document.addEventListener("focusout", (e) => { if (e.target.matches?.(".rename")) e.target.value = timed(e.target)?.name ?? ""; });

/* Uhrzeiten: Das Drehrad des Handys meldet jede Zwischenstellung, deshalb wird nur der Text erneuert und das Feld bleibt stehen. */
const timed = (el) => (store.data.active?.id === el.dataset.id ? store.data.active : workoutById(el.dataset.id));
document.addEventListener("change", ({ target: el }) => {
  const key = el.dataset?.time, w = key && timed(el);
  if (!w || !model.setTime(w, key, el.value)) return;
  store.flush(); tick();
  el.previousElementSibling.textContent = timeOfDay(w[key]);
  if ($("duration")) $("duration").textContent = minutes(w);
});
document.addEventListener("focusout", ({ target: el }) => {
  const key = el.dataset?.time, w = key && timed(el);
  if (!w || el.value === timeOfDay(w[key])) return;
  el.value = timeOfDay(w[key]); toast(key === "startedAt" ? "This start time does not fit." : "This end time does not fit.");
});
document.addEventListener("change", ({ target: el }) => {
  const format = el.dataset?.date, w = format && workoutById(el.dataset.id);
  if (!w || !moveWorkout(store.data, w, el.value)) return;
  store.flush();
  el.previousElementSibling.textContent = dateText(w.startedAt, views.DAY[format]);
  // Heute kann die Uhrzeit mitgerückt sein.
  for (const field of document.querySelectorAll("[data-time]")) { field.value = timeOfDay(w[field.dataset.time]); field.previousElementSibling.textContent = field.value; }
});
document.addEventListener("focusout", ({ target: el }) => {
  const w = el.dataset?.date && workoutById(el.dataset.id);
  if (!w || el.value === dayKey(w.startedAt)) return;
  el.value = dayKey(w.startedAt); toast("This date does not fit.");
});
// Am Computer öffnet erst ein eigener Aufruf die Auswahl, am Handy der Tipp selbst.
document.addEventListener("click", ({ target: el }) => { if ((el.dataset?.time || el.dataset?.date) && matchMedia("(hover: hover)").matches) try { el.showPicker(); } catch { /* Eintippen geht trotzdem */ } });

/* ---------- Start ---------- */

store.load(toast);
// Die Probeversion öffnet immer mit gefüllten Trainings.
if (DEMO && !store.data.workouts.length) store.replaceAll((globalThis.duoSample ?? (await import("./demo.js")).demoData)());
addEventListener("hashchange", navigate);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); wakeLock(); } });
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; if ($("chart")) drawChart(); } });
setInterval(tick, 250);
navigate();

/* ---------- Neue Versionen ---------- */

// Kommt kurz nach dem Öffnen oder Zurückkehren eine neue Version an, zeigt die App sie sofort. Sonst beim nächsten Mal, um nicht zu stören.
let shownAt = performance.now(), resumed = false, outdated = false;
function refresh() {
  const busy = $("sheet").open || document.activeElement?.matches("input, select, textarea") || (resumed && store.data.active);
  if (outdated && !busy && performance.now() - shownAt < 15000) { store.flush(); location.reload(); }
}
// In eingebetteten Seiten ohne Speicher wirft schon der Zugriff auf navigator.serviceWorker.
try {
  const workers = navigator.serviceWorker;
  if (workers.controller) workers.addEventListener("controllerchange", () => { outdated = true; refresh(); });
  workers.register(new URL("../sw.js", import.meta.url)).then((registration) => {
    registration.update().catch(() => {}); // sonst fragen manche Browser erst Sekunden später nach
    // Vom Home-Bildschirm aus läuft die App oft tagelang weiter, ohne neu zu laden.
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState !== "visible") return;
      shownAt = performance.now(); resumed = true; refresh();
      registration.update().catch(() => {});
    });
  }).catch(() => {});
} catch { /* läuft auch ohne */ }

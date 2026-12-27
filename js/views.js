// Alle Ansichten: Funktionen von Daten zu HTML.
import { MUSCLES } from "./exercises.js";
import { allExercises, exerciseMap, isLinked, lastSets, platesPerSide, targets, workSets } from "./model.js";
import * as stats from "./stats.js";
import { TEMPLATES } from "./templates.js";
import { ago, clock, dateText, fmt, html, icon, minutes, plural, sparkline, timeText } from "./ui.js";

const exerciseName = (known, id) => known.get(id)?.name ?? "Gelöschte Übung";

export const setText = (type, s) =>
  type === "time" ? timeText(s.seconds) : s.weight ? `${fmt(s.weight)} × ${fmt(s.reps)}` : `${fmt(s.reps)} Wdh.`;

/** Cardio wird in Minuten eingegeben, andere Zeitübungen in Sekunden. Gespeichert werden immer Sekunden. */
export const timeUnit = (ex) => (ex?.muscle === "cardio" ? 60 : 1);
const range = (from, to) => (to > from ? `${fmt(from)} bis ${fmt(to)}` : fmt(from));
const goal = (item, ex) => `${range(item.repsMin / timeUnit(ex), item.repsMax / timeUnit(ex))} ${ex?.type !== "time" ? "Wdh." : timeUnit(ex) === 60 ? "Min." : "Sek."}`;
const targetText = (item, ex) => [`${item.sets} × ${goal(item, ex)}`, item.restSec && `Pause ${clock(item.restSec)}`].filter(Boolean).join(", ");

/**
 * Das eine Menü für Übungen im Training, im Plan und für die eigenen Vorgaben.
 * m: { title, steps: [[key, Name, Text, darf runter, darf rauf]], link: { name, on } | null, move: { up, down } | null, remove }
 */
export const itemMenu = (m) => html`<div class="head"><h2>${m.title}</h2><button class="round" data-act="closeSheet" aria-label="Schließen">${icon("close")}</button></div>
  <div class="lines">${m.steps.map(([key, name, text, less, more]) => html`<div class="row"><span><b>${name}</b></span><div class="stepper"><button class="round" data-act="menuStep" data-key="${key}" data-d="-1" aria-label="${name} verringern" ${less ? "" : "disabled"}>−</button><output id="m-${key}">${text}</output><button class="round" data-act="menuStep" data-key="${key}" data-d="1" aria-label="${name} erhöhen" ${more ? "" : "disabled"}>+</button></div></div>`)}
    ${m.link && html`<label class="row"><span><b>Supersatz</b><small>mit ${m.link.name}</small></span><input type="checkbox" class="switch" data-in="menuLink" ${m.link.on ? "checked" : ""}></label>`}
    ${m.move && html`<div class="row"><span><b>Reihenfolge</b></span><div class="tools"><button class="round" data-act="menuMove" data-d="-1" aria-label="Nach oben" ${m.move.up ? "" : "disabled"}>${icon("up")}</button><button class="round" data-act="menuMove" data-d="1" aria-label="Nach unten" ${m.move.down ? "" : "disabled"}>${icon("down")}</button></div></div>`}
    ${m.remove && html`<button class="row danger" data-act="menuRemove"><span><b>Entfernen</b></span>${icon("trash")}</button>`}</div>`;

/** Zeilen für Sätze, Ziel, Pause und Aufwärmen eines Planeintrags oder einer Vorgabe. */
export function targetSteps(item, ex) {
  const isTime = ex?.type === "time", unit = timeUnit(ex), show = (n) => (isTime ? `${fmt(n / unit)} ${unit === 60 ? "Min." : "s"}` : fmt(n)), name = isTime ? "Zeit" : "Wiederholungen";
  return [["sets", "Sätze", item.sets, item.sets > 1, item.sets < 20],
    ["repsMin", `${name} von`, show(item.repsMin), item.repsMin > stepOf("repsMin", ex), true], ["repsMax", `${name} bis`, show(item.repsMax), item.repsMax > stepOf("repsMax", ex), true],
    ["restSec", "Pause", item.restSec ? clock(item.restSec) : "aus", item.restSec > 0, item.restSec < 900],
    !isTime && ["warmup", "Aufwärmsätze", item.warmup, item.warmup > 0, item.warmup < 5]].filter(Boolean);
}
/** Schrittweite: Pause 15 Sekunden, Zeitübungen 5 Sekunden, Cardio 1 Minute, sonst 1. */
export const stepOf = (key, ex) => (key === "restSec" ? 15 : key.startsWith("reps") && ex?.type === "time" ? (timeUnit(ex) === 60 ? 60 : 5) : 1);

const top = (title, back, action = "") => html`<header class="top">
  <button class="round" data-act="go" data-to="${back}" aria-label="Zurück">${icon("back")}</button><h1>${title}</h1>${action || html`<span class="round"></span>`}</header>`;

/* ---------- Start ---------- */

/** Ein Satz, der den Stand der Woche zusammenfasst. */
function headline(total, count, goal, streak) {
  if (!total) return "Bereit für dein erstes Training?";
  if (count >= goal) return "Wochenziel geschafft!";
  if (count) return `Noch ${goal - count} bis zum Wochenziel`;
  return streak > 1 ? `Mach die ${streak + 1}. Woche in Folge voll` : "Neue Woche, neuer Start";
}

/** days: { open: { "2026-12": true }, all: auch ältere Monate zeigen } */
export function start(data, demo, days) {
  const now = new Date(), week = stats.weekKey(now), done = stats.finished(data), streak = stats.weekStreak(data, now);
  const byDay = new Map(done.map((w) => [stats.dayKey(w.startedAt), w.id]));
  const count = done.filter((w) => stats.weekKey(w.startedAt) === week).length;
  const [y, m, d] = week.split("-").map(Number);
  const planRow = (act, id, name, hint) => html`<div class="plan"><button class="go" data-act="${act}" data-id="${id}" aria-label="${name} starten"><i>${icon("play")}</i><span><b>${name}</b>${hint && html`<small>${hint}</small>`}</span></button>${id && html`<button class="round" data-act="go" data-to="plan-${id}" aria-label="${name} bearbeiten">${icon("more")}</button>`}</div>`;
  const when = (p) => { const last = done.findLast((w) => w.planId === p.id); return last ? `Zuletzt ${ago(last.startedAt)}` : plural(p.items.length, "Übung", "Übungen"); };
  return html`<section class="body first home">
      <div class="head brand"><h1>Duo</h1><div class="bubbles"><button class="round" data-act="go" data-to="einstellungen" aria-label="Einstellungen">${icon("gear")}</button><button class="round" data-act="calendar" aria-label="Kalender">${icon("calendar")}</button><button class="round" data-act="addPlan" aria-label="Neuer Plan">${icon("plus")}</button></div></div>
      <div class="hero"><h2>${headline(done.length, count, data.settings.weekGoal, streak)}</h2>${streak > 1 && html`<p>${icon("flame")}${streak} Wochen in Folge</p>`}</div>
      <ol class="week" aria-label="Diese Woche">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((name, i) => {
        const key = stats.dayKey(new Date(y, m - 1, d + i)), id = byDay.get(key), today = key === stats.dayKey(now), number = Number(key.slice(8));
        return html`<li class="${id ? "done" : ""} ${today ? "today" : ""}">${id ? html`<button data-act="go" data-to="verlauf-${id}" aria-label="${name} ${number}, Training ansehen">${icon("check")}</button>` : html`<b>${number}</b>`}<span>${name}</span></li>`;
      })}</ol>
      ${data.plans.length ? html`<div class="plans">${data.plans.map((p) => planRow("startPlan", p.id, p.name, when(p)))}${planRow("startFree", "", "Ohne Plan", "")}</div>`
      : html`<div class="stack"><button class="btn primary wide" data-act="startFree">Training starten</button><button class="btn wide" data-act="newPlan">Plan erstellen</button><button class="link quiet center" data-act="templates">Vorlagen ansehen</button></div>`}
      ${highlight(data, now)}
      ${done.length > 0 && html`<div class="months">${monthRows(done, days)}</div>`}
      ${demo && !done.length && html`<button class="link center" data-act="loadDemo">Beispieldaten laden</button>`}
    </section>`;
}

/** Eine Übung mit deutlichem Zuwachs, jeden Tag eine andere aus den besten fünf. */
function highlight(data, now) {
  const best = stats.highlights(data, now), pick = best[Math.floor(now / 864e5) % best.length];
  if (!pick) return "";
  return html`<button class="highlight" data-act="go" data-to="uebung-${pick.id}"><span><small>${exerciseMap(data).get(pick.id).name}</small><b>+${fmt(pick.plus)} kg</b><small>seit ${dateText(pick.since, { day: "numeric", month: "long" })}</small></span>${sparkline(pick.values)}</button>`;
}

/** Monatszeilen mit Anzahl, zum Aufklappen. */
function monthRows(done, { open, all }) {
  const months = new Map();
  for (const w of done.toReversed()) { const key = stats.dayKey(w.startedAt).slice(0, 7); months.set(key, [...(months.get(key) ?? []), w]); }
  const list = [...months];
  return html`${list.slice(0, all ? undefined : 6).map(([key, workouts]) => html`<button class="month" data-act="foldMonth" data-m="${key}" aria-expanded="${!!open[key]}"><span>${dateText(workouts[0].startedAt, { month: "long", year: "numeric" })}</span><span>${workouts.length}×</span></button>
    ${open[key] && html`<div class="lines">${workouts.map((w) => html`<button class="row" data-act="go" data-to="verlauf-${w.id}"><span><b>${w.name}</b><small>${dateText(w.startedAt)}, ${minutes(w)} Min.</small></span>${icon("next")}</button>`)}</div>`}`)}
    ${!all && list.length > 6 && html`<button class="link quiet" data-act="allMonths">Ältere zeigen</button>`}`;
}

/** Kalender eines Monats. back: Monate zurück. */
export function calendar(data, back) {
  const now = new Date(), done = stats.finished(data), [from] = stats.period("month", back, now), y = from.getFullYear(), m = from.getMonth();
  const cal = stats.calendar(data, y, m + 1), blanks = (from.getDay() + 6) % 7, length = new Date(y, m + 1, 0).getDate(), count = Object.values(cal).flat().length;
  return html`${pager("calendarPage", dateText(from, { month: "long", year: "numeric" }), back === 0, from, done)}
    <div class="calendar">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => html`<small>${d}</small>`)}${Array.from({ length: blanks }, () => html`<span></span>`)}${Array.from({ length }, (_, i) => {
      const key = stats.dayKey(new Date(y, m, i + 1)), hit = cal[key];
      return hit ? html`<button data-act="go" data-to="verlauf-${hit.at(-1)}" aria-label="${i + 1}., Training ansehen">${i + 1}</button>` : html`<span class="${key === stats.dayKey(now) ? "today" : ""}">${i + 1}</span>`;
    })}</div><p class="count">${count}×</p>`;
}

const templateRows = () => TEMPLATES.map((t) =>
  html`<button class="row" data-act="templateInfo" data-id="${t.id}"><span><b>${t.name}</b><small>${t.hint}</small></span>${icon("next")}</button>`);
export const templateList = () => html`<h2>Vorlagen</h2><div class="lines">${templateRows()}</div>`;
export const planSources = () => html`<h2>Neuer Plan</h2><div class="lines"><button class="row" data-act="newPlan"><span><b>Eigener Plan</b></span>${icon("next")}</button>${templateRows()}</div>`;

export function templateInfo(data, t) {
  const known = exerciseMap(data);
  return html`<h2>${t.name}</h2><p>${t.hint}</p>
    ${t.plans.map(([name, items]) => html`<h3>${name}</h3><ul class="preview">${items.map(([id, sets, from, to]) => html`<li><span>${exerciseName(known, id)}</span><small>${sets} × ${from} bis ${to}</small></li>`)}</ul>`)}
    <details><summary>Studien dazu</summary><p>${t.why} Belegt sind die einzelnen Bausteine. Dass genau dieser Plan der beste ist, hat keine Studie geprüft.</p>
    <ul class="sources">${t.sources.map(([label, url]) => html`<li><a href="${url}" target="_blank" rel="noopener">${label}</a></li>`)}</ul></details>
    <div class="stack stick"><button class="btn primary" data-act="template" data-id="${t.id}">Pläne hinzufügen</button></div>`;
}

/* ---------- Training ---------- */

const PLATE_HEIGHT = { 25: 34, 20: 34, 15: 30, 10: 26, 5: 20, 2.5: 16, 1.25: 13 };
export function plateStrip(weight, bar) {
  const plates = platesPerSide(weight, bar);
  if (!plates?.length) return "";
  return html`<span class="plates" aria-hidden="true">${plates.map((p) => html`<i class="p${String(p).replace(".", "-")}" style="height:${PLATE_HEIGHT[p]}px"></i>`)}</span><span>${plates.map((p) => fmt(p)).join(" + ")} pro Seite</span>`;
}

export function entryPlates(data, entry, exercise) {
  if (exercise?.equipment !== "Langhantel") return "";
  const set = entry.sets.find((s) => !s.done && s.weight) ?? entry.sets.at(-1);
  return set ? plateStrip(set.weight, data.settings.barWeight) : "";
}

function entryCard(data, known, workout, entry, e, editing) {
  const ex = known.get(entry.exerciseId), type = ex?.type ?? "weight", isTime = type === "time", unit = timeUnit(ex);
  const before = Date.parse(workout.startedAt), last = lastSets(data, entry.exerciseId, before), lastWarm = lastSets(data, entry.exerciseId, before, true);
  const warmups = entry.sets.filter((s) => s.warmup).length;
  const linkedUp = isLinked(workout.entries, e - 1), linked = linkedUp || isLinked(workout.entries, e);
  const field = (s, i, key, label, mode) => html`<input id="f-${e}-${i}-${key}" data-in="set" data-e="${e}" data-s="${i}" data-key="${key}" inputmode="${mode}" autocomplete="off" value="${s[key] || key !== "weight" ? (s[key] || !s.warmup) && fmt(key === "seconds" ? s[key] / unit : s[key]) : ""}" placeholder="${s.warmup ? "frei" : "0"}" aria-label="${label}, Satz ${i + 1}">`;
  const note = data.exerciseNotes[entry.exerciseId];
  const target = entry.repsMin ? `Ziel ${goal(entry, ex)}` : "";
  return html`<article id="e-${e}" class="entry ${linked ? "linked" : ""} ${linkedUp ? "joined" : ""}">${linked && !linkedUp && html`<p class="super">${icon("link")}Supersatz</p>`}
    <div class="head"><button class="title" data-act="go" data-to="uebung-${entry.exerciseId}"><h2>${ex?.name ?? "Gelöschte Übung"}</h2></button>
      <button class="round" data-act="go" data-to="uebung-${entry.exerciseId}" aria-label="Verlauf von ${ex?.name ?? "Übung"}">${icon("trend")}</button><button class="round" data-act="entryMenu" data-e="${e}" aria-label="Optionen für ${ex?.name ?? "Übung"}">${icon("more")}</button></div>
    <p class="aim"><span>${target}</span><button data-act="entryMenu" data-e="${e}">${icon("timer")}${entry.restSec ? `Pause ${clock(entry.restSec)}` : "Ohne Pause"}</button></p>${note && html`<p class="note">${note}</p>`}
    <div class="load" id="load-${e}">${entryPlates(data, entry, ex)}</div>
    <div class="sets ${isTime ? "time" : ""}"><div class="labels"><span>Satz</span><span>Zuletzt</span>${isTime ? html`<span>${unit === 60 ? "Minuten" : "Sekunden"}</span>` : html`<span>${type === "bodyweight" ? "+ kg" : "kg"}</span><span>Wdh.</span>`}<span></span></div>
      ${entry.sets.map((s, i) => html`<div class="set ${s.done ? "done" : ""} ${s.warmup ? "warm" : ""}"><b>${s.warmup ? "W" : i + 1 - warmups}</b><span class="muted">${s.warmup ? "Aufwärmen" : last[i - warmups] ? setText(type, last[i - warmups]) : "neu"}</span>
        ${isTime ? field(s, i, "seconds", unit === 60 ? "Minuten" : "Sekunden", unit === 60 ? "decimal" : "numeric") : [field(s, i, "weight", "Gewicht", "decimal"), field(s, i, "reps", "Wiederholungen", "numeric")]}
        <button class="tick" data-act="tick" data-e="${e}" data-s="${i}" aria-pressed="${s.done}" aria-label="Satz ${i + 1} erledigt">${icon("check")}</button></div>`)}</div>
    ${!editing && isTime && entry.sets.some((s) => !s.done) && html`<button class="btn work" data-act="workStart" data-e="${e}">${icon("timer")}<span>Zeit starten</span></button>`}
    <button class="link" data-act="addSet" data-e="${e}">Satz hinzufügen</button></article>`;
}

export function workout(data, w, editing) {
  const known = exerciseMap(data), sets = w.entries.flatMap((e) => e.sets), done = sets.filter((s) => s.done).length;
  return html`<header class="top live"><button class="round" data-act="go" data-to="${editing ? `verlauf-${w.id}` : "start"}" aria-label="Zurück">${icon("back")}</button>
      <div><h1>${w.name}</h1>${editing ? html`<span>${dateText(w.startedAt)}</span>` : html`<span id="elapsed">${clock((Date.now() - Date.parse(w.startedAt)) / 1000)}</span>`}</div>
      <button class="btn primary" data-act="${editing ? "editDone" : "finish"}">${editing ? "Fertig" : "Beenden"}</button>
      <i class="progress" id="progress" style="width:${sets.length ? (done / sets.length) * 100 : 0}%"></i></header>
    <section class="body">${!w.entries.length && html`<p class="empty">Noch keine Übungen</p>`}
      ${w.entries.map((entry, e) => entryCard(data, known, w, entry, e, editing))}
      <button class="btn wide" data-act="pickForWorkout">Übung hinzufügen</button>
      ${!editing && html`<button class="link quiet center" data-act="discard">Training verwerfen</button>`}</section>`;
}

const RECORD = { topWeight: "Höchstes Gewicht", e1rm: "Geschätztes 1RM", topReps: "Meiste Wiederholungen", topSeconds: "Längste Zeit" };
const recordValue = (metric, v) => (metric === "topReps" ? `${fmt(v)} Wdh.` : metric === "topSeconds" ? timeText(v) : `${fmt(v, metric === "e1rm" ? 1 : 2)} kg`);
const metricsFor = (type) => (type === "time" ? ["topSeconds"] : type === "bodyweight" ? ["topReps"] : ["topWeight"]);

export function history(data, w, fresh, back) {
  const known = exerciseMap(data);
  const sets = w.entries.flatMap(workSets);
  return html`${top(fresh ? "Geschafft" : w.name, back)}
    <section class="body"><p class="lead">${fresh ? `${w.name}, ` : ""}${dateText(w.startedAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      <dl class="figures"><div><dt>Dauer</dt><dd>${minutes(w)} <small>Min.</small></dd></div><div><dt>Sätze</dt><dd>${sets.length}</dd></div><div><dt>Volumen</dt><dd>${fmt(stats.volume(sets), 0)} <small>kg</small></dd></div></dl>
      <h2>Übungen</h2><div class="lines">${w.entries.map((e) => html`<button class="row" data-act="go" data-to="uebung-${e.exerciseId}"><span><b>${exerciseName(known, e.exerciseId)}</b><small>${workSets(e).map((s) => setText(known.get(e.exerciseId)?.type, s)).join(", ") || "Nur aufgewärmt"}</small></span></button>`)}</div>
      ${fresh ? html`<button class="btn primary wide" data-act="go" data-to="start">Fertig</button>` : ""}
      <button class="btn wide" data-act="go" data-to="bearbeiten-${w.id}">Bearbeiten</button>
      <button class="link quiet center" data-act="deleteWorkout" data-id="${w.id}">Training löschen</button></section>`;
}

/* ---------- Plan ---------- */

export function plan(data, p) {
  const known = exerciseMap(data);
  return html`${top("Plan", "start")}
    <section class="body"><label class="field">Name<input id="plan-name" data-in="planName" value="${p.name}" maxlength="40" autocomplete="off"></label>
      ${p.items.length > 0 && html`<div class="items">${p.items.map((item, i) => { const linked = isLinked(p.items, i), linkedUp = isLinked(p.items, i - 1); return html`<button class="row ${linked || linkedUp ? "linked" : ""} ${linkedUp ? "joined" : ""}" data-act="planMenu" data-i="${i}">
        <span>${linked && !linkedUp && html`<small class="super">${icon("link")}Supersatz</small>`}<b>${exerciseName(known, item.exerciseId)}</b><small>${targetText(item, known.get(item.exerciseId))}</small></span>${icon("more")}</button>`; })}</div>`}
      <button class="btn wide" data-act="pickForPlan">Übungen hinzufügen</button>
      ${p.items.length > 0 && html`<button class="btn primary wide" data-act="startPlan" data-id="${p.id}">Training starten</button>`}
      <button class="link quiet center" data-act="deletePlan" data-id="${p.id}">Plan löschen</button></section>`;
}

/* ---------- Übungen ---------- */

export const chips = (active, act) => html`<div class="chips"><button data-act="${act}" data-m="" aria-pressed="${!active}">Alle</button>${Object.entries(MUSCLES).map(([k, name]) =>
  html`<button data-act="${act}" data-m="${k}" aria-pressed="${active === k}">${name}</button>`)}</div>`;

/** Ohne Muskelfilter stehen die häufigsten Übungen oben, mit Filter ist die Liste alphabetisch. */
export function exerciseRows(data, { q = "", muscle = "" }, row) {
  const words = q.toLowerCase().split(/[\s,()-]+/).filter((w) => w && !["auf", "am", "an", "mit", "der", "dem", "im"].includes(w));
  const trends = stats.trends(data), times = (e) => (muscle ? 0 : trends.get(e.id)?.length ?? 0);
  const list = allExercises(data).filter((e) => !e.archived && (!muscle || e.muscle === muscle) && words.every((w) => `${e.name} ${e.equipment} ${MUSCLES[e.muscle]} ${e.alias ?? ""}`.toLowerCase().includes(w)))
    .sort((a, b) => times(b) - times(a) || a.name.localeCompare(b.name, "de"));
  if (!list.length) return html`<p class="empty">Nichts gefunden</p>`;
  return html`<div class="lines">${list.map((e) => row(e, trends.get(e.id)))}</div>`;
}

/** Muskel und Gerät, das Gerät nur, wenn es nicht schon im Namen steht. */
export const exerciseHint = (e) => [MUSCLES[e.muscle], !e.name.includes(e.equipment) && e.equipment].filter(Boolean).join(", ");

/** Zeile mit Miniverlauf, sobald die Übung trainiert wurde. */
export function exerciseRow(e, values, hint = exerciseHint(e)) {
  const last = values?.at(-1), value = last ? (e.type === "time" ? timeText(last) : e.type === "bodyweight" ? `${fmt(last)} Wdh.` : `${fmt(last)} kg`) : "";
  return html`<button class="row" data-act="go" data-to="uebung-${e.id}"><span><b>${e.name}</b><small>${hint}</small></span>${values ? html`<span class="trend">${sparkline(values)}<b>${value}</b></span>` : icon("next")}</button>`;
}

export const exercises = (data, filter) => html`<section class="body first"><div class="head big"><h1>Übungen</h1><button class="round solid" data-act="newExercise" aria-label="Eigene Übung anlegen">${icon("plus")}</button></div>
  <input type="search" id="q" data-in="search" placeholder="Übung oder Gerät suchen" aria-label="Übung suchen" value="${filter.q}" autocomplete="off">
  ${chips(filter.muscle, "filter")}<div id="results">${exerciseRows(data, filter, exerciseRow)}</div></section>`;

export const chartMetrics = (type) =>
  type === "time" ? { topSeconds: "Zeit" } : type === "bodyweight" ? { topReps: "Wdh.", topWeight: "Zusatzgewicht" } : { topWeight: "Gewicht", e1rm: "1RM", volume: "Volumen" };
export const metricText = (metric, v) => (metric === "volume" ? `${fmt(v, 0)} kg` : recordValue(metric, v));

export function exercise(data, ex, metric, back) {
  const past = stats.exerciseHistory(data, ex.id), records = stats.records(data, ex.id), options = chartMetrics(ex.type);
  return html`${top(ex.name, back, ex.custom ? html`<button class="round" data-act="editExercise" data-id="${ex.id}" aria-label="Übung bearbeiten">${icon("edit")}</button>` : "")}
    <section class="body"><p class="lead">${MUSCLES[ex.muscle]}${ex.secondary.length ? `, dazu ${ex.secondary.map((m) => MUSCLES[m]).join(" und ")}` : ""}</p>
      ${past.length ? html`<dl class="figures">${metricsFor(ex.type).filter((m) => records[m]).map((m) => html`<div><dt>${RECORD[m]}</dt><dd>${recordValue(m, records[m].value)}</dd><small>${dateText(records[m].date, { day: "numeric", month: "short", year: "numeric" })}</small></div>`)}</dl>
        <h2>${ex.type === "weight" ? "Gewichtsverlauf" : "Verlauf"}</h2>
        ${Object.keys(options).length > 1 && html`<div class="segments">${Object.entries(options).map(([k, name]) => html`<button data-act="metric" data-m="${k}" aria-pressed="${k === metric}">${name}</button>`)}</div>`}
        <div class="chart" id="chart"></div>`
      : html`<p class="empty">Noch nicht trainiert</p>`}
      <div class="lines"><button class="row" data-act="defaultsMenu"><span><b>Meine Vorgaben</b><small>${targetText(targets(data, ex.id), ex)}</small></span>${icon("more")}</button></div>
      <label class="field">Notiz<textarea id="note" data-in="note" data-id="${ex.id}" rows="2" >${data.exerciseNotes[ex.id] ?? ""}</textarea></label>
      ${past.length > 0 && html`<h2>Bisherige Trainings</h2><div class="lines">${past.toReversed().slice(0, 30).map((p) => html`<button class="row" data-act="go" data-to="verlauf-${p.workoutId}"><span><b>${dateText(p.date)}</b><small>${p.sets.map((s) => setText(ex.type, s)).join(", ")}</small></span>${icon("next")}</button>`)}</div>`}</section>`;
}

/* ---------- Statistik ---------- */

const PERIODS = { week: "Woche", month: "Monat", year: "Jahr" };
const short = (n) => fmt(n, n < 100 ? 1 : 0);
const FIGURES = {
  count: ["Trainings", (s) => fmt(s.count)], minutes: ["Stunden", (s) => short(s.minutes / 60)],
  sets: ["Sätze", (s) => fmt(s.sets)], volume: ["Tonnen", (s) => short(s.volume / 1000)],
};
const periodName = (kind, [from, to]) => {
  if (kind === "year") return String(from.getFullYear());
  if (kind === "month") return dateText(from, { month: "long", year: "numeric" });
  const day = (d) => `${d.getDate()}.${d.getMonth() + 1}.`;
  return `${day(from)} bis ${day(new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1))}`;
};
const periodShort = (kind, [from]) => (kind === "year" ? from.getFullYear() : kind === "month" ? dateText(from, { month: "short" }) : `${from.getDate()}.${from.getMonth() + 1}.`);
/** Blättern in Zeiträumen. from: Beginn des gezeigten, vor das erste Training geht es nicht zurück. */
const pager = (act, label, atEnd, from, done) => html`<div class="pager"><button class="round" data-act="${act}" data-d="1" aria-label="Zurück" ${!done.length || from <= Date.parse(done[0].startedAt) ? "disabled" : ""}>${icon("back")}</button><h2>${label}</h2><button class="round" data-act="${act}" data-d="-1" aria-label="Weiter" ${atEnd ? "disabled" : ""}>${icon("next")}</button></div>`;

/** Zuwachs im Zeitraum gegenüber dem letzten Mal davor, zum Beispiel "+2,5 kg". */
function gain(data, ex, range) {
  const key = ex.type === "time" ? "topSeconds" : ex.type === "bodyweight" ? "topReps" : "topWeight", plus = stats.gain(data, ex.id, key, range);
  return plus > 0 && `+${ex.type === "time" ? timeText(plus) : ex.type === "bodyweight" ? `${fmt(plus)} Wdh.` : `${fmt(plus)} kg`}`;
}

/** state: { kind, offset (gewählter Zeitraum), metric (was die Balken zeigen) } */
export function statistics(data, { kind, offset, metric }) {
  const now = new Date(), known = exerciseMap(data), done = stats.finished(data), title = html`<div class="head big"><h1>Statistik</h1></div>`;
  if (!done.length) return html`<section class="body first">${title}<p class="empty">Noch keine Trainings</p></section>`;
  const SHOWN = 6, first = offset - (offset % SHOWN);
  const columns = Array.from({ length: SHOWN }, (_, i) => first + SHOWN - 1 - i).map((n) => ({ n, range: stats.period(kind, n, now) })).map((c) => ({ ...c, sum: stats.summary(data, c.range) }));
  const chosen = columns.find((c) => c.n === offset), sum = chosen.sum, before = stats.summary(data, stats.period(kind, offset + 1, now));
  const most = Math.max(...columns.map((c) => c.sum[metric])) || 1, text = FIGURES[metric][1];
  const muscles = Object.entries(MUSCLES).filter(([k]) => k !== "cardio").map(([k, name]) => [name, sum.muscles[k] ?? 0]).sort((a, b) => b[1] - a[1]), top = muscles[0][1] || 1;
  const trends = stats.trends(data);
  return html`<section class="body first">${title}
    <div class="segments">${Object.entries(PERIODS).map(([k, name]) => html`<button data-act="statKind" data-m="${k}" aria-pressed="${k === kind}">${name}</button>`)}</div>
    ${pager("statPage", periodName(kind, chosen.range), offset === 0, chosen.range[0], done)}
    <div class="tiles">${Object.entries(FIGURES).map(([k, [name, show]]) => html`<button data-act="statMetric" data-m="${k}" aria-pressed="${k === metric}"><small>${name}</small><b>${show(sum)}</b><small>zuvor ${show(before)}</small></button>`)}</div>
    <div class="columns">${columns.map((c) => html`<button data-act="statPick" data-n="${c.n}" aria-pressed="${c.n === offset}" aria-label="${periodName(kind, c.range)}, ${text(c.sum)} ${FIGURES[metric][0]}"><b>${c.sum[metric] ? text(c.sum) : ""}</b><i style="height:${(c.sum[metric] / most) * 120}px"></i><small>${periodShort(kind, c.range)}</small></button>`)}</div>
    ${sum.count > 0 && html`<h2>Fortschritt</h2><div class="lines">${sum.exercises.slice(0, 5).filter(([id]) => known.has(id)).map(([id, n]) => exerciseRow(known.get(id), trends.get(id), [`${n}×`, gain(data, known.get(id), chosen.range)].filter(Boolean).join(", ")))}</div>
    <h2>Sätze pro Muskel</h2>
    <div class="bars">${muscles.map(([name, n]) => html`<div><span>${name}</span><div><i style="width:${(n / top) * 100}%"></i></div><b>${fmt(n)}</b></div>`)}</div>`}</section>`;
}

/* ---------- Einstellungen ---------- */

export function settings(data, persistent) {
  const s = data.settings;
  const stepper = (key, label, unit, step, min, max) => html`<div class="row"><span><b>${label}</b></span><div class="stepper"><button class="round" data-act="step" data-key="${key}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="${label} verringern">−</button><output>${fmt(s[key])}${unit}</output><button class="round" data-act="step" data-key="${key}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="${label} erhöhen">+</button></div></div>`;
  return html`${top("Einstellungen", "start")}<section class="body">
    <div class="lines">${stepper("weekGoal", "Trainings pro Woche", "", 1, 1, 7)}${stepper("barWeight", "Gewicht der Stange", " kg", 2.5, 5, 25)}
      <label class="row"><span><b>Pause startet nach Eingabe</b></span><input type="checkbox" class="switch" id="autoRest" data-in="toggle" data-key="autoRest" ${s.autoRest ? "checked" : ""}></label>
      <label class="row"><span><b>Ton am Pausenende</b></span><input type="checkbox" class="switch" id="sound" data-in="toggle" data-key="sound" ${s.sound ? "checked" : ""}></label></div>
    <h2>Vorgaben für neue Übungen</h2>
    <div class="lines">${stepper("sets", "Sätze", "", 1, 1, 10)}${stepper("repsMin", "Wiederholungen von", "", 1, 1, 50)}${stepper("repsMax", "Wiederholungen bis", "", 1, 1, 50)}${stepper("restSec", "Pause", " s", 15, 0, 600)}</div>
    <h2>Backup</h2><p class="muted">Deine Daten liegen nur auf diesem Gerät. ${s.lastBackup ? `Letztes Backup ${ago(s.lastBackup)}.` : "Noch kein Backup gesichert."}</p>
    ${!persistent && html`<p class="note">Dieser Browser speichert gerade nichts dauerhaft.</p>`}
    <div class="stack"><button class="btn primary" data-act="backup">Backup sichern</button><label class="btn">Backup einspielen<input type="file" id="restore" data-in="restore" accept=".json,application/json" hidden></label></div>
    <button class="link quiet center" data-act="wipe">Alle Daten löschen</button></section>`;
}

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

/** Eingabefelder für Sätze, Ziel, Pause und Timer. `where`: "plan" oder "defaults". */
export function targetFields(where, i, item, ex) {
  const isTime = ex?.type === "time", unit = timeUnit(ex), short = unit === 60 ? "Min." : "Sek.";
  const field = (key, label, per = 1) => html`<label>${label}<input id="t-${i}-${key}" data-in="target" data-where="${where}" data-i="${i}" data-key="${key}" data-per="${per}" inputmode="${per === 60 ? "decimal" : "numeric"}" autocomplete="off" placeholder="aus" value="${item[key] ? fmt(item[key] / per) : ""}"></label>`;
  return html`<div class="quad ${isTime ? "" : "five"}">${field("sets", "Sätze")}${field("repsMin", isTime ? short : "Wdh.", unit)}${field("repsMax", "bis", unit)}${field("restSec", "Pause s")}${!isTime && field("warmup", "Aufw.")}</div>`;
}

const top = (title, back, action = "") => html`<header class="top">
  <button class="round" data-act="go" data-to="${back}" aria-label="Zurück">${icon("back")}</button><h1>${title}</h1>${action || html`<span class="round"></span>`}</header>`;

/* ---------- Start ---------- */

export function start(data, demo) {
  const now = new Date(), week = stats.weekKey(now), known = exerciseMap(data);
  const done = stats.finished(data), goal = data.settings.weekGoal, streak = stats.weekStreak(data, now);
  const byDay = new Map(done.map((w) => [stats.dayKey(w.startedAt), w.id]));
  const count = done.filter((w) => stats.weekKey(w.startedAt) === week).length;
  const [y, m, d] = week.split("-").map(Number);
  const names = (p) => p.items.map((i) => exerciseName(known, i.exerciseId).replace(/ \(.*/, "")).join(", ") || "Noch keine Übungen";
  return html`<section class="body first home">
      <div class="head brand"><h1>Duo</h1><button class="round" data-act="go" data-to="einstellungen" aria-label="Einstellungen">${icon("gear")}</button></div>
      <ol class="week" aria-label="Diese Woche">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((name, i) => {
        const key = stats.dayKey(new Date(y, m - 1, d + i)), id = byDay.get(key), today = key === stats.dayKey(now), number = Number(key.slice(8));
        return html`<li class="${id ? "done" : ""} ${today ? "today" : ""}">${id ? html`<button data-act="go" data-to="verlauf-${id}" aria-label="${name} ${number}, Training ansehen">${number}</button>` : html`<b>${number}</b>`}<span>${name}</span></li>`;
      })}</ol>
      <p class="goal"><span>${count >= goal ? "Wochenziel erreicht" : `${count} von ${goal} Trainings diese Woche`}</span>${streak > 1 && html`<span class="muted">${streak} Wochen in Folge</span>`}</p>
      ${!data.active && html`<button class="btn primary wide" data-act="begin">Training starten</button>`}
      <div class="head"><h2>Meine Pläne</h2><button class="round" data-act="${data.plans.length ? "addPlan" : "newPlan"}" aria-label="Neuer Plan">${icon("plus")}</button></div>
      ${data.plans.length ? html`<div class="lines">${data.plans.map((p) => html`<button class="row plan" data-act="go" data-to="plan-${p.id}"><span><b>${p.name}</b><small>${names(p)}</small></span>${icon("next")}</button>`)}</div>`
      : html`<p class="muted">Noch keine Pläne. Stell dir einen eigenen zusammen oder trainiere einfach ohne Plan.</p><button class="btn wide" data-act="newPlan">Plan erstellen</button>`}
      ${!data.plans.length && html`<button class="link quiet center" data-act="templates">Vorlagen ansehen</button>`}
      ${demo && !done.length && html`<p class="note">Vorschau: So sieht Duo beim ersten Öffnen aus. <button class="link" data-act="loadDemo">Beispieldaten laden</button></p>`}
    </section>`;
}

/** Auswahl nach „Training starten“. */
export const chooser = (data) => html`<h2>Was trainierst du?</h2><div class="lines">${data.plans.map((p) => {
  const last = stats.finished(data).findLast((w) => w.planId === p.id);
  return html`<button class="row" data-act="startPlan" data-id="${p.id}"><span><b>${p.name}</b><small>${last ? `Zuletzt ${ago(last.startedAt)}` : "Noch nicht trainiert"}</small></span>${icon("next")}</button>`;
})}<button class="row" data-act="startFree"><span><b>Ohne Plan</b><small>Übungen unterwegs wählen</small></span>${icon("next")}</button></div>`;

const templateRows = () => TEMPLATES.map((t) =>
  html`<button class="row" data-act="templateInfo" data-id="${t.id}"><span><b>${t.name}</b><small>${t.hint}</small></span>${icon("next")}</button>`);
export const templateList = () => html`<h2>Vorlagen</h2><p>Ausgangspunkte für Muskelaufbau. Alles lässt sich danach ändern.</p><div class="lines">${templateRows()}</div>`;
export const planSources = () => html`<h2>Neuer Plan</h2><div class="lines"><button class="row" data-act="newPlan"><span><b>Eigener Plan</b><small>Übungen selbst zusammenstellen</small></span>${icon("next")}</button>${templateRows()}</div>`;

export function templateInfo(data, t) {
  const known = exerciseMap(data);
  return html`<h2>${t.name}</h2><p>${t.hint}</p>
    ${t.plans.map(([name, items]) => html`<h3>${name}</h3><ul class="preview">${items.map(([id, sets, from, to]) => html`<li><span>${exerciseName(known, id)}</span><small>${sets} × ${from} bis ${to}</small></li>`)}</ul>`)}
    <h3>Warum so</h3><p>${t.why} Belegt sind die einzelnen Bausteine. Dass genau dieser Plan der beste ist, hat keine Studie geprüft.</p>
    <ul class="sources">${t.sources.map(([label, url]) => html`<li><a href="${url}" target="_blank" rel="noopener">${label}</a></li>`)}</ul>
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
  const target = entry.repsMin ? `Ziel ${range(entry.repsMin / unit, entry.repsMax / unit)} ${unit === 60 ? "Minuten" : isTime ? "Sekunden" : "Wdh."}` : "";
  return html`<article id="e-${e}" class="entry ${linked ? "linked" : ""} ${linkedUp ? "joined" : ""}">${linked && !linkedUp && html`<p class="super">${icon("link")}Supersatz, Pause erst nach jeder Runde</p>`}
    <div class="head"><button class="title" data-act="go" data-to="uebung-${entry.exerciseId}"><h2>${ex?.name ?? "Gelöschte Übung"}</h2></button>
      <button class="round" data-act="go" data-to="uebung-${entry.exerciseId}" aria-label="Verlauf von ${ex?.name ?? "Übung"}">${icon("trend")}</button><button class="round" data-act="entryMenu" data-e="${e}" aria-label="Optionen für ${ex?.name ?? "Übung"}">${icon("more")}</button></div>
    <p class="aim"><span>${target}</span><button data-act="entryMenu" data-e="${e}">${icon("timer")}${entry.restSec ? `Pause ${clock(entry.restSec)}` : "Ohne Pause"}</button></p>${note && html`<p class="note">${note}</p>`}
    <div class="load" id="load-${e}">${entryPlates(data, entry, ex)}</div>
    <div class="sets ${isTime ? "time" : ""}"><div class="labels"><span>Satz</span><span>Zuletzt</span>${isTime ? html`<span>${unit === 60 ? "Minuten" : "Sekunden"}</span>` : html`<span>${type === "bodyweight" ? "+ kg" : "kg"}</span><span>Wdh.</span>`}<span></span></div>
      ${entry.sets.map((s, i) => html`<div class="set ${s.done ? "done" : ""} ${s.warmup ? "warm" : ""}"><b>${s.warmup ? "W" : i + 1 - warmups}</b><span class="muted">${s.warmup ? "Aufwärmen" : last[i - warmups] ? setText(type, last[i - warmups]) : "neu"}</span>
        ${isTime ? field(s, i, "seconds", unit === 60 ? "Minuten" : "Sekunden", unit === 60 ? "decimal" : "numeric") : [field(s, i, "weight", "Gewicht", "decimal"), field(s, i, "reps", "Wiederholungen", "numeric")]}
        <button class="tick" data-act="tick" data-e="${e}" data-s="${i}" aria-pressed="${s.done}" aria-label="Satz ${i + 1} erledigt">${icon("check")}</button></div>`)}</div>
    ${!editing && isTime && entry.sets.some((s) => !s.done) && html`<button class="btn work" data-act="workStart" data-e="${e}">${icon("timer")}<span>Zeit starten</span></button>`}
    <div class="pair"><button class="link" data-act="addSet" data-e="${e}">Satz hinzufügen</button><button class="link quiet" data-act="addWarmup" data-e="${e}">Aufwärmsatz</button>${entry.sets.length > 1 && html`<button class="link quiet" data-act="dropSet" data-e="${e}">Löschen</button>`}</div></article>`;
}

export function workout(data, w, editing) {
  const known = exerciseMap(data), sets = w.entries.flatMap((e) => e.sets), done = sets.filter((s) => s.done).length;
  return html`<header class="top live"><button class="round" data-act="go" data-to="${editing ? `verlauf-${w.id}` : "start"}" aria-label="Zurück">${icon("back")}</button>
      <div><h1>${w.name}</h1>${editing ? html`<span>${dateText(w.startedAt)}</span>` : html`<span id="elapsed">${clock((Date.now() - Date.parse(w.startedAt)) / 1000)}</span>`}</div>
      <button class="btn primary" data-act="${editing ? "editDone" : "finish"}">${editing ? "Fertig" : "Beenden"}</button>
      <i class="progress" id="progress" style="width:${sets.length ? (done / sets.length) * 100 : 0}%"></i></header>
    <section class="body">${!w.entries.length && html`<p class="empty">Füge deine erste Übung hinzu und leg los.</p>`}
      ${w.entries.map((entry, e) => entryCard(data, known, w, entry, e, editing))}
      <button class="btn wide" data-act="pickForWorkout">Übung hinzufügen</button>
      ${!editing && html`<button class="link quiet center" data-act="discard">Training verwerfen</button>`}</section>`;
}

const RECORD = { topWeight: "Höchstes Gewicht", e1rm: "Geschätztes 1RM", topReps: "Meiste Wiederholungen", topSeconds: "Längste Zeit" };
const recordValue = (metric, v) => (metric === "topReps" ? `${fmt(v)} Wdh.` : metric === "topSeconds" ? timeText(v) : `${fmt(v, metric === "e1rm" ? 1 : 2)} kg`);
const metricsFor = (type) => (type === "time" ? ["topSeconds"] : type === "bodyweight" ? ["topReps"] : ["topWeight"]);

export function history(data, w, fresh) {
  const known = exerciseMap(data);
  const sets = w.entries.flatMap(workSets);
  return html`${top(fresh ? "Geschafft" : w.name, fresh ? "start" : "statistik")}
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
      ${p.items.map((item, i) => html`<article class="entry ${isLinked(p.items, i) || isLinked(p.items, i - 1) ? "linked" : ""} ${isLinked(p.items, i - 1) ? "joined" : ""}">
        <div class="head"><h2>${exerciseName(known, item.exerciseId)}</h2><div class="tools">
          <button class="round" data-act="planMove" data-i="${i}" data-d="-1" aria-label="Nach oben" ${i === 0 ? "disabled" : ""}>${icon("up")}</button>
          <button class="round" data-act="planMove" data-i="${i}" data-d="1" aria-label="Nach unten" ${i === p.items.length - 1 ? "disabled" : ""}>${icon("down")}</button>
          <button class="round" data-act="planRemove" data-i="${i}" aria-label="Entfernen">${icon("close")}</button></div></div>
        ${targetFields("plan", i, item, known.get(item.exerciseId))}</article>${i < p.items.length - 1 && html`<button class="link join ${isLinked(p.items, i) ? "on" : "quiet"}" data-act="planLink" data-i="${i}">${icon("link")}${isLinked(p.items, i) ? "Supersatz trennen" : "Als Supersatz verbinden"}</button>`}`)}
      ${p.items.length > 0 ? html`<p class="muted">Die Pause läuft im Training als Timer, in Sekunden. Aufw. ist die Anzahl der Aufwärmsätze.</p>` : html`<p class="empty">Wähle die Übungen für diesen Plan aus.</p>`}
      <button class="btn wide" data-act="pickForPlan">Übungen hinzufügen</button>
      ${p.items.length > 0 && html`<button class="btn primary wide" data-act="startPlan" data-id="${p.id}">Training starten</button>`}
      <button class="link quiet center" data-act="deletePlan" data-id="${p.id}">Plan löschen</button></section>`;
}

/* ---------- Übungen ---------- */

export const chips = (active, act) => html`<div class="chips"><button data-act="${act}" data-m="" aria-pressed="${!active}">Alle</button>${Object.entries(MUSCLES).map(([k, name]) =>
  html`<button data-act="${act}" data-m="${k}" aria-pressed="${active === k}">${name}</button>`)}</div>`;

export function exerciseRows(data, { q = "", muscle = "" }, row) {
  const words = q.toLowerCase().split(/[\s,()-]+/).filter((w) => w && !["auf", "am", "an", "mit", "der", "dem", "im"].includes(w));
  const list = allExercises(data).filter((e) => !e.archived && (!muscle || e.muscle === muscle) && words.every((w) => `${e.name} ${e.equipment} ${MUSCLES[e.muscle]} ${e.alias ?? ""}`.toLowerCase().includes(w)));
  if (!list.length) return html`<p class="empty">Nichts gefunden. Du kannst die Übung selbst anlegen.</p>`;
  return Object.entries(MUSCLES).map(([k, name]) => {
    const group = list.filter((e) => e.muscle === k).sort((a, b) => a.name.localeCompare(b.name, "de"));
    return group.length > 0 && html`<h2>${name}</h2><div class="lines">${group.map(row)}</div>`;
  });
}

/** Zeile der Übungsliste, mit Miniverlauf sobald trainiert. */
export function exerciseRow(data) {
  const trends = stats.trends(data);
  return (e) => {
    const values = trends.get(e.id), last = values?.at(-1);
    const value = last ? (e.type === "time" ? timeText(last) : e.type === "bodyweight" ? `${fmt(last)} Wdh.` : `${fmt(last)} kg`) : "";
    return html`<button class="row" data-act="go" data-to="uebung-${e.id}"><span><b>${e.name}</b><small>${e.equipment || "Eigene Übung"}</small></span>${values ? html`<span class="trend">${sparkline(values)}<b>${value}</b></span>` : icon("next")}</button>`;
  };
}

export const exercises = (data, filter) => html`<section class="body first"><div class="head big"><h1>Übungen</h1><button class="round solid" data-act="newExercise" aria-label="Eigene Übung anlegen">${icon("plus")}</button></div>
  <input type="search" id="q" data-in="search" placeholder="Übung oder Gerät suchen" aria-label="Übung suchen" value="${filter.q}" autocomplete="off">
  ${chips(filter.muscle, "filter")}<div id="results">${exerciseRows(data, filter, exerciseRow(data))}</div></section>`;

export const chartMetrics = (type) =>
  type === "time" ? { topSeconds: "Zeit" } : type === "bodyweight" ? { topReps: "Wdh.", topWeight: "Zusatzgewicht" } : { topWeight: "Gewicht", e1rm: "1RM", volume: "Volumen" };
export const metricText = (metric, v) => (metric === "volume" ? `${fmt(v, 0)} kg` : recordValue(metric, v));

export function exercise(data, ex, metric, back) {
  const past = stats.exerciseHistory(data, ex.id), records = stats.records(data, ex.id), options = chartMetrics(ex.type);
  return html`${top(ex.name, back, ex.custom ? html`<button class="round" data-act="editExercise" data-id="${ex.id}" aria-label="Übung bearbeiten">${icon("more")}</button>` : "")}
    <section class="body"><p class="lead">${MUSCLES[ex.muscle]}${ex.secondary.length ? `, dazu ${ex.secondary.map((m) => MUSCLES[m]).join(" und ")}` : ""}</p>
      ${past.length ? html`<dl class="figures">${metricsFor(ex.type).filter((m) => records[m]).map((m) => html`<div><dt>${RECORD[m]}</dt><dd>${recordValue(m, records[m].value)}</dd><small>${dateText(records[m].date, { day: "numeric", month: "short", year: "numeric" })}</small></div>`)}</dl>
        <h2>${ex.type === "weight" ? "Gewichtsverlauf" : "Verlauf"}</h2>
        ${Object.keys(options).length > 1 && html`<div class="segments">${Object.entries(options).map(([k, name]) => html`<button data-act="metric" data-m="${k}" aria-pressed="${k === metric}">${name}</button>`)}</div>`}
        <div class="chart" id="chart"></div>`
      : html`<p class="empty">Sobald du diese Übung trainiert hast, siehst du hier Verlauf und Höchstwert.</p>`}
      <h2>Meine Vorgaben</h2>${targetFields("defaults", 0, targets(data, ex.id), ex)}
      <p class="muted">Gilt, sobald du die Übung neu zu einem Plan oder Training hinzufügst. In jedem Plan kannst du davon abweichen.</p>
      <label class="field">Notiz<textarea id="note" data-in="note" data-id="${ex.id}" rows="2" placeholder="Zum Beispiel Sitzhöhe 4, enger Griff">${data.exerciseNotes[ex.id] ?? ""}</textarea></label>
      ${past.length > 0 && html`<h2>Bisherige Trainings</h2><div class="lines">${past.toReversed().slice(0, 30).map((p) => html`<button class="row" data-act="go" data-to="verlauf-${p.workoutId}"><span><b>${dateText(p.date)}</b><small>${p.sets.map((s) => setText(ex.type, s)).join(", ")}</small></span>${icon("next")}</button>`)}</div>`}</section>`;
}

/* ---------- Statistik ---------- */

const monthDate = (key) => new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1);

export function statistics(data, state) {
  const now = new Date(), known = exerciseMap(data), done = stats.finished(data);
  if (!done.length) return html`<section class="body first"><div class="head big"><h1>Statistik</h1></div><p class="empty">Nach deinem ersten Training siehst du hier, wie oft du pro Monat trainierst, dazu alle Trainings und Muskelgruppen.</p></section>`;
  const counts = stats.monthlyCounts(data, 6, now), most = Math.max(1, ...counts.map((c) => c.count));
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - state.week * 7, 12);
  const sets = stats.weeklyMuscleSets(data, day), max = Math.max(10, ...Object.values(sets));
  const month = new Date(now.getFullYear(), now.getMonth() - state.month, 1), y = month.getFullYear(), m = month.getMonth();
  const cal = stats.calendar(data, y, m + 1), blanks = (month.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const pager = (key, label) => html`<div class="pager"><button class="round" data-act="page" data-key="${key}" data-d="1" aria-label="Zurück">${icon("back")}</button><span>${label}</span><button class="round" data-act="page" data-key="${key}" data-d="-1" aria-label="Weiter" ${state[key] === 0 ? "disabled" : ""}>${icon("next")}</button></div>`;
  const monday = stats.weekKey(day).split("-").map(Number);
  return html`<section class="body first"><div class="head big"><h1>Statistik</h1></div>
    <dl class="profile"><div><dd>${counts.at(-1).count}</dd><dt>diesen Monat</dt></div><div><dd>${done.length}</dd><dt>insgesamt</dt></div><div><dd>${stats.weekStreak(data, now)}</dd><dt>Wochen in Folge</dt></div></dl>
    <h2>Trainings pro Monat</h2>
    <div class="columns">${counts.map((c) => html`<div><b>${c.count}</b><i style="height:${(c.count / most) * 110}px"></i><small>${dateText(monthDate(c.month), { month: "short" })}</small></div>`)}</div>
    <h2>Alle Trainings</h2>
    <div class="months">${stats.months(data).map(({ month: key, workouts }, i) => { const open = state.open[key] ?? i < 2; return html`<section>
      <button class="month" data-act="toggleMonth" data-m="${key}" aria-expanded="${open}"><h3>${dateText(monthDate(key), { month: "long", year: "numeric" })}</h3><span>${plural(workouts.length, "Training", "Trainings")}</span>${icon("next")}</button>
      ${open && html`<div class="lines">${workouts.map((w) => html`<button class="row" data-act="go" data-to="verlauf-${w.id}"><span><b>${w.name}</b><small>${dateText(w.startedAt)}, ${minutes(w)} Min., ${plural(w.entries.reduce((n, e) => n + workSets(e).length, 0), "Satz", "Sätze")}</small></span>${icon("next")}</button>`)}</div>`}</section>`; })}</div>
    <div class="head"><h2>Kalender</h2>${pager("month", dateText(month, { month: "short", year: "numeric" }))}</div>
    <div class="calendar">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => html`<small>${d}</small>`)}${Array.from({ length: blanks }, () => html`<span></span>`)}${Array.from({ length: days }, (_, i) => {
      const key = stats.dayKey(new Date(y, m, i + 1)), hit = cal[key];
      return hit ? html`<button data-act="go" data-to="verlauf-${hit.at(-1)}" aria-label="${i + 1}., Training ansehen">${i + 1}</button>` : html`<span class="${key === stats.dayKey(now) ? "today" : ""}">${i + 1}</span>`;
    })}</div>
    <div class="head"><h2>Sätze pro Muskel</h2>${pager("week", state.week === 0 ? "Diese Woche" : `ab ${monday[2]}.${monday[1]}.`)}</div>
    <div class="bars">${Object.entries(MUSCLES).filter(([k]) => k !== "cardio").map(([k, name]) => html`<div><span>${name}</span><div><i style="width:${((sets[k] ?? 0) / max) * 100}%"></i></div><b>${fmt(sets[k] ?? 0)}</b></div>`)}</div>
    <p class="muted">Mittrainierte Muskeln zählen als halber Satz, Aufwärmsätze gar nicht.</p></section>`;
}

/* ---------- Einstellungen ---------- */

export function settings(data, persistent) {
  const s = data.settings;
  const stepper = (key, label, unit, step, min, max) => html`<div class="row"><span><b>${label}</b></span><div class="stepper"><button class="round" data-act="step" data-key="${key}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="${label} verringern">−</button><output>${fmt(s[key])}${unit}</output><button class="round" data-act="step" data-key="${key}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="${label} erhöhen">+</button></div></div>`;
  return html`${top("Einstellungen", "start")}<section class="body">
    <div class="lines">${stepper("weekGoal", "Trainings pro Woche", "", 1, 1, 7)}${stepper("barWeight", "Gewicht der Stange", " kg", 2.5, 5, 25)}
      <label class="row"><span><b>Pause startet von selbst</b><small>Sobald Gewicht und Wiederholungen eingetragen sind</small></span><input type="checkbox" class="switch" id="autoRest" data-in="toggle" data-key="autoRest" ${s.autoRest ? "checked" : ""}></label>
      <label class="row"><span><b>Ton am Pausenende</b><small>Nur solange die App geöffnet ist</small></span><input type="checkbox" class="switch" id="sound" data-in="toggle" data-key="sound" ${s.sound ? "checked" : ""}></label></div>
    <h2>Vorgaben für neue Übungen</h2><p class="muted">Für einzelne Übungen kannst du eigene Werte festlegen, unter Übungen oder direkt im Plan.</p>
    <div class="lines">${stepper("sets", "Sätze", "", 1, 1, 10)}${stepper("repsMin", "Wiederholungen von", "", 1, 1, 50)}${stepper("repsMax", "Wiederholungen bis", "", 1, 1, 50)}${stepper("restSec", "Pause", " s", 15, 0, 600)}</div>
    <h2>Backup</h2><p class="muted">Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig, zum Beispiel in iCloud Drive. ${s.lastBackup ? `Letztes Backup ${ago(s.lastBackup)}.` : "Noch kein Backup gesichert."}</p>
    ${!persistent && html`<p class="note">Dieser Browser speichert gerade nichts dauerhaft.</p>`}
    <div class="stack"><button class="btn primary" data-act="backup">Backup sichern</button><label class="btn">Backup einspielen<input type="file" id="restore" data-in="restore" accept=".json,application/json" hidden></label></div>
    <button class="link quiet center" data-act="wipe">Alle Daten löschen</button></section>`;
}

// Alle Ansichten: Funktionen von Daten zu HTML.
import { MUSCLES } from "./exercises.js";
import { allExercises, exerciseMap, lastSets, platesPerSide } from "./model.js";
import * as stats from "./stats.js";
import { TEMPLATES } from "./templates.js";
import { ago, clock, dateText, fmt, html, icon, minutes, plural } from "./ui.js";

const exerciseName = (known, id) => known.get(id)?.name ?? "Gelöschte Übung";

export const setText = (type, s) =>
  type === "time" ? `${fmt(s.seconds)} s` : s.weight ? `${fmt(s.weight)} × ${fmt(s.reps)}` : `${fmt(s.reps)} Wdh.`;

const top = (title, back, action = "") => html`<header class="top">
  <button class="round" data-act="go" data-to="${back}" aria-label="Zurück">${icon("back")}</button><h1>${title}</h1>${action || html`<span class="round"></span>`}</header>`;

/* ---------- Start ---------- */

// Jedes Training der Woche legt eine Scheibe auf jede Seite der Stange.
function barbell(count, goal) {
  const slots = Math.max(count, goal, 1), shown = Math.min(slots, 7), w = shown > 5 ? 13 : 17;
  const plate = (i, side) => {
    const x = side < 0 ? 128 - (i + 1) * (w + 3) : 232 + i * (w + 3) + 3, h = 116 - i * (shown > 5 ? 9 : 12);
    return html`<rect class="${i < count ? "plate" : "ghost"}" style="--i:${i};--from:${side * 60}px" x="${x}" y="${70 - h / 2}" width="${w}" height="${h}" rx="4"/>`;
  };
  return html`<svg class="barbell" viewBox="0 0 360 140" role="img" aria-label="${count} von ${goal} Trainings diese Woche">
    <rect class="steel" x="0" y="66" width="360" height="8" rx="4"/><rect class="sleeve" x="0" y="63" width="128" height="14" rx="3"/><rect class="sleeve" x="232" y="63" width="128" height="14" rx="3"/>
    <rect class="collar" x="128" y="56" width="8" height="28" rx="2"/><rect class="collar" x="224" y="56" width="8" height="28" rx="2"/>
    ${Array.from({ length: shown }, (_, i) => [plate(i, -1), plate(i, 1)])}</svg>`;
}

export function start(data) {
  const now = new Date(), week = stats.weekKey(now), known = exerciseMap(data);
  const done = stats.finished(data), count = done.filter((w) => stats.weekKey(w.startedAt) === week).length;
  const goal = data.settings.weekGoal, left = goal - count, streak = stats.weekStreak(data, now);
  const trained = new Set(done.map((w) => stats.dayKey(w.startedAt)));
  const [y, m, d] = week.split("-").map(Number);
  const lastOf = (id) => done.findLast((w) => w.planId === id);
  // Vorschlag: der Plan, der am längsten nicht dran war.
  const next = data.plans.length > 1 && done.length ? [...data.plans].sort((a, b) => Date.parse(lastOf(a.id)?.startedAt ?? 0) - Date.parse(lastOf(b.id)?.startedAt ?? 0))[0].id : null;
  return html`<section class="hero">
      <div class="hero-top"><span>${dateText(now, { weekday: "long", day: "numeric", month: "long" })}</span>
        <button class="round" data-act="go" data-to="einstellungen" aria-label="Einstellungen">${icon("gear")}</button></div>
      <h1>${count === 0 ? "Die Stange ist noch leer" : left > 0 ? `Noch ${left} bis zum Wochenziel` : "Wochenziel geschafft"}</h1>
      ${barbell(count, goal)}
      <ol class="week">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((name, i) => {
        const key = stats.dayKey(new Date(y, m - 1, d + i));
        return html`<li class="${trained.has(key) ? "done" : ""} ${key === stats.dayKey(now) ? "today" : ""}"><span>${name}</span><b>${Number(key.slice(8))}</b></li>`;
      })}</ol>
      ${streak > 1 && html`<p>${streak} Wochen in Folge trainiert</p>`}
    </section>
    <section class="body">
      ${data.plans.length ? html`<div class="head"><h2>Deine Pläne</h2><button class="link" data-act="newPlan">Neuer Plan</button></div>
        <div class="stack">${data.plans.map((p) => {
          const last = lastOf(p.id);
          return html`<article class="plan ${p.id === next ? "next" : ""}">
            <button class="plan-main" data-act="go" data-to="plan-${p.id}"><h3>${p.name}</h3>
              <p>${p.items.length ? p.items.map((i) => exerciseName(known, i.exerciseId).replace(/ \(.*/, "")).join(", ") : "Noch keine Übungen"}</p>
              <small>${last ? `Zuletzt ${ago(last.startedAt)}, ${minutes(last)} Min.` : "Noch nicht trainiert"}</small></button>
            <button class="btn ${p.id === next || !next ? "primary" : ""}" data-act="startPlan" data-id="${p.id}" aria-label="${p.name} starten">Start</button></article>`;
        })}</div>`
      : html`<div class="head"><h2>Womit willst du anfangen?</h2></div>
        <div class="stack">${TEMPLATES.map((t) => html`<button class="row card" data-act="template" data-id="${t.id}"><span><b>${t.name}</b><small>${t.hint}</small></span>${icon("plus")}</button>`)}
          <button class="row card" data-act="newPlan"><span><b>Eigener Plan</b><small>Übungen selbst zusammenstellen</small></span>${icon("plus")}</button></div>`}
      ${!data.active && html`<button class="btn wide" data-act="startFree">Freies Training starten</button>`}
    </section>`;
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
  const set = entry.sets.find((s) => !s.done) ?? entry.sets.at(-1);
  return set ? plateStrip(set.weight, data.settings.barWeight) : "";
}

function entryCard(data, known, workout, entry, e) {
  const ex = known.get(entry.exerciseId), type = ex?.type ?? "weight", isTime = type === "time";
  const last = lastSets(data, entry.exerciseId, Date.parse(workout.startedAt));
  const field = (s, i, key, label, mode) => html`<input id="f-${e}-${i}-${key}" data-in="set" data-e="${e}" data-s="${i}" data-key="${key}" inputmode="${mode}" autocomplete="off" value="${s[key] || key !== "weight" ? fmt(s[key]) : ""}" placeholder="0" aria-label="${label}, Satz ${i + 1}">`;
  const note = data.exerciseNotes[entry.exerciseId];
  const target = entry.repsMin ? `Ziel ${entry.repsMin}${entry.repsMax > entry.repsMin ? ` bis ${entry.repsMax}` : ""} ${isTime ? "Sekunden" : "Wdh."}, ` : "";
  return html`<article class="entry ${entry.sets.length && entry.sets.every((s) => s.done) ? "complete" : ""}">
    <div class="head"><button class="title" data-act="go" data-to="uebung-${entry.exerciseId}"><h2>${ex?.name ?? "Gelöschte Übung"}</h2></button>
      <button class="round" data-act="entryMenu" data-e="${e}" aria-label="Optionen für ${ex?.name ?? "Übung"}">${icon("more")}</button></div>
    <p class="muted">${target}Pause ${clock(entry.restSec)}</p>${note && html`<p class="note">${note}</p>`}
    <div class="load" id="load-${e}">${entryPlates(data, entry, ex)}</div>
    <div class="sets ${isTime ? "time" : ""}"><div class="labels"><span>Satz</span><span>Zuletzt</span>${isTime ? html`<span>Sekunden</span>` : html`<span>${type === "bodyweight" ? "+ kg" : "kg"}</span><span>Wdh.</span>`}<span></span></div>
      ${entry.sets.map((s, i) => html`<div class="set ${s.done ? "done" : ""}"><b>${i + 1}</b><span class="muted">${last[i] ? setText(type, last[i]) : "neu"}</span>
        ${isTime ? field(s, i, "seconds", "Sekunden", "numeric") : [field(s, i, "weight", "Gewicht", "decimal"), field(s, i, "reps", "Wiederholungen", "numeric")]}
        <button class="tick" data-act="tick" data-e="${e}" data-s="${i}" aria-pressed="${s.done}" aria-label="Satz ${i + 1} erledigt">${icon("check")}</button></div>`)}</div>
    <div class="pair"><button class="link" data-act="addSet" data-e="${e}">Satz hinzufügen</button>${entry.sets.length > 1 && html`<button class="link quiet" data-act="dropSet" data-e="${e}">Letzten Satz löschen</button>`}</div></article>`;
}

export function workout(data, w, editing) {
  const known = exerciseMap(data), sets = w.entries.flatMap((e) => e.sets), done = sets.filter((s) => s.done).length;
  return html`<header class="top live"><button class="round" data-act="go" data-to="${editing ? `verlauf-${w.id}` : "start"}" aria-label="Zurück">${icon("back")}</button>
      <div><h1>${w.name}</h1>${editing ? html`<span>${dateText(w.startedAt)}</span>` : html`<span id="elapsed">${clock((Date.now() - Date.parse(w.startedAt)) / 1000)}</span>`}</div>
      <button class="btn primary" data-act="${editing ? "editDone" : "finish"}">${editing ? "Fertig" : "Beenden"}</button>
      <i class="progress" style="width:${sets.length ? (done / sets.length) * 100 : 0}%"></i></header>
    <section class="body">${!w.entries.length && html`<p class="empty">Füge deine erste Übung hinzu und leg los.</p>`}
      ${w.entries.map((entry, e) => entryCard(data, known, w, entry, e))}
      <button class="btn wide" data-act="pickForWorkout">Übung hinzufügen</button>
      ${!editing && html`<button class="link quiet center" data-act="discard">Training verwerfen</button>`}</section>`;
}

const RECORD = { topWeight: "Höchstes Gewicht", e1rm: "Geschätztes 1RM", topReps: "Meiste Wiederholungen", topSeconds: "Längste Zeit" };
const recordValue = (metric, v) => (metric === "topReps" ? `${fmt(v)} Wdh.` : metric === "topSeconds" ? `${fmt(v)} s` : `${fmt(v, metric === "e1rm" ? 1 : 2)} kg`);
const metricsFor = (type) => (type === "time" ? ["topSeconds"] : type === "bodyweight" ? ["topReps", "topWeight"] : ["topWeight", "e1rm"]);
const relevantRecords = (data, known, id) =>
  stats.newRecords(data, id).filter((r) => metricsFor(known.get(r.exerciseId)?.type ?? "weight").includes(r.metric));

export function history(data, w, fresh) {
  const known = exerciseMap(data), records = relevantRecords(data, known, w.id);
  const sets = w.entries.flatMap((e) => e.sets.filter((s) => s.done));
  return html`${top(fresh ? "Geschafft" : w.name, fresh ? "start" : "statistik")}
    <section class="body"><p class="lead">${fresh ? `${w.name}, ` : ""}${dateText(w.startedAt, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
      <dl class="figures"><div><dt>Dauer</dt><dd>${minutes(w)} <small>Min.</small></dd></div><div><dt>Sätze</dt><dd>${sets.length}</dd></div><div><dt>Volumen</dt><dd>${fmt(stats.volume(sets), 0)} <small>kg</small></dd></div></dl>
      ${records.length > 0 && html`<h2>${records.length === 1 ? "Neuer Rekord" : `${records.length} neue Rekorde`}</h2><ul class="records">${records.map((r) => html`<li>${icon("star")}<span><b>${exerciseName(known, r.exerciseId)}</b><small>${RECORD[r.metric]}, vorher ${recordValue(r.metric, r.previous)}</small></span><strong>${recordValue(r.metric, r.value)}</strong></li>`)}</ul>`}
      <h2>Übungen</h2><div class="lines">${w.entries.map((e) => html`<button class="row" data-act="go" data-to="uebung-${e.exerciseId}"><span><b>${exerciseName(known, e.exerciseId)}</b><small>${e.sets.filter((s) => s.done).map((s) => setText(known.get(e.exerciseId)?.type, s)).join(", ")}</small></span></button>`)}</div>
      ${fresh ? html`<button class="btn primary wide" data-act="go" data-to="start">Fertig</button>` : ""}
      <button class="btn wide" data-act="go" data-to="bearbeiten-${w.id}">Bearbeiten</button>
      <button class="link quiet center" data-act="deleteWorkout" data-id="${w.id}">Training löschen</button></section>`;
}

/* ---------- Plan ---------- */

export function plan(data, p) {
  const known = exerciseMap(data);
  const field = (i, item, key, label) => html`<label>${label}<input id="p-${i}-${key}" data-in="plan" data-i="${i}" data-key="${key}" inputmode="numeric" autocomplete="off" value="${item[key]}"></label>`;
  return html`${top("Plan", "start")}
    <section class="body"><label class="field">Name<input id="plan-name" data-in="planName" value="${p.name}" maxlength="40" autocomplete="off"></label>
      ${p.items.map((item, i) => { const isTime = known.get(item.exerciseId)?.type === "time"; return html`<article class="entry">
        <div class="head"><h2>${exerciseName(known, item.exerciseId)}</h2><div class="tools">
          <button class="round" data-act="planMove" data-i="${i}" data-d="-1" aria-label="Nach oben" ${i === 0 ? "disabled" : ""}>${icon("up")}</button>
          <button class="round" data-act="planMove" data-i="${i}" data-d="1" aria-label="Nach unten" ${i === p.items.length - 1 ? "disabled" : ""}>${icon("down")}</button>
          <button class="round" data-act="planRemove" data-i="${i}" aria-label="Entfernen">${icon("close")}</button></div></div>
        <div class="quad">${field(i, item, "sets", "Sätze")}${field(i, item, "repsMin", isTime ? "Sek. von" : "Wdh. von")}${field(i, item, "repsMax", "bis")}${field(i, item, "restSec", "Pause s")}</div></article>`; })}
      <button class="btn wide" data-act="pickForPlan">Übungen hinzufügen</button>
      ${p.items.length > 0 && html`<button class="btn primary wide" data-act="startPlan" data-id="${p.id}">Training starten</button>`}
      <button class="link quiet center" data-act="deletePlan" data-id="${p.id}">Plan löschen</button></section>`;
}

/* ---------- Übungen ---------- */

export const chips = (active, act) => html`<div class="chips"><button data-act="${act}" data-m="" aria-pressed="${!active}">Alle</button>${Object.entries(MUSCLES).map(([k, name]) =>
  html`<button data-act="${act}" data-m="${k}" aria-pressed="${active === k}">${name}</button>`)}</div>`;

export function exerciseRows(data, { q = "", muscle = "" }, row) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = allExercises(data).filter((e) => !e.archived && (!muscle || e.muscle === muscle) && words.every((w) => `${e.name} ${e.equipment} ${MUSCLES[e.muscle]}`.toLowerCase().includes(w)));
  if (!list.length) return html`<p class="empty">Nichts gefunden. Du kannst die Übung selbst anlegen.</p>`;
  return Object.entries(MUSCLES).map(([k, name]) => {
    const group = list.filter((e) => e.muscle === k).sort((a, b) => a.name.localeCompare(b.name, "de"));
    return group.length > 0 && html`<h2>${name}</h2><div class="lines">${group.map(row)}</div>`;
  });
}

export const exerciseRow = (e) => html`<button class="row" data-act="go" data-to="uebung-${e.id}"><span><b>${e.name}</b><small>${e.equipment || "Eigene Übung"}</small></span>${icon("next")}</button>`;

export const exercises = (data, filter) => html`<section class="body first"><div class="head big"><h1>Übungen</h1><button class="round solid" data-act="newExercise" aria-label="Eigene Übung anlegen">${icon("plus")}</button></div>
  <input type="search" id="q" data-in="search" placeholder="Übung oder Gerät suchen" aria-label="Übung suchen" value="${filter.q}" autocomplete="off">
  ${chips(filter.muscle, "filter")}<div id="results">${exerciseRows(data, filter, exerciseRow)}</div></section>`;

export const chartMetrics = (type) =>
  type === "time" ? { topSeconds: "Zeit" } : type === "bodyweight" ? { topReps: "Wdh.", topWeight: "Zusatzgewicht" } : { e1rm: "1RM", topWeight: "Gewicht", volume: "Volumen" };
export const metricText = (metric, v) => (metric === "volume" ? `${fmt(v, 0)} kg` : recordValue(metric, v));

export function exercise(data, ex, metric, back) {
  const past = stats.exerciseHistory(data, ex.id), records = stats.records(data, ex.id), options = chartMetrics(ex.type);
  return html`${top(ex.name, back, ex.custom ? html`<button class="round" data-act="editExercise" data-id="${ex.id}" aria-label="Übung bearbeiten">${icon("more")}</button>` : "")}
    <section class="body"><p class="lead">${MUSCLES[ex.muscle]}${ex.secondary.length ? `, dazu ${ex.secondary.map((m) => MUSCLES[m]).join(" und ")}` : ""}</p>
      ${past.length ? html`<dl class="figures">${metricsFor(ex.type).filter((m) => records[m]).map((m) => html`<div><dt>${RECORD[m]}</dt><dd>${recordValue(m, records[m].value)}</dd><small>${dateText(records[m].date, { day: "numeric", month: "short", year: "numeric" })}</small></div>`)}</dl>
        ${Object.keys(options).length > 1 && html`<div class="segments">${Object.entries(options).map(([k, name]) => html`<button data-act="metric" data-m="${k}" aria-pressed="${k === metric}">${name}</button>`)}</div>`}
        <div class="chart" id="chart"></div>`
      : html`<p class="empty">Sobald du diese Übung trainiert hast, siehst du hier Verlauf und Rekorde.</p>`}
      <label class="field">Notiz<textarea id="note" data-in="note" data-id="${ex.id}" rows="2" placeholder="Zum Beispiel Sitzhöhe 4, enger Griff">${data.exerciseNotes[ex.id] ?? ""}</textarea></label>
      ${past.length > 0 && html`<h2>Bisherige Trainings</h2><div class="lines">${past.toReversed().slice(0, 30).map((p) => html`<button class="row" data-act="go" data-to="verlauf-${p.workoutId}"><span><b>${dateText(p.date)}</b><small>${p.sets.map((s) => setText(ex.type, s)).join(", ")}</small></span>${icon("next")}</button>`)}</div>`}</section>`;
}

/* ---------- Statistik ---------- */

export function statistics(data, state) {
  const now = new Date(), known = exerciseMap(data), done = stats.finished(data);
  if (!done.length) return html`<section class="body first"><div class="head big"><h1>Statistik</h1></div><p class="empty">Nach deinem ersten Training erscheinen hier Wochenverlauf, Muskelgruppen, Kalender und Rekorde.</p></section>`;
  const weeks = stats.weeklyTotals(data, 8, now), most = Math.max(...weeks.map((w) => w.count), data.settings.weekGoal);
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() - state.week * 7, 12);
  const sets = stats.weeklyMuscleSets(data, day), max = Math.max(10, ...Object.values(sets));
  const month = new Date(now.getFullYear(), now.getMonth() - state.month, 1), y = month.getFullYear(), m = month.getMonth();
  const cal = stats.calendar(data, y, m + 1), blanks = (month.getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  const recent = done.slice(-15).reverse().flatMap((w) => relevantRecords(data, known, w.id).filter((r) => r.metric !== "e1rm").map((r) => ({ ...r, date: w.startedAt }))).slice(0, 5);
  const pager = (key, label) => html`<div class="pager"><button class="round" data-act="page" data-key="${key}" data-d="1" aria-label="Zurück">${icon("back")}</button><span>${label}</span><button class="round" data-act="page" data-key="${key}" data-d="-1" aria-label="Weiter" ${state[key] === 0 ? "disabled" : ""}>${icon("next")}</button></div>`;
  const monday = stats.weekKey(day).split("-").map(Number);
  return html`<section class="body first"><div class="head big"><h1>Statistik</h1></div>
    <h2>Trainings pro Woche</h2>
    <div class="columns">${weeks.map((w) => html`<div title="${plural(w.count, "Training", "Trainings")}, ${fmt(w.volume, 0)} kg"><b>${w.count}</b><i style="height:${(w.count / most) * 110}px"></i><small>${Number(w.week.slice(8))}.${Number(w.week.slice(5, 7))}.</small></div>`)}</div>
    <p class="muted">${plural(done.length, "Training", "Trainings")} insgesamt. In dieser Woche ${fmt(weeks.at(-1).volume, 0)} kg bewegt.</p>
    <div class="head"><h2>Sätze pro Muskel</h2>${pager("week", state.week === 0 ? "Diese Woche" : `ab ${monday[2]}.${monday[1]}.`)}</div>
    <div class="bars">${Object.entries(MUSCLES).map(([k, name]) => html`<div><span>${name}</span><div><i style="width:${((sets[k] ?? 0) / max) * 100}%"></i></div><b>${fmt(sets[k] ?? 0)}</b></div>`)}</div>
    <p class="muted">Mittrainierte Muskeln zählen als halber Satz.</p>
    <div class="head"><h2>Kalender</h2>${pager("month", dateText(month, { month: "short", year: "numeric" }))}</div>
    <div class="calendar">${["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => html`<small>${d}</small>`)}${Array.from({ length: blanks }, () => html`<span></span>`)}${Array.from({ length: days }, (_, i) => {
      const key = stats.dayKey(new Date(y, m, i + 1)), hit = cal[key];
      return hit ? html`<button data-act="go" data-to="verlauf-${hit.at(-1)}" aria-label="${i + 1}., Training ansehen">${i + 1}</button>` : html`<span class="${key === stats.dayKey(now) ? "today" : ""}">${i + 1}</span>`;
    })}</div>
    ${recent.length > 0 && html`<h2>Letzte Rekorde</h2><ul class="records">${recent.map((r) => html`<li>${icon("star")}<span><b>${exerciseName(known, r.exerciseId)}</b><small>${dateText(r.date)}</small></span><strong>${recordValue(r.metric, r.value)}</strong></li>`)}</ul>`}
    <h2>Verlauf</h2><div class="lines">${done.toReversed().slice(0, state.all ? undefined : 8).map((w) => html`<button class="row" data-act="go" data-to="verlauf-${w.id}"><span><b>${w.name}</b><small>${dateText(w.startedAt)}, ${minutes(w)} Min., ${plural(w.entries.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0), "Satz", "Sätze")}</small></span>${icon("next")}</button>`)}</div>
    ${!state.all && done.length > 8 && html`<button class="btn wide" data-act="showAll">Alle ${done.length} Trainings zeigen</button>`}</section>`;
}

/* ---------- Einstellungen ---------- */

export function settings(data, persistent) {
  const s = data.settings;
  const stepper = (key, label, unit, step, min, max) => html`<div class="row"><span><b>${label}</b></span><div class="stepper"><button class="round" data-act="step" data-key="${key}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="${label} verringern">−</button><output>${fmt(s[key])}${unit}</output><button class="round" data-act="step" data-key="${key}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="${label} erhöhen">+</button></div></div>`;
  return html`${top("Einstellungen", "start")}<section class="body">
    <div class="lines">${stepper("weekGoal", "Trainings pro Woche", "", 1, 1, 7)}${stepper("barWeight", "Gewicht der Stange", " kg", 2.5, 5, 25)}
      <label class="row"><span><b>Ton am Pausenende</b><small>Nur solange die App geöffnet ist</small></span><input type="checkbox" class="switch" id="sound" data-in="sound" ${s.sound ? "checked" : ""}></label></div>
    <h2>Backup</h2><p class="muted">Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig, zum Beispiel in iCloud Drive. ${s.lastBackup ? `Letztes Backup ${ago(s.lastBackup)}.` : "Noch kein Backup gesichert."}</p>
    ${!persistent && html`<p class="note">Dieser Browser speichert gerade nichts dauerhaft.</p>`}
    <div class="stack"><button class="btn primary" data-act="backup">Backup sichern</button><label class="btn">Backup einspielen<input type="file" id="restore" data-in="restore" accept=".json,application/json" hidden></label></div>
    <button class="link quiet center" data-act="wipe">Alle Daten löschen</button></section>`;
}

// Alle Ansichten: Funktionen von Daten zu HTML.
import { MUSCLES } from "./exercises.js";
import { flames, pairColors } from "./flame.js";
import { allExercises, currentEntry, exerciseMap, isLinked, lastSets, restNow, restOf, suggestion, workSets } from "./model.js";
import { cheered, pairLevel, together, trainedDays } from "./partner.js";
import * as stats from "./stats.js";
import { ago, clock, dateText, fmt, html, icon, inputText, minutes, plural, sparkline, timeOfDay, timeText } from "./ui.js";
import { wheel } from "./wheel.js";

const exerciseName = (known, id) => known.get(id)?.name ?? "Deleted exercise";

export const setText = (type, s) =>
  type === "time" ? timeText(s.seconds) : s.weight ? `${fmt(s.weight)} × ${fmt(s.reps)}` : `${fmt(s.reps)} reps`;

/** Cardio wird in Minuten eingegeben, andere Zeitübungen in Sekunden. Gespeichert werden immer Sekunden. */
export const timeUnit = (ex) => (ex?.muscle === "cardio" ? 60 : 1);
const range = (from, to) => (to > from ? `${fmt(from)} to ${fmt(to)}` : fmt(from));
const goal = (item, ex) => `${range(item.repsMin / timeUnit(ex), item.repsMax / timeUnit(ex))} ${ex?.type !== "time" ? "reps" : timeUnit(ex) === 60 ? "min" : "sec"}`;
const targetText = (item, ex) => [item.repsMin ? `${item.sets} × ${goal(item, ex)}` : plural(item.sets, "set", "sets"), !item.group && item.restSec && `Rest ${clock(item.restSec)}`].filter(Boolean).join(", ");

const stepRow = ([key, name, text, less, more]) => html`<div class="row"><span><b>${name}</b></span><div class="stepper"><button class="round" data-act="menuStep" data-key="${key}" data-d="-1" aria-label="Decrease ${name}" ${less ? "" : "disabled"}>−</button><output id="m-${key}">${text}</output><button class="round" data-act="menuStep" data-key="${key}" data-d="1" aria-label="Increase ${name}" ${more ? "" : "disabled"}>+</button></div></div>`;
export const restText = (sec) => (sec ? clock(sec) : "No rest");
/** Text auf dem Pausenknopf des laufenden Trainings. */
export const restLabel = (w) => (w.restOff ? "Off" : restText(restNow(w)));

/**
 * Das eine Menü für Übungen im Training und im Plan.
 * m: { title, steps: [[key, Name, Text, darf runter, darf rauf]], rest: Sekunden | null, wheel: Drehrad offen, back: zurück zum Menü des Trainings, links: [{ at, name, on }] für die Nachbarn davor und danach, replace: lässt sich ersetzen, goal: { on, steps } | null }
 */
export const itemMenu = (m) => html`<div class="head">${m.back && html`<button class="round back" data-act="workoutMenu" aria-label="Back">${icon("back")}</button>`}<h2>${m.title}</h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
  <div class="lines">${m.steps.map(stepRow)}
    ${m.rest != null && html`<div><button class="row" data-act="menuRest" aria-expanded="${!!m.wheel}"><span><b>Rest</b></span><output id="m-rest">${restText(m.rest)}</output></button>${m.wheel && wheel("item", m.rest)}</div>`}
    ${m.goal && html`<div><label class="row"><span><b>Goal</b></span><input type="checkbox" class="switch" data-in="menuGoal" ${m.goal.on ? "checked" : ""}></label>${m.goal.on && m.goal.steps.map(stepRow)}</div>`}
    ${m.links.map(({ at, name, on }) => html`<label class="row"><span><b>Superset</b><small>with ${name}</small></span><input type="checkbox" class="switch" data-in="menuLink" data-at="${at}" ${on ? "checked" : ""}></label>`)}
    ${m.replace && html`<button class="row" data-act="menuReplace"><span><b>Replace</b></span>${icon("swap")}</button>`}
    <button class="row danger" data-act="menuRemove"><span><b>Remove</b></span>${icon("trash")}</button></div>`;

/** Die gemeinsame Pause eines Supersatzes, sie läuft nach jeder Runde. */
export const supersetMenu = (rest, back) => html`<div class="head">${back && html`<button class="round back" data-act="workoutMenu" aria-label="Back">${icon("back")}</button>`}<h2>Superset</h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
  <div class="row"><span><b>Rest</b></span><output id="m-rest">${restText(rest)}</output></div>${wheel("item", rest)}`;

/** Zeilen für das freiwillige Ziel eines Planeintrags. */
export function goalSteps(item, ex) {
  const isTime = ex?.type === "time", unit = timeUnit(ex), show = (n) => (isTime ? `${fmt(n / unit)} ${unit === 60 ? "min" : "s"}` : fmt(n)), name = isTime ? "Time" : "Reps";
  return [["repsMin", `${name} from`, show(item.repsMin), item.repsMin > stepOf("repsMin", ex), true], ["repsMax", `${name} to`, show(item.repsMax), item.repsMax > stepOf("repsMax", ex), true]];
}
/** Schrittweite: Zeitübungen 5 Sekunden, Cardio 1 Minute, sonst 1. */
export const stepOf = (key, ex) => (key.startsWith("reps") && ex?.type === "time" ? (timeUnit(ex) === 60 ? 60 : 5) : 1);

const top = (title, back, action = "") => html`<header class="top">
  <button class="round" data-act="go" data-to="${back}" aria-label="Back">${icon("back")}</button><h1>${title}</h1>${action || html`<span class="round"></span>`}</header>`;

/* ---------- Start ---------- */

/** Die Woche ab Montag als Kacheln, trainierte Tage mit Haken. Ein Tag öffnet sein Training oder den Kalender. */
function weekRow(done, date, attributes = "") {
  const byDay = new Map(done.map((w) => [stats.dayKey(w.startedAt), w.id])), [y, m, d] = stats.weekKey(date).split("-").map(Number), now = stats.dayKey(new Date());
  return html`<ol class="week" aria-label="This week" ${attributes}>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => {
    const key = stats.dayKey(new Date(y, m - 1, d + i)), id = byDay.get(key), number = Number(key.slice(8));
    return html`<li class="${id ? "done" : ""} ${key === now ? "today" : key > now ? "later" : ""}"">${id ? html`<button data-act="go" data-to="verlauf-${id}" aria-label="${name} ${number}, view workout">${icon("check")}</button>` : html`<button data-act="calendar" aria-label="${name} ${number}, open calendar">${number}</button>`}<span>${name}</span></li>`;
  })}</ol>`;
}

/** Dieselbe Woche zu zweit: jeder Tag in der Farbe dessen, der trainiert hat, bei beiden geteilt. */
function pairWeek(data, date) {
  const [y, m, d] = stats.weekKey(date).split("-").map(Number), days = trainedDays(data), now = stats.dayKey(new Date());
  return html`<ol class="week pair-week" style="--other: ${pairColors(data.settings.color, data.partner.color).small[0]}" aria-label="This week" inert>${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((name, i) => {
    const key = stats.dayKey(new Date(y, m - 1, d + i)), mine = days.mine.has(key), theirs = days.theirs.has(key);
    return html`<li class="${mine || theirs ? "done" : key > now ? "later" : ""} ${mine && theirs ? "both" : theirs ? "theirs" : ""}"><button>${mine || theirs ? icon("check") : Number(key.slice(8))}</button><span>${name}</span></li>`;
  })}</ol>`;
}

/** Hinter der Flamme auf der Startseite: ihr beide, diese Woche. */
export function togetherSheet(data, now = new Date()) {
  const { partner } = data, { number, mine, theirs } = together(data, now), last = partner.workouts.toSorted().at(-1);
  const row = (name, color, { count, goal }, note) => html`<div class="row"><i class="dot-of" style="background: ${color}"></i><span><b>${name}</b>${note && html`<small>${note}</small>`}</span><output>${count} of ${goal}</output></div>`;
  return html`<div class="head"><h2></h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
    <div class="together">${flames(pairLevel(data, now))}<h2>${plural(number, "week", "weeks")} together</h2></div>
    ${pairWeek(data, now)}
    <div class="lines">${row("You", "var(--ice)", mine)}${row(partner.name, pairColors(data.settings.color, partner.color).small[0], theirs, partner.training ? "Training now" : last && ago(last))}</div>
    <button class="btn primary wide" data-act="cheer" ${cheered(partner, now) ? "disabled" : ""}>${cheered(partner, now) ? "Cheered on" : `Cheer ${partner.name} on`}</button>`;
}

/** Partner verbinden, warten oder trennen, aus den Einstellungen. */
export function partnerSheet({ partner, invited, settings }) {
  const head = html`<div class="head"><h2>Partner</h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>`;
  if (partner) return html`${head}<div class="row"><i class="dot-of" data-color="${partner.color}"></i><span><b>${partner.name}</b><small>Since ${dateText(partner.since, { day: "numeric", month: "long", year: "numeric" })}</small></span></div>
    <button class="link quiet center" data-act="disconnect">Disconnect</button>`;
  if (invited) return html`${head}<div class="row"><span><b>Invite sent</b><small>Not accepted yet</small></span></div>
    <div class="stack"><button class="btn primary" data-act="invite">Send again</button><button class="btn" data-act="uninvite">Cancel invite</button></div>`;
  return html`${head}<label class="field">Your name<input id="my-name" data-in="myName" value="${settings.name ?? ""}" maxlength="20" autocomplete="off"></label>
    <div class="stack"><button class="btn primary" data-act="invite">Send invite link</button></div>`;
}

/** days: { open: { "2026-12": true }, all: auch ältere Monate zeigen } */
export function start(data, days) {
  const now = new Date(), done = stats.finished(data), { number, count, goal } = stats.weekLevel(data, now), starred = data.plans.filter((p) => !p.offHome);
  return html`<section class="body first home">
      <div class="head brand"><button class="round play" data-act="startFree" aria-label="Start workout">${icon("play")}</button><h1>${data.partner ? html`<button data-act="together" aria-label="Week ${number}, you and ${data.partner.name}">${flames(pairLevel(data, now))}Week ${number}</button>` : html`${flames(count / goal)}Week ${number}`}</h1><div class="bubbles"><button class="round" data-act="calendar" aria-label="Calendar">${icon("calendar")}</button><button class="round" data-act="go" data-to="einstellungen" aria-label="Settings">${icon("gear")}</button></div></div>
      ${weekRow(done, now)}
      ${!starred.length && (data.plans.length ? html`<button class="btn primary wide" data-act="go" data-to="trainings">Choose workout</button>` : html`<button class="btn primary wide" data-act="newPlan">Create workout</button>`)}
      ${starred.length > 0 && html`<div class="plans">${starred.map((p) => startRow(data, p))}</div>`}
      ${done.length > 0 && weekCard(data, now)}
      ${done.length > 0 && html`<div class="months">${monthRows(done, days)}</div>`}
    </section>`;
}

/** Die laufende Woche in Zahlen, ein Tipp öffnet die ganze Statistik. */
function weekCard(data, now) {
  const sum = stats.summary(data, stats.period("week", 0, now));
  return html`<button class="card" data-act="statistics"><span><b>Stats</b><small>This week</small>${icon("next")}</span>
    <span>${["count", "minutes", "volume"].map((k) => html`<span><small>${FIGURES[k][0]}</small><b>${FIGURES[k][1](sum)}</b></span>`)}</span></button>`;
}

/** Monatszeilen mit Anzahl, zum Aufklappen. */
function monthRows(done, { open, all }) {
  const months = new Map();
  for (const w of done.slice().reverse()) { const key = stats.dayKey(w.startedAt).slice(0, 7); months.set(key, [...(months.get(key) ?? []), w]); }
  const list = [...months];
  return html`${list.slice(0, all ? undefined : 6).map(([key, workouts]) => html`<button class="month" data-act="foldMonth" data-m="${key}" aria-expanded="${!!open[key]}"><span>${dateText(workouts[0].startedAt, { month: "long", year: "numeric" })}</span><span>${workouts.length}×</span></button>
    ${open[key] && html`<div class="lines">${workouts.map((w) => html`<div class="past" data-workout="${w.id}"><i class="bin">${icon("trash")}</i><button class="row" data-act="go" data-to="verlauf-${w.id}"><span><b>${w.name}</b><small>${dateText(w.startedAt)}, ${minutes(w)} min</small></span>${icon("next")}</button></div>`)}</div>`}`)}
    ${!all && list.length > 6 && html`<button class="link quiet" data-act="allMonths">Show older</button>`}`;
}

/** Kalender eines Monats. back: Monate zurück. */
/** Immer sechs Wochen hoch, damit beim Blättern nichts springt. */
export function calendar(data, back) {
  const now = new Date(), done = stats.finished(data), [from] = stats.period("month", back, now), y = from.getFullYear(), m = from.getMonth();
  const cal = stats.calendar(data, y, m + 1), blanks = (from.getDay() + 6) % 7, length = new Date(y, m + 1, 0).getDate(), count = Object.values(cal).flat().length;
  return html`${pager("calendarPage", dateText(from, { month: "long", year: "numeric" }), back === 0, from, done)}
    <div class="calendar">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => html`<small>${d}</small>`)}${Array.from({ length: blanks }, () => html`<span></span>`)}${Array.from({ length }, (_, i) => {
      const key = stats.dayKey(new Date(y, m, i + 1)), hit = cal[key];
      return hit ? html`<button data-act="go" data-to="verlauf-${hit.at(-1)}" aria-label="${i + 1}, view workout">${i + 1}</button>` : html`<span class="${key === stats.dayKey(now) ? "today" : ""}">${i + 1}</span>`;
    })}${Array.from({ length: 42 - blanks - length }, () => html`<span></span>`)}</div><p class="count">${count}×</p>`;
}

/* ---------- Trainings und Übungen: ein Bereich zum Erstellen und Anpassen ---------- */

const areaHead = (page, act, label) => html`<div class="head big"><nav class="area">${[["trainings", "Workouts"], ["uebungen", "Exercises"]].map(([to, name]) => html`<a href="#${to}" ${to === page ? 'aria-current="page"' : ""}>${name}</a>`)}</nav><button class="round solid" data-act="${act}" aria-label="${label}">${icon("plus")}</button></div>`;

export const trainings = (data) => html`<section class="body first">${areaHead("trainings", "newPlan", "New workout")}
  ${data.plans.length > 0 && html`<div class="lines">${data.plans.map((p) => html`<div class="with-star" data-id="${p.id}"><i class="bin">${icon("trash")}</i><button class="row" data-act="go" data-to="plan-${p.id}"><span><b>${p.name}</b><small>${plural(p.items.length, "exercise", "exercises")}</small></span>${icon("next")}</button><button class="star" data-act="star" data-id="${p.id}" aria-pressed="${!p.offHome}" aria-label="Show ${p.name} on Home">${icon("star")}</button></div>`)}</div>`}
  ${!data.plans.length && html`<p class="empty">No workouts yet</p>`}
  ${data.plans.length > 1 && planCard(data)}
</section>`;

/** Eigenes Training mit Startknopf. */
const startRow = (data, p) => {
  const last = stats.finished(data).findLast((w) => w.planId === p.id);
  return html`<div class="plan"><button class="go" data-act="startPlan" data-id="${p.id}" aria-label="Start ${p.name}"><i>${icon("play")}</i><span><b>${p.name}</b><small>${last ? ago(last.startedAt) : plural(p.items.length, "exercise", "exercises")}</small></span></button></div>`;
};

/* ---------- Training ---------- */

function entryCard(data, known, workout, entry, e, editing) {
  const ex = known.get(entry.exerciseId), type = ex?.type ?? "weight", isTime = type === "time", unit = timeUnit(ex);
  const before = Date.parse(workout.startedAt), last = lastSets(data, entry.exerciseId, before);
  const warmups = entry.sets.filter((s) => s.warmup).length;
  const linkedUp = isLinked(workout.entries, e - 1), linked = linkedUp || isLinked(workout.entries, e);
  const field = (s, i, key, label, mode) => html`<input id="f-${e}-${i}-${key}" data-in="set" data-e="${e}" data-s="${i}" data-key="${key}" inputmode="${mode}" autocomplete="off" value="${s[key] === null ? "" : inputText(key === "seconds" ? s[key] / unit : s[key])}" placeholder="${placeholder(s, key)}" aria-label="${label}, set ${i + 1}">`;
  const placeholder = (s, key) => { const v = suggestion(last, entry, s)?.[key]; return v || (v === 0 && key === "weight") ? inputText(key === "seconds" ? v / unit : v) : ""; };
  const target = entry.repsMin ? `Goal ${goal(entry, ex)}` : "";
  return html`<article id="e-${e}" class="entry ${linked ? "linked" : ""} ${linkedUp ? "joined" : ""}">${linked && !linkedUp && html`<p class="super">${icon("link")}Superset</p>`}
    <div class="head"><button class="title" data-act="go" data-to="uebung-${entry.exerciseId}"><h2>${ex?.name ?? "Deleted exercise"}</h2></button></div>
    ${target && html`<p class="aim">${target}</p>`}
    <div class="sets ${isTime ? "time" : ""}"><div class="labels"><span>Set</span><span>${last.length > 0 && "Last"}</span>${isTime ? html`<span>${unit === 60 ? "Minutes" : "Seconds"}</span>` : html`<span>${ex?.assist ? "− kg" : type === "bodyweight" ? "+ kg" : "kg"}</span><span>Reps</span>`}<span></span></div>
      ${entry.sets.map((s, i) => html`<div class="set ${s.done ? "done" : ""} ${s.warmup ? "warm" : ""}"><b>${s.warmup ? "W" : i + 1 - warmups}</b><span class="muted">${s.warmup ? "Warm-up" : last[i - warmups] ? setText(type, last[i - warmups]) : ""}</span>
        ${s.warmup ? "" : isTime ? field(s, i, "seconds", unit === 60 ? "Minutes" : "Seconds", unit === 60 ? "decimal" : "numeric") : [field(s, i, "weight", "Weight", "decimal"), field(s, i, "reps", "Reps", "numeric")]}
        <button class="tick" data-act="tick" data-e="${e}" data-s="${i}" aria-pressed="${s.done}" aria-label="Set ${i + 1} done">${icon("check")}</button></div>`)}</div>
    ${!editing && isTime && entry.sets.some((s) => !s.done) && html`<button class="btn work" data-act="workStart" data-e="${e}">${icon("timer")}<span>Start timer</span></button>`}
    <button class="link" data-act="addSet" data-e="${e}">Add set</button></article>`;
}

/** Uhrzeit zum Antippen. Das unsichtbare Feld darüber öffnet das Drehrad des Handys. */
const timeField = (w, key) => html`<label class="time-field"><span>${timeOfDay(w[key])}</span><input type="time" data-time="${key}" data-id="${w.id}" value="${timeOfDay(w[key])}" aria-label="${key === "startedAt" ? "Start time" : "End time"}"></label>`;

/** Datum eines beendeten Trainings zum Antippen, genauso gebaut. */
export const DAY = { long: { weekday: "long", day: "numeric", month: "long", year: "numeric" }, short: { day: "numeric", month: "short" } };
const dateField = (w, format) => html`<label class="time-field"><span>${dateText(w.startedAt, DAY[format])}</span><input type="date" data-date="${format}" data-id="${w.id}" value="${stats.dayKey(w.startedAt)}" max="${stats.dayKey(new Date())}" aria-label="Date"></label>`;

/** Name eines Trainings. Ohne eigene Vorlage oder ohne Einträge ist er ein Feld im Look der Überschrift und gilt nur für dieses eine. */
const workoutName = (w) => (w.planId && w.entries.length ? w.name : html`<input class="rename" data-in="workoutName" data-id="${w.id}" value="${w.name}" placeholder="Workout" maxlength="40" autocomplete="off" enterkeyhint="done" aria-label="Workout name">`);

/** Laufendes Training, mit editing ein altes zum Ändern. */
export function workout(data, w, editing) {
  const known = exerciseMap(data), sets = w.entries.flatMap((e) => e.sets), done = sets.filter((s) => s.done).length;
  return html`<header class="top live"><button class="round" data-act="go" data-to="${editing ? `verlauf-${w.id}` : "start"}" aria-label="Back">${icon("back")}</button>
      <button class="round ${w.entries.length ? "solid-ice" : ""}" data-act="${editing ? "editDone" : "finish"}" aria-label="${editing ? "Done" : "Finish workout"}">${icon("check")}</button>
      <b>${editing ? dateField(w, "short") : dateText(w.startedAt, DAY.short)}</b>
      <div class="duo-pill">${!editing && html`<button class="${w.restOff ? "off" : ""}" data-act="timer" aria-label="Change rest" aria-describedby="rest-now">${icon(w.restOff ? "timerOff" : "timer")}<span id="rest-now" hidden>${restLabel(w)}</span></button>`}<button data-act="workoutMenu" aria-label="Workout options">${icon("more")}</button></div>
      ${!editing && html`<i class="progress" id="progress" style="width:${sets.length ? (done / sets.length) * 100 : 0}%"></i>`}</header>
    <section class="body"><div class="name"><h1>${workoutName(w)}</h1>${!editing && html`<span id="elapsed">${clock((Date.now() - Date.parse(w.startedAt)) / 1000)}</span>`}
        <p>${editing ? html`${timeField(w, "startedAt")} to ${timeField(w, "endedAt")}` : html`Started ${timeField(w, "startedAt")}`}</p></div>
      ${w.entries.map((entry, e) => entryCard(data, known, w, entry, e, editing))}
      <button class="btn wide ${w.entries.length ? "" : "primary"}" data-act="pickForWorkout">Add exercises</button>
      ${!editing && html`<button class="link quiet center" data-act="discard">Delete workout</button>`}</section>`;
}

const RECORD = { topWeight: "Heaviest weight", topReps: "Most reps", topSeconds: "Longest time" };
/** Werte für den Verlauf einer Übung, nur solche mit Daten: { topWeight: "Weight", ... } */
export function chartMetrics(data, ex) {
  const records = stats.records(data, ex.id);
  return Object.fromEntries(Object.entries(metricNames(ex)).filter(([k]) => records[k]));
}
export const metricText = (metric, v) => (metric === "topReps" ? `${fmt(v)} reps` : metric === "topSeconds" ? timeText(v) : `${fmt(v, metric === "e1rm" ? 1 : 2)} kg`);
const metricsFor = (type) => (type === "time" ? ["topSeconds"] : type === "bodyweight" ? ["topReps"] : ["topWeight"]);

/** 1st, 2nd, 3rd, 11th, 32nd */
const ordinal = (n) => `${fmt(n)}${{ one: "st", two: "nd", few: "rd", other: "th" }[new Intl.PluralRules("en", { type: "ordinal" }).select(n)]}`;

/** Zahl, die sich von from auf to weiterdreht. Nur Ziffern, die sich ändern, bewegen sich (flame.js). */
const rollingNumber = (from, to) => {
  const next = String(to), last = String(from).padStart(next.length, " ");
  return html`<span class="counter" aria-label="${to}">${[...next].map((digit, i) => (digit === last[i] ? html`<i>${digit}</i>` : html`<i class="turning" ${last[i] === " " ? "data-new=1" : ""}><b>${last[i]}</b><b>${digit}</b></i>`))}</span>`;
};
/** Wochenziel erreicht: einmal über den ganzen Bildschirm. Den Ablauf steuert celebrate() in party.js. */
const celebration = (number, week) => html`<div class="party"><div class="back"></div><div class="line"><div class="hold"></div><h2>Week ${rollingNumber(number - 1, number)}</h2></div>${week}</div>`;

/** Beide Wochenziele erreicht: dieselbe Feier mit der gemeinsamen Serie. */
export const togetherParty = (data, date) => { const { number } = together(data, date); return html`<div class="party for-two"><div class="back"></div><div class="line"><div class="hold"></div><h2>Together ${rollingNumber(number - 1, number)}</h2></div>${pairWeek(data, date)}</div>`; };

/** Direkt nach dem Beenden: das Wichtigste auf einen Blick. Die Flamme füllt sich mit jedem Training bis zum Wochenziel. */
export function finishedSummary(data, w, party) {
  const done = stats.finished(data), number = done.indexOf(w) + 1, moved = stats.lifted(exerciseMap(data), w), { number: week, count, goal, reached } = stats.weekLevel(data, new Date(w.startedAt)), both = data.partner && together(data, new Date(w.startedAt)).reached;
  return html`<section class="body first finished" data-from="${(count - 1) / goal}" data-to="${count / goal}">
      ${flames(data.partner ? pairLevel(data, new Date(w.startedAt)) : count / goal)}
      <h1>${both ? "Both goals reached" : reached ? "Weekly goal reached" : `${count} of ${goal} this week`}</h1><p>${number === 1 ? "Your first workout" : `Your ${ordinal(number)} workout`}</p>
      ${weekRow(done, w.startedAt, "inert")}
      <dl><div><dt>Duration</dt><dd>${minutes(w)} <small>min</small></dd></div>${moved > 0 && html`<div><dt>Lifted</dt><dd>${fmt(moved, 0)} <small>kg</small></dd></div>`}</dl>
      <button class="btn primary wide" data-act="go" data-to="start">Done</button><button class="link quiet center" data-act="details">Details</button></section>${party && count === goal && (both ? togetherParty(data, w.startedAt) : celebration(week, weekRow(done, w.startedAt, "inert")))}`;
}

export function history(data, w, back) {
  const known = exerciseMap(data), sets = w.entries.flatMap(workSets);
  // Die zweite Reihe hat drei Plätze. Ohne Gewicht oder Wiederholungen rückt die Zahl der Übungen nach.
  const figures = sets.length ? [["Sets", sets.length], ["Reps", sets.reduce((sum, s) => sum + (s.reps || 0), 0)], ["Lifted", stats.lifted(known, w), "kg"], ["Exercises", w.entries.length]].filter(([, value]) => value > 0).slice(0, 3) : [];
  return html`${top(workoutName(w), back)}
    <section class="body"><p class="lead">${dateField(w, "long")}</p>
      <dl class="figures thirds"><div><dt>Start</dt><dd>${timeField(w, "startedAt")}</dd></div><div><dt>End</dt><dd>${timeField(w, "endedAt")}</dd></div><div><dt>Duration</dt><dd><span id="duration">${minutes(w)}</span> <small>min</small></dd></div>${figures.map(([name, value, unit]) => html`<div><dt>${name}</dt><dd>${fmt(value, 0)}${unit && html` <small>${unit}</small>`}</dd></div>`)}</dl>
      ${w.entries.length > 0 && html`<h2>Exercises</h2><div class="lines">${w.entries.map((e) => html`<button class="row" data-act="go" data-to="uebung-${e.exerciseId}"><span><b>${exerciseName(known, e.exerciseId)}</b><small>${workSets(e).map((s) => setText(known.get(e.exerciseId)?.type, s)).join(", ") || "Warm-up only"}</small></span></button>`)}</div>`}
      <button class="btn wide" data-act="go" data-to="bearbeiten-${w.id}">Edit</button>
      <button class="link quiet center" data-act="deleteWorkout" data-id="${w.id}">Delete workout</button></section>`;
}

/* ---------- Eigenes Training bearbeiten ---------- */

/** Liste mit Griffen zum Verschieben. Supersätze sind ein eigener Block mit eigenem Griff, siehe sort.js. */
function sorter(items, known, row, rest = true) {
  const grip = (name) => html`<button class="grip" aria-label="Move ${name}">${icon("grip")}</button>`;
  const one = (item, i) => html`<div class="sort" data-i="${i}"><i class="bin">${icon("trash")}</i>${row(item, i)}${grip(exerciseName(known, item.exerciseId))}</div>`, blocks = [];
  for (let i = 0; i < items.length; i++) {
    const from = i;
    while (isLinked(items, i)) i++;
    const names = items.slice(from, i + 1);
    blocks.push(from === i ? one(items[i], i) : html`<div class="sort set-of">${rest ? html`<button class="super" data-act="supersetMenu" data-i="${from}">${icon("link")}Superset<small>${restOf(items, items[from]) > 0 && `Rest ${clock(restOf(items, items[from]))}`}</small></button>` : html`<p class="super">${icon("link")}Superset</p>`}${grip(`superset ${from + 1}`)}<div class="mates">${names.map((item, n) => one(item, from + n))}</div></div>`);
  }
  return html`<div class="sorter">${blocks}</div>`;
}

/** Das Menü des Trainings: Timer für die aktuelle Übung und alle Übungen zum Antippen und Verschieben. */
export function workoutMenu(data, w, live) {
  const known = exerciseMap(data);
  return html`<div class="head"><h2>${w.name}</h2><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
    ${sorter(w.entries, known, (item, i) => html`<button class="row" data-act="entryMenu" data-e="${i}"><span><b>${exerciseName(known, item.exerciseId)}</b><small>${plural(workSets(item).length, "set", "sets")}${live && !item.group && item.restSec > 0 && `, Rest ${clock(item.restSec)}`}</small></span></button>`, live)}
    <button class="btn wide" data-act="pickForWorkout">Add exercises</button>
    ${live && html`<button class="link quiet center" data-act="discard">Delete workout</button>`}`;
}

/** Das Drehrad hinter der Pausenzeit, für die Übung, die gerade dran ist. */
export function restSheet(data, w) {
  const now = currentEntry(w);
  return html`<div class="head"><div><h2>Rest</h2>${now && html`<p class="muted">${exerciseName(exerciseMap(data), now.exerciseId)}</p>`}</div><button class="round" data-act="closeSheet" aria-label="Close">${icon("close")}</button></div>
    <label class="row"><span><b>Timer</b><small>For this workout</small></span><input type="checkbox" class="switch" data-in="restOn" ${w.restOff ? "" : "checked"}></label>
    ${!w.restOff && wheel("now", restNow(w))}`;
}

export function plan(data, p, back) {
  const known = exerciseMap(data), muscles = stats.planMuscles(data, [p]);
  return html`${top("Workout", back)}
    <section class="body"><label class="field">Name<input id="plan-name" data-in="planName" value="${p.name}" maxlength="40" autocomplete="off"></label>
      ${p.items.length > 0 && sorter(p.items, known, (item, i) => html`<button class="row" data-act="planMenu" data-i="${i}"><span><b>${exerciseName(known, item.exerciseId)}</b><small>${targetText(item, known.get(item.exerciseId))}</small></span></button>`)}
      <button class="btn wide" data-act="pickForPlan">Add exercises</button>
      ${p.items.length > 0 && html`<div class="pair"><button class="btn" data-act="startPlan" data-id="${p.id}">Start workout</button><button class="btn primary" data-act="savePlan">Save</button></div>`}
      ${Object.keys(muscles).length > 0 && html`<h2>Muscles</h2>${muscleBars(muscles)}`}
      <button class="link quiet center" data-act="deletePlan" data-id="${p.id}">Delete workout</button></section>`;
}

/* ---------- Übungen ---------- */

export const chips = (active, act) => html`<div class="chips"><button data-act="${act}" data-m="" aria-pressed="${!active}">All</button>${Object.entries(MUSCLES).map(([k, name]) =>
  html`<button data-act="${act}" data-m="${k}" aria-pressed="${active === k}">${name}</button>`)}</div>`;

/** Ohne Muskelfilter stehen die häufigsten Übungen oben, mit Filter ist die Liste alphabetisch. */
export function exerciseRows(data, { q = "", muscle = "", without = null }, row) {
  const words = q.toLowerCase().split(/[\s,()-]+/).filter((w) => w && !["auf", "am", "an", "mit", "der", "dem", "im", "on", "the", "with"].includes(w));
  const trends = stats.trends(data), times = (e) => (muscle ? 0 : trends.get(e.id)?.length ?? 0);
  const list = allExercises(data).filter((e) => !e.archived && e.id !== without && (!muscle || e.muscle === muscle) && words.every((w) => `${e.name} ${e.equipment} ${MUSCLES[e.muscle]} ${e.alias ?? ""}`.toLowerCase().includes(w)))
    .sort((a, b) => times(b) - times(a) || a.name.localeCompare(b.name, "en"));
  if (!list.length) return html`<p class="empty">Nothing found</p>`;
  return html`<div class="lines">${list.map((e) => row(e, trends.get(e.id)))}</div>`;
}

/** Muskel und Gerät, das Gerät nur, wenn es nicht schon im Namen steht. */
export const exerciseHint = (e) => [MUSCLES[e.muscle], !e.name.includes(e.equipment) && e.equipment].filter(Boolean).join(", ");

/** Zeile mit Miniverlauf, sobald die Übung trainiert wurde. */
export function exerciseRow(e, values) {
  const last = values?.at(-1), value = last ? (e.type === "time" ? timeText(last) : e.type === "bodyweight" ? `${fmt(last)} reps` : `${fmt(last)} kg`) : "";
  return html`<button class="row" data-act="go" data-to="uebung-${e.id}"><span><b>${e.name}</b><small>${exerciseHint(e)}</small></span>${values ? html`<span class="trend">${sparkline(values)}<b>${value}</b></span>` : icon("next")}</button>`;
}

export const exercises = (data, filter) => html`<section class="body first">${areaHead("uebungen", "newExercise", "New exercise")}
  <input type="search" id="q" data-in="search" placeholder="Search exercise or equipment" aria-label="Search exercises" value="${filter.q}" autocomplete="off">
  ${chips(filter.muscle, "filter")}<div id="results">${exerciseRows(data, filter, exerciseRow)}</div></section>`;

const metricNames = ({ type, assist }) =>
  assist ? { topWeight: "Assistance" } : type === "time" ? { topSeconds: "Time" } : type === "bodyweight" ? { topReps: "Reps", topWeight: "Added weight" } : { topWeight: "Weight", e1rm: "Max strength" };

export function exercise(data, ex, metric, back) {
  const past = stats.exerciseHistory(data, ex.id), records = stats.records(data, ex.id), options = chartMetrics(data, ex);
  return html`${top(ex.name, back, ex.custom ? html`<button class="round" data-act="editExercise" data-id="${ex.id}" aria-label="Edit exercise">${icon("edit")}</button>` : "")}
    <section class="body"><p class="lead">${MUSCLES[ex.muscle]}${ex.secondary.length ? `, also ${ex.secondary.map((m) => MUSCLES[m]).join(" and ")}` : ""}</p>
      ${past.length ? html`<dl class="figures">${metricsFor(ex.type).filter((m) => records[m]).map((m) => html`<div><dt>${ex.assist ? "Least assistance" : RECORD[m]}</dt><dd>${metricText(m, records[m].value)}</dd><small>${dateText(records[m].date, { day: "numeric", month: "short", year: "numeric" })}</small></div>`)}</dl>
        <h2>History</h2>
        ${Object.keys(options).length > 1 && html`<div class="segments">${Object.entries(options).map(([k, name]) => html`<button data-act="metric" data-m="${k}" aria-pressed="${k === metric}">${name}</button>`)}</div>`}
        <div class="chart" id="chart"></div>`
      : html`<p class="empty">Not trained yet</p>`}
      ${past.length > 0 && html`<details><summary class="month"><span>Workouts</span><span>${past.length}×</span></summary><div class="lines">${past.slice().reverse().map((p) => html`<button class="row" data-act="go" data-to="verlauf-${p.workoutId}"><span><b>${dateText(p.date)}</b><small>${p.sets.map((s) => setText(ex.type, s)).join(", ")}</small></span>${icon("next")}</button>`)}</div></details>`}</section>`;
}

/* ---------- Statistik ---------- */

const PERIODS = { week: "Week", month: "Month", year: "Year", all: "All" };
const FIGURES = {
  count: ["Workouts", (s) => fmt(s.count)], minutes: ["Hours", (s) => hours(s.minutes)], volume: ["Lifted", (s) => `${fmt(s.volume, 0)} kg`],
};
const periodName = (kind, [from], offset) => {
  if (kind === "year") return String(from.getFullYear());
  if (kind === "month") return dateText(from, { month: "long", year: "numeric" });
  return offset === 0 ? "This week" : offset === 1 ? "Last week" : `${offset} weeks ago`;
};
/** Blättern in Zeiträumen. from: Beginn des gezeigten, vor das erste Training geht es nicht zurück. */
const pager = (act, label, atEnd, from, done) => html`<div class="pager"><button class="round" data-act="${act}" data-d="1" aria-label="Back" ${!done.length || from <= Date.parse(done[0].startedAt) ? "disabled" : ""}>${icon("back")}</button><h2>${label}</h2><button class="round" data-act="${act}" data-d="-1" aria-label="Next" ${atEnd ? "disabled" : ""}>${icon("next")}</button></div>`;

/** Balken je Muskel. muscles: { muskel: Sätze }, all: auch Muskeln ohne Sätze zeigen. */
const muscleBars = (muscles, all = false) => {
  const rows = Object.entries(MUSCLES).filter(([k]) => k !== "cardio" && (all || muscles[k])).map(([k, name]) => [name, muscles[k] ?? 0]).sort((a, b) => b[1] - a[1]), most = rows[0]?.[1] || 1;
  return html`<div class="bars">${rows.map(([name, n]) => html`<div class="${n ? "" : "none"}"><span>${name}</span><div><i style="width:${(n / most) * 100}%"></i></div><b>${fmt(n, 1)}</b></div>`)}</div>`;
};
const perWeek = (muscles, weeks) => Object.fromEntries(Object.entries(muscles).map(([k, n]) => [k, n / weeks]));

/** "+2", "−12 min" oder "=" gegenüber dem Zeitraum davor. */
const change = (now, then, show) => {
  const [a, b] = [show(now), show(then)];
  return a === b ? "=" : `${now > then ? "+" : "−"}${show(Math.abs(now - then))}`;
};
const hours = (min) => `${Math.floor(Math.round(min) / 60)}:${String(Math.round(min) % 60).padStart(2, "0")}`;
/** Kacheln der Statistik: Name, Einheit, Zahl als Text. */
const TILES = {
  count: ["Workouts", "", (n) => fmt(n)], minutes: ["Hours", "", hours],
  average: ["Average", " min", (n) => fmt(n, 0)], volume: ["Lifted", " kg", (n) => fmt(n, 0)],
};
const partLabel = (kind, [from, to]) => {
  if (kind !== "month") return dateText(from, kind === "week" ? { weekday: "short" } : { month: "narrow" });
  const first = from.getDate(), last = new Date(to - 1).getDate();
  return first === last ? first : `${first}–${last}`;
};

/** state: { kind, offset (gewählter Zeitraum), metric (was die Balken zeigen, null: passend zum Zeitraum) } */
export function statistics(data, state) {
  const { kind, offset } = state, now = new Date(), done = stats.finished(data);
  if (!done.length) return html`${top("Stats", "start")}<p class="empty">No workouts yet</p>`;
  const segments = html`<div class="segments">${Object.entries(PERIODS).map(([k, name]) => html`<button data-act="statKind" data-m="${k}" aria-pressed="${k === kind}">${name}</button>`)}</div>`;
  if (kind === "all") return html`${top("Stats", "start")}<section class="body">${segments}${overallStats(data, now)}</section>`;

  const metric = state.metric ?? (kind === "week" ? "minutes" : "count"), show = TILES[metric][2];
  const range = stats.period(kind, offset, now), earlier = stats.period(kind, offset + 1, now), sum = stats.summary(data, range), then = stats.summary(data, stats.before(kind, offset, now));
  const compared = stats.summary(data, earlier).count > 0, name = periodName(kind, range, offset), earlierName = periodName(kind, earlier, offset + 1);
  const values = (r) => stats.parts(kind, r).map((part) => ({ part, value: stats.summary(data, part)[metric] }));
  const bars = values(range), old = compared ? values(earlier) : [], most = Math.max(...bars.map((b) => b.value), ...old.map((b) => b.value)) || 1;
  // Im Jahr ist über zwölf Balken nur für kurze Zahlen Platz.
  const label = (n) => (!n ? "" : kind !== "year" ? show(n) : metric === "minutes" ? fmt(n / 60, 0) : metric === "volume" ? "" : show(n));
  return html`${top("Stats", "start")}<section class="body">${segments}
    ${pager("statPage", name, offset === 0, range[0], done)}
    <div class="tiles">${Object.entries(TILES).map(([k, [title, unit, text]]) => html`<button data-act="statMetric" data-m="${k}" aria-pressed="${k === metric}"><span><small>${title}</small>${compared && (k !== "average" || (sum.count > 0 && then.count > 0)) && html`<em class="${sum[k] > then[k] ? "up" : ""}">${change(sum[k], then[k], text)}</em>`}</span><b>${text(sum[k])}${unit && html`<small>${unit}</small>`}</b></button>`)}</div>
    ${compared && html`<p class="versus">${offset ? `Compared with ${earlierName.replace("Last", "last")}` : `Compared with this time last ${kind}`}</p>`}
    <div class="parts" role="img" aria-label="${TILES[metric][0]}, ${bars.map((b) => `${partLabel(kind, b.part)} ${show(b.value)}`).join(", ")}">${Array.from({ length: Math.max(bars.length, old.length) }, (_, i) => html`<div class="${bars[i] && now >= bars[i].part[0] && now < bars[i].part[1] ? "now" : ""}"><b>${label(bars[i]?.value)}</b><span>${compared && html`<i class="old" style="height:${((old[i]?.value ?? 0) / most) * 100}%"></i>`}<i style="height:${((bars[i]?.value ?? 0) / most) * 100}%"></i></span><small>${partLabel(kind, (bars[i] ?? old[i]).part)}</small></div>`)}</div>
    ${compared && html`<div class="legend"><span><i></i>${name.replace(/ \d+$/, "")}</span><span><i class="old"></i>${earlierName.replace(/ \d+$/, "")}</span></div>`}
    ${sum.count > 0 && html`<h2>Sets per muscle${kind !== "week" && " a week"}</h2>${muscleBars(kind === "week" ? sum.muscles : perWeek(sum.muscles, stats.weeksIn(data, range, now)), true)}`}</section>`;
}

/** Allgemeine Zahlen über alle Trainings. */
function overallStats(data, now) {
  const all = stats.overall(data, now), exercise = exerciseMap(data).get(all.exerciseId);
  const rows = [
    ["Workouts a week", fmt(all.perWeek, 1)], ["Sets a workout", fmt(all.sets / all.count, 0)],
    ["Longest streak", plural(all.streak, "week", "weeks")], ["Favourite day", dateText(new Date(2026, 1, 1 + all.day), { weekday: "long" })], exercise && ["Favourite exercise", exercise.name],
  ].filter(Boolean);
  return html`<dl class="totals">${Object.entries(TILES).map(([k, [title, unit, text]]) => html`<div><dt>${title}</dt><dd>${text(all[k])}${unit && html`<small>${unit}</small>`}</dd></div>`)}</dl>
    <div class="box facts">${rows.map(([k, n]) => html`<div class="row"><span>${k}</span><b>${n}</b></div>`)}</div>
    <div class="box"><h2>Sets per muscle a week</h2>${muscleBars(perWeek(all.muscles, stats.weeksIn(data, [new Date(0), now], now)), true)}</div>`;
}

/* ---------- Plan aus mehreren eigenen Trainings ---------- */

/** Die Trainings im Plan. Ohne eigene Auswahl sind es die ersten drei. */
export const inPlan = (data) => (Array.isArray(data.settings.plan) ? data.plans.filter((p) => data.settings.plan.includes(p.id)) : data.plans.slice(0, 3));
const TOTAL_MUSCLES = Object.keys(MUSCLES).length - 1;
const planCard = (data) => {
  const missing = stats.missingMuscles(stats.planMuscles(data, inPlan(data))).length;
  return html`<button class="card plan-card" data-act="go" data-to="plan"><span><b>Plan</b><small>${missing ? `${TOTAL_MUSCLES - missing} of ${TOTAL_MUSCLES} muscles` : "All muscles"}</small>${icon("next")}</span></button>`;
};
export function combined(data) {
  const chosen = inPlan(data), muscles = stats.planMuscles(data, chosen), missing = stats.missingMuscles(muscles);
  return html`${top("Plan", "trainings")}<section class="body">
    <div class="lines">${data.plans.map((p) => html`<button class="row" data-act="togglePlan" data-id="${p.id}" aria-pressed="${chosen.includes(p)}"><span><b>${p.name}</b></span><i class="mark">${chosen.includes(p) && icon("check")}</i></button>`)}</div>
    ${chosen.length > 0 && html`<h2>${missing.length ? "Missing" : "All muscles covered"}</h2>
    ${missing.length > 0 && html`<div class="wrap missing">${missing.map((m) => html`<button data-act="showMuscle" data-m="${m}">${MUSCLES[m]}</button>`)}</div>`}
    ${missing.length < TOTAL_MUSCLES && html`<h2>Sets per muscle</h2>${muscleBars(muscles)}`}`}</section>`;
}

/* ---------- Einstellungen ---------- */

/** Farben der App, die Werte stehen in style.css. */
const COLORS = { blue: "Ice blue", mint: "Mint", peach: "Peach", red: "Red", pink: "Pink", lavender: "Lavender" };

export function settings(data, persistent) {
  const s = data.settings;
  const stepper = (key, label, unit, step, min, max) => html`<div class="row"><span><b>${label}</b></span><div class="stepper"><button class="round" data-act="step" data-key="${key}" data-d="${-step}" data-min="${min}" data-max="${max}" aria-label="Decrease ${label}">−</button><output>${fmt(s[key])}${unit}</output><button class="round" data-act="step" data-key="${key}" data-d="${step}" data-min="${min}" data-max="${max}" aria-label="Increase ${label}">+</button></div></div>`;
  return html`${top("Settings", "start")}<section class="body">
    <div class="lines">${stepper("weekGoal", "Workouts per week", "", 1, 1, 7)}
      <label class="row"><span><b>Timer starts automatically</b></span><input type="checkbox" class="switch" id="autoRest" data-in="toggle" data-key="autoRest" ${s.autoRest ? "checked" : ""}></label>
      <label class="row"><span><b>Sound when rest ends</b></span><input type="checkbox" class="switch" id="sound" data-in="toggle" data-key="sound" ${s.sound ? "checked" : ""}></label>
      <div class="colors"><b>Colour</b><div>${Object.entries(COLORS).map(([k, name]) => html`<button data-act="color" data-color="${k}" aria-pressed="${k === s.color}" aria-label="${name}">${icon("check")}</button>`)}</div></div>
      <button class="row" data-act="partner"><span><b>Partner</b></span>${data.partner || data.invited ? html`<output>${data.partner?.name ?? "Invite sent"}</output>` : icon("next")}</button></div>
    <h2 class="only-real">Backup</h2>${s.lastBackup && html`<p class="muted only-real">Last saved: ${ago(s.lastBackup)}</p>`}
    ${!persistent && html`<p class="note">This browser is not saving anything permanently right now.</p>`}
    <div class="stack only-real"><button class="btn primary" data-act="backup">Save backup</button><label class="btn">Restore backup<input type="file" id="restore" data-in="restore" accept=".json,application/json" hidden></label></div>
    <button class="link quiet center only-real" data-act="wipe">Delete all data</button></section>`;
}

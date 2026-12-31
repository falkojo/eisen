// Datenmodell. Alles ist reines JSON und damit unabhängig vom Speicherort.
//
// data    { version, customExercises[], exerciseNotes{}, exerciseDefaults{}, plans[], workouts[], active: workout|null, settings }
// plan    { id, name, items: [{ exerciseId, sets, repsMin, repsMax, restSec, warmup, group? }] }
//         repsMin/repsMax sind bei Zeitübungen Sekunden, 0 heißt kein Ziel. warmup: Anzahl Aufwärmsätze.
//         group: gleiche Kennung bei benachbarten Übungen = Supersatz.
//         exerciseDefaults hat pro Übung dieselben Felder wie ein Planeintrag.
// workout { id, planId|null, name, goal? (Wochenziel beim Beenden), startedAt, endedAt|null (ISO), day? (nur laufend, siehe planDay), entries: [{ exerciseId, restSec, note, sets[], group? }] }
// set     { weight (kg), reps, seconds (null: noch leer), done, warmup?, blank?, doneAt? (ms) }
//         blank: ohne Werte abgehakt. Zählt als Satz, aber nicht für letztes Mal, Bestwerte und Kurven.
//         Aufwärmsätze zählen in keiner Statistik.
import { EXERCISES, MUSCLES, OLD_EQUIPMENT } from "./exercises.js";

const uid = () => globalThis.crypto.randomUUID();

export const DEFAULT_SETTINGS = { color: "blue", weekGoal: 3, sound: true, lastBackup: null, autoRest: true };
/** Startwerte einer Übung, bis im Plan oder Training etwas anderes eingestellt wird. */
const START = { sets: 3, repsMin: 0, repsMax: 0, restSec: 120, warmup: 0 };

export const emptyData = () => ({
  version: 1, customExercises: [], exerciseNotes: {}, exerciseDefaults: {}, plans: [], workouts: [], active: null,
  settings: { ...DEFAULT_SETTINGS },
});

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const num = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
const text = (x) => (typeof x === "string" ? x : "");
const isDate = (x) => typeof x === "string" && !Number.isNaN(Date.parse(x));

/** In offenen Sätzen bleiben leere Felder leer. */
const value = (s, key) => (s.done !== true && s[key] === null ? null : num(s[key]));

const cleanWorkout = (w) => {
  if (!isObject(w) || !w.id || !isDate(w.startedAt) || !Array.isArray(w.entries)) return null;
  return {
    ...w, id: String(w.id), name: w.name === "Freies Training" ? "Workout" : text(w.name) || "Workout", endedAt: isDate(w.endedAt) ? w.endedAt : null,
    entries: tidyGroups(w.entries.filter((e) => isObject(e) && e.exerciseId && Array.isArray(e.sets)).map((e) => ({
      ...e, exerciseId: String(e.exerciseId), restSec: num(e.restSec), note: text(e.note),
      sets: e.sets.filter(isObject).map((s) =>
        ({ ...s, weight: value(s, "weight"), reps: value(s, "reps"), seconds: value(s, "seconds"), done: s.done === true })),
    }))),
  };
};

const cleanTargets = (i) => ({ sets: num(i.sets) || 3, repsMin: num(i.repsMin), repsMax: num(i.repsMax), restSec: num(i.restSec), warmup: Math.min(10, num(i.warmup)) });

/** goals: ab welcher Woche welches Wochenziel gilt (setWeekGoal), älteste zuerst. */
const cleanSettings = ({ goals, ...settings }) => (Array.isArray(goals)
  ? { ...settings, goals: goals.filter((g) => isObject(g) && isDate(g.from) && g.goal > 0).sort((a, b) => (a.from < b.from ? -1 : 1)) } : settings);

/** Prüft geladene Daten oder ein Backup und ergänzt fehlende Felder. Wirft bei fremden Dateien. */
export function normalize(raw) {
  if (!isObject(raw) || !Array.isArray(raw.plans) || !Array.isArray(raw.workouts)) throw new Error("Kein gültiges Backup");
  if (raw.version > 1) throw new Error("Backup stammt aus einer neueren Version");
  const base = emptyData();
  const active = cleanWorkout(raw.active);
  return {
    ...base,
    customExercises: (Array.isArray(raw.customExercises) ? raw.customExercises : [])
      .filter((e) => isObject(e) && e.id && e.name && MUSCLES[e.muscle])
      .map((e) => ({
        ...e, id: String(e.id), name: String(e.name), custom: true, equipment: OLD_EQUIPMENT[e.equipment] ?? text(e.equipment),
        secondary: Array.isArray(e.secondary) ? e.secondary.filter((m) => MUSCLES[m] && m !== e.muscle) : [],
        type: ["weight", "bodyweight", "time"].includes(e.type) ? e.type : "weight",
      })),
    exerciseNotes: isObject(raw.exerciseNotes) ? raw.exerciseNotes : {},
    exerciseDefaults: Object.fromEntries(Object.entries(isObject(raw.exerciseDefaults) ? raw.exerciseDefaults : {}).filter(([, v]) => isObject(v)).map(([id, v]) => [id, cleanTargets(v)])),
    plans: raw.plans.filter((p) => isObject(p) && p.id && Array.isArray(p.items)).map((p) => ({
      ...p, id: String(p.id), name: text(p.name) || "Workout",
      items: tidyGroups(p.items.filter((i) => isObject(i) && i.exerciseId).map((i) => ({
        exerciseId: String(i.exerciseId), ...cleanTargets(i), ...(typeof i.group === "string" && { group: i.group }),
      }))),
    })),
    workouts: raw.workouts.map(cleanWorkout).filter((w) => w && w.endedAt),
    active: active && !active.endedAt ? active : null,
    settings: cleanSettings({ ...base.settings, ...(isObject(raw.settings) ? raw.settings : {}) }),
  };
}

export const allExercises = (data) => [...EXERCISES, ...data.customExercises];
export const exerciseMap = (data) => new Map(allExercises(data).map((e) => [e.id, e]));

export const newExercise = ({ name, muscle, secondary = [], equipment = "", type = "weight", note = "" }) =>
  ({ id: uid(), name, muscle, secondary, equipment, type, note, custom: true });

export const newPlan = (name, items = []) => ({
  id: uid(), name,
  items: items.map((i) => ({ ...START, ...i })),
});

/** Vorgaben einer Übung: eigene Werte der Übung, sonst die Startwerte. */
export function targets(data, exerciseId) {
  const own = data.exerciseDefaults[exerciseId], ex = exerciseMap(data).get(exerciseId);
  if (own) return { ...own };
  if (ex?.muscle === "cardio") return { ...START, sets: 1, restSec: 0 };
  return { ...START };
}

/** Erledigte Sätze der Übung aus dem letzten abgeschlossenen Training, sonst []. */
export function lastSets(data, exerciseId, before = Infinity, warmup = false) {
  let best = null;
  for (const w of data.workouts) {
    const t = Date.parse(w.startedAt);
    if (!w.endedAt || t >= before || (best && t <= best.t)) continue;
    const sets = doneSets(w, exerciseId, warmup);
    if (sets.length) best = { t, sets };
  }
  return best ? best.sets : [];
}

/** Arbeitssätze einer Übung, also ohne Aufwärmen. doneSets liefert nur Sätze mit Werten. */
export const workSets = (entry) => entry.sets.filter((s) => !s.warmup);
export const doneSets = (workout, exerciseId, warmup = false) =>
  workout.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done && !s.blank && !!s.warmup === warmup));

/* Supersätze: benachbarte Einträge mit gleicher group. Gilt für Pläne und Trainings. */

/** Entfernt Gruppen, die nicht mehr aus mindestens zwei Nachbarn bestehen. */
export function tidyGroups(list) {
  const used = new Set();
  for (let i = 0, j; i < list.length; i = j) {
    const id = list[i].group;
    for (j = i + 1; j < list.length && id && list[j].group === id;) j++;
    const next = j - i < 2 ? null : used.has(id) ? uid() : id;
    for (const x of list.slice(i, j)) if (next) x.group = next; else delete x.group;
    used.add(next);
  }
  return list;
}
export const isLinked = (list, i) => !!list[i]?.group && list[i].group === list[i + 1]?.group;
/** Verbindet Eintrag i mit dem nächsten oder trennt sie wieder. */
export function toggleLink(list, i) {
  const a = list[i].group, b = list[i + 1].group, id = uid();
  if (isLinked(list, i)) for (let j = i + 1; j < list.length && list[j].group === a; j++) list[j].group = id;
  else list.forEach((x, j) => { if (j === i || j === i + 1 || (a && x.group === a) || (b && x.group === b)) x.group = id; });
  tidyGroups(list);
}
/** Die Übung selbst und alle, die mit ihr im Supersatz stehen. */
export const matesOf = (list, item) => list.filter((x) => x === item || (item?.group && x.group === item.group));
/** Pause einer Übung, im Supersatz die längste der Gruppe. */
export const restOf = (entries, entry) => Math.max(0, ...matesOf(entries, entry).map((x) => x.restSec));
/** Die Pause, die gerade gilt, 0 für keine. w.restOff schaltet sie für das ganze Training aus. */
export const restNow = (w) => (w.restOff ? 0 : restOf(w.entries, currentEntry(w)));
/** Zeit für den Timer-Knopf: die Pause der Übung, ohne eine solche die zuletzt eingestellte. */
export const timerSec = (data, w) => restOf(w.entries, currentEntry(w)) || data.settings.timerSec || START.restSec;
/** Die Übung, die gerade dran ist: die zuletzt trainierte, solange sie offene Sätze hat, sonst die nächste offene. */
export function currentEntry({ entries }) {
  const open = (x) => workSets(x).some((s) => !s.done), doneAt = (x) => Math.max(0, ...x.sets.map((s) => (s.done && s.doneAt) || 0));
  const last = entries.reduce((a, b) => (doneAt(b) > (a ? doneAt(a) : 0) ? b : a), null), at = entries.indexOf(last);
  if (!last || open(last)) return last ?? entries.find(open) ?? entries[0];
  return entries.find((x) => last.group && x.group === last.group && open(x)) ?? [...entries.slice(at + 1), ...entries.slice(0, at)].find(open) ?? last;
}
/** Nächste Übung im Supersatz, die in derselben Runde noch offen ist, sonst undefined. */
export function nextInSuperset(entries, entry, set) {
  if (!entry.group) return undefined;
  const round = workSets(entry).indexOf(set), mates = entries.filter((x) => x.group === entry.group), at = mates.indexOf(entry);
  return [...mates.slice(at + 1), ...mates.slice(0, at)].find((x) => workSets(x)[round] && !workSets(x)[round].done);
}

/** Neues Training aus einem Plan (oder leer), mit leeren Sätzen. */
export function startWorkout(data, plan = null, now = new Date()) {
  return {
    id: uid(), planId: plan?.id ?? null, name: plan?.name ?? "Workout",
    startedAt: now.toISOString(), endedAt: null,
    entries: (plan?.items ?? []).map((item) => newEntry(data, item, now)),
  };
}

/** Übung für ein laufendes Training. `item` wie in einem Plan, Fehlendes kommt aus den Vorgaben. */
export function newEntry(data, item, now = new Date()) {
  const lastWarm = lastSets(data, item.exerciseId, now.getTime(), true);
  const last = lastSets(data, item.exerciseId, now.getTime()), want = { ...targets(data, item.exerciseId), ...item };
  return {
    exerciseId: item.exerciseId, restSec: want.restSec, note: "", ...(item.group && { group: item.group }),
    ...(item.repsMin && { repsMin: want.repsMin, repsMax: want.repsMax }), // Ein Ziel gibt es nur aus einem Plan.
    sets: [...Array.from({ length: item.warmup ?? (last.length ? lastWarm.length : want.warmup) }, warmupSet), ...Array.from({ length: item.sets ?? (last.length || want.sets) }, emptySet)],
  };
}

/** Ziel und Aufwärmsätze passen nur zu Übungen, die gleich gezählt werden: Wiederholungen, Sekunden oder Minuten. */
const unitOf = (ex) => (ex?.type !== "time" ? "reps" : ex.muscle === "cardio" ? "min" : "sec");

/** Planeintrag mit anderer Übung und denselben Einstellungen. */
export function replaceItem(data, item, exerciseId) {
  const known = exerciseMap(data), unit = unitOf(known.get(exerciseId)), same = unit === unitOf(known.get(item.exerciseId));
  return { ...item, exerciseId, ...(!same && { repsMin: 0, repsMax: 0 }), ...(unit !== "reps" && { warmup: 0 }) };
}
/**
 * Dasselbe im laufenden Training: { fresh, kept }. fresh bekommt die noch offenen Sätze, leer. kept behält die
 * erledigten für die alte Übung und ist null, wenn es keine gibt. War schon alles erledigt, zählen alle Sätze neu.
 */
export function replaceEntry(data, entry, exerciseId, now = new Date()) {
  const done = entry.sets.filter((s) => s.done), open = workSets(entry).filter((s) => !s.done).length, sets = open || workSets(entry).length;
  const { repsMin = 0, repsMax = 0, restSec, group } = entry, warmup = open ? entry.sets.filter((s) => s.warmup && !s.done).length : 0;
  const { group: _, ...rest } = entry;
  return {
    fresh: newEntry(data, replaceItem(data, { exerciseId: entry.exerciseId, sets, warmup, restSec, repsMin, repsMax, group }, exerciseId), now),
    kept: done.length ? { ...rest, sets: done } : null,
  };
}

/**
 * Dasselbe in einem gespeicherten Training: Es wurde eine andere Übung gemacht, die Sätze bleiben. Werte, die zur neuen
 * nicht passen (Sekunden, Gewicht bei Körpergewicht), fallen weg, der Satz zählt dann ohne sie.
 */
export function replaceSaved(data, entry, exerciseId) {
  const known = exerciseMap(data), old = known.get(entry.exerciseId), ex = known.get(exerciseId), same = old?.type === ex?.type && !!old?.assist === !!ex?.assist;
  const onlyReps = ex?.type === "bodyweight" && !ex.assist && unitOf(old) === "reps", { warmup, ...fresh } = replaceItem(data, entry, exerciseId);
  const sets = entry.sets.filter((s) => !s.warmup || unitOf(ex) === "reps").map(({ sure, ...s }) => {
    if (s.warmup || same) return s;
    if (onlyReps && s.reps) return { ...s, weight: 0 };
    const reps = unitOf(ex) === "reps" && s.reps;
    setBlank(s, true);
    // Die Wiederholungen bleiben im Feld stehen. Kommt das Gewicht dazu, zählt der Satz voll.
    return reps ? { ...s, reps } : s;
  });
  if (!sets.length) { sets.push({ ...emptySet(), done: true }); setBlank(sets[0], true); }
  return { ...fresh, sets };
}

/** Offener Satz. null heißt: noch nichts eingetragen. */
export const emptySet = () => ({ weight: null, reps: null, seconds: null, done: false });
/**
 * Werte, die blass in leeren Feldern stehen. Ist nur ein Teil eingetragen, übernimmt der Haken den Rest: derselbe Satz vom letzten Mal (last aus lastSets), sonst der letzte
 * von damals, ohne ein letztes Mal der vorige Satz von heute. undefined, wenn es nichts gibt.
 */
export function suggestion(last, entry, set) {
  const sets = workSets(entry), n = sets.indexOf(set);
  return last[n] ?? last.at(-1) ?? sets.slice(0, n).findLast((s) => s.done && !s.blank);
}
/** In diesem Satz steht noch nichts. Der Haken gilt dann ohne Werte. */
export const isEmpty = (type, set) => (type === "time" ? !set.seconds : set.weight === null && !set.reps);
/** Macht aus einem leeren Satz einen ohne Werte (on) oder öffnet ihn wieder. */
export function setBlank(set, on) {
  if (on) Object.assign(set, { weight: 0, reps: 0, seconds: 0, blank: true });
  else if (set.blank) { Object.assign(set, emptySet(), { weight: set.weight || null }); delete set.blank; }
}
/** Füllt leere Felder eines Satzes. Liefert das erste Feld, für das ein Wert fehlt, sonst null. Verändert dann nichts. */
export function fillSet(type, set, from) {
  const keys = type === "time" ? ["seconds"] : ["weight", "reps"], values = {};
  for (const k of keys) {
    const value = set[k] ?? from?.[k] ?? (type === "bodyweight" && k === "weight" ? 0 : null);
    if (value === null || (k !== "weight" && !value)) return k;
    values[k] = value;
  }
  Object.assign(set, { weight: 0, reps: 0, seconds: 0 }, values);
  return null;
}

const HEAVY = 500;
/**
 * Vermutlich vertippt: Das Gewicht liegt weit über allem, was bei dieser Übung bisher vorkam, oder ohne Vergleich über
 * 500 kg. Liefert { best } mit dem bisher höchsten Gewicht (0 ohne), sonst null. set.sure merkt sich ein bestätigtes Gewicht.
 */
export function oddWeight(data, w, entry, set) {
  if (set.warmup || !set.weight || set.sure === set.weight) return null;
  const today = entry.sets.filter((s) => s !== set && s.done && (s.sure === s.weight || s.weight <= HEAVY));
  const before = data.workouts.filter((x) => x.endedAt && x.id !== w.id).flatMap((x) => doneSets(x, entry.exerciseId));
  const best = Math.max(0, ...[...before, ...today].map((s) => s.weight));
  return (best ? set.weight > best * 3 && set.weight > best + 20 : set.weight > HEAVY) ? { best } : null;
}

/** Aufwärmsatz: wird nur abgehakt, ohne Gewicht und Wiederholungen. */
export const warmupSet = () => ({ weight: 0, reps: 0, seconds: 0, done: false, warmup: true });

const LONGEST = 12 * 3600000, wholeMinute = (t) => Math.floor(t / 60000) * 60000;
/**
 * Setzt Beginn oder Ende auf eine Uhrzeit "15:45". Der Tag bleibt, außer das Training geht über Mitternacht.
 * Liefert false und ändert nichts, wenn die Zeit in der Zukunft läge, das Ende vor dem Beginn oder mehr als 12 Stunden dazwischen.
 */
export function setTime(w, key, text, now = new Date()) {
  const [hour, minute] = text.split(":").map(Number), old = new Date(w[key]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return false;
  for (const day of [0, -1, 1]) {
    const t = new Date(old.getFullYear(), old.getMonth(), old.getDate() + day, hour, minute).getTime();
    const start = key === "startedAt" ? t : wholeMinute(Date.parse(w.startedAt)), end = key === "endedAt" ? t : w.endedAt ? Date.parse(w.endedAt) : now.getTime();
    if (end < start || end > now.getTime() || end - start > LONGEST) continue;
    w[key] = new Date(key === "endedAt" ? Math.max(t, Date.parse(w.startedAt)) : t).toISOString();
    return true;
  }
  return false;
}

/**
 * Legt ein beendetes Training auf einen anderen Tag "2026-12-28", Uhrzeit und Dauer bleiben. Heute zu einer Uhrzeit, die
 * noch kommt, endet es jetzt. Liefert false und ändert nichts, wenn der Tag in der Zukunft liegt oder keiner ist.
 */
export function setDate(w, text, now = new Date()) {
  const [year, month, day] = text.split("-").map(Number), old = new Date(w.startedAt), length = Date.parse(w.endedAt) - old;
  if (!(year > 1999) || !month || !day || new Date(year, month - 1, day) > now) return false;
  const start = new Date(year, month - 1, day, old.getHours(), old.getMinutes(), old.getSeconds(), old.getMilliseconds()).getTime(), end = Math.min(start + length, now.getTime());
  w.startedAt = new Date(end - length).toISOString(); w.endedAt = new Date(end).toISOString();
  return true;
}

/**
 * Anderer Tag "2026-12-28" für das laufende Training. Beginn, Dauer und Pausen laufen unverändert weiter, erst beim
 * Beenden wandert es dorthin (moveWorkout in stats.js). Liefert false und ändert nichts, wenn der Tag in der Zukunft liegt oder keiner ist.
 */
export function planDay(w, text, now = new Date()) {
  if (!setDate({ startedAt: w.startedAt, endedAt: now.toISOString() }, text, now)) return false;
  if (new Date(`${text}T12:00`).toDateString() === new Date(w.startedAt).toDateString()) delete w.day; else w.day = text;
  return true;
}

/** Beendet ein Training und verwirft nicht erledigte Sätze. Verändert das Original nicht. */
export const finishWorkout = (workout, now = new Date()) => ({
  ...workout, endedAt: now.toISOString(),
  entries: tidyGroups(workout.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length)),
});

/**
 * Schließt das Bearbeiten eines gespeicherten Trainings ab, verändert es direkt. Anders als beim Beenden fällt nichts
 * Offenes raus: Es zählt mit seinen Werten, ganz leere Sätze ohne Werte. Nur Übungen ohne einen einzigen Satz gehen.
 */
export function keepOpenSets(data, w) {
  const known = exerciseMap(data), before = Date.parse(w.startedAt);
  for (const entry of w.entries) for (const set of entry.sets) {
    if (set.done) continue;
    const type = known.get(entry.exerciseId)?.type ?? "weight";
    if (!set.warmup) {
      if (isEmpty(type, set)) setBlank(set, true);
      else if (fillSet(type, set, suggestion(lastSets(data, entry.exerciseId, before), entry, set))) {
        Object.assign(set, { weight: set.weight ?? 0, reps: set.reps ?? 0, seconds: set.seconds ?? 0 });
        if (!set.reps) set.blank = true;
      }
    }
    set.done = true;
  }
  w.entries = tidyGroups(w.entries.filter((e) => e.sets.length));
}

/**
 * Ergänzt ein gespeichertes Training um die Übungen seiner Vorlage, die fehlen, in deren Reihenfolge. Vorhandenes bleibt,
 * wie es ist. Neue Sätze sind abgehakt, aber ohne Werte.
 */
export function fillFromPlan(data, w, plan) {
  const rest = [...w.entries], start = new Date(w.startedAt);
  const entries = plan.items.map((item) => {
    const at = rest.findIndex((e) => e.exerciseId === item.exerciseId);
    if (at >= 0) return rest.splice(at, 1)[0];
    const entry = newEntry(data, item, start);
    for (const set of entry.sets) { if (!set.warmup) setBlank(set, true); set.done = true; }
    return entry;
  });
  w.entries = tidyGroups([...entries, ...rest]);
}

/** Einmalige Ergänzung vom 31.12.2026, auf Wunsch: das Training "Full Body A" vom 29.12. Danach nie wieder. */
export function fillOnce(data) {
  if (data.settings.filledOnce) return;
  data.settings.filledOnce = true;
  const named = (x) => x?.name.trim().toLowerCase() === "full body a", planOf = (w) => data.plans.find((p) => p.id === w.planId) ?? data.plans.find(named);
  const w = data.workouts.findLast((x) => new Date(x.startedAt).toDateString() === new Date(2026, 11, 29).toDateString() && (named(x) || named(planOf(x))));
  const plan = w && planOf(w);
  if (plan) fillFromPlan(data, w, plan);
}

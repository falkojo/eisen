// Datenmodell. Alles ist reines JSON und damit unabhängig vom Speicherort.
//
// data    { version, customExercises[], exerciseNotes{}, exerciseDefaults{}, plans[], workouts[], active: workout|null, settings }
// plan    { id, name, items: [{ exerciseId, sets, repsMin, repsMax, restSec, warmup, group? }] }
//         repsMin/repsMax sind bei Zeitübungen Sekunden. warmup: Anzahl Aufwärmsätze.
//         group: gleiche Kennung bei benachbarten Übungen = Supersatz.
//         exerciseDefaults hat pro Übung dieselben Felder wie ein Planeintrag.
// workout { id, planId|null, name, startedAt, endedAt|null (ISO), entries: [{ exerciseId, restSec, note, sets[], group? }] }
// set     { weight (kg), reps, seconds, done, warmup?, doneAt? (ms) }
//         Aufwärmsätze zählen in keiner Statistik.
import { EXERCISES, MUSCLES } from "./exercises.js";

const uid = () => globalThis.crypto.randomUUID();

export const DEFAULT_SETTINGS = { weekGoal: 3, barWeight: 20, sound: true, lastBackup: null, autoRest: true, sets: 3, repsMin: 8, repsMax: 12, restSec: 120 };

export const emptyData = () => ({
  version: 1, customExercises: [], exerciseNotes: {}, exerciseDefaults: {}, plans: [], workouts: [], active: null,
  settings: { ...DEFAULT_SETTINGS },
});

const isObject = (x) => x !== null && typeof x === "object" && !Array.isArray(x);
const num = (x) => (Number.isFinite(x) && x >= 0 ? x : 0);
const text = (x) => (typeof x === "string" ? x : "");
const isDate = (x) => typeof x === "string" && !Number.isNaN(Date.parse(x));

const cleanWorkout = (w) => {
  if (!isObject(w) || !w.id || !isDate(w.startedAt) || !Array.isArray(w.entries)) return null;
  return {
    ...w, id: String(w.id), name: text(w.name) || "Training", endedAt: isDate(w.endedAt) ? w.endedAt : null,
    entries: tidyGroups(w.entries.filter((e) => isObject(e) && e.exerciseId && Array.isArray(e.sets)).map((e) => ({
      ...e, exerciseId: String(e.exerciseId), restSec: num(e.restSec), note: text(e.note),
      sets: e.sets.filter(isObject).map((s) =>
        ({ ...s, weight: num(s.weight), reps: num(s.reps), seconds: num(s.seconds), done: s.done === true })),
    }))),
  };
};

const cleanTargets = (i) => ({ sets: num(i.sets) || 3, repsMin: num(i.repsMin), repsMax: num(i.repsMax), restSec: num(i.restSec), warmup: Math.min(10, num(i.warmup)) });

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
        ...e, id: String(e.id), name: String(e.name), custom: true, equipment: text(e.equipment),
        secondary: Array.isArray(e.secondary) ? e.secondary.filter((m) => MUSCLES[m] && m !== e.muscle) : [],
        type: ["weight", "bodyweight", "time"].includes(e.type) ? e.type : "weight",
      })),
    exerciseNotes: isObject(raw.exerciseNotes) ? raw.exerciseNotes : {},
    exerciseDefaults: Object.fromEntries(Object.entries(isObject(raw.exerciseDefaults) ? raw.exerciseDefaults : {}).filter(([, v]) => isObject(v)).map(([id, v]) => [id, cleanTargets(v)])),
    plans: raw.plans.filter((p) => isObject(p) && p.id && Array.isArray(p.items)).map((p) => ({
      ...p, id: String(p.id), name: text(p.name) || "Plan",
      items: tidyGroups(p.items.filter((i) => isObject(i) && i.exerciseId).map((i) => ({
        exerciseId: String(i.exerciseId), ...cleanTargets(i), ...(typeof i.group === "string" && { group: i.group }),
      }))),
    })),
    workouts: raw.workouts.map(cleanWorkout).filter((w) => w && w.endedAt),
    active: active && !active.endedAt ? active : null,
    settings: { ...base.settings, ...(isObject(raw.settings) ? raw.settings : {}) },
  };
}

export const allExercises = (data) => [...EXERCISES, ...data.customExercises];
export const exerciseMap = (data) => new Map(allExercises(data).map((e) => [e.id, e]));

export const newExercise = ({ name, muscle, secondary = [], equipment = "", type = "weight", note = "" }) =>
  ({ id: uid(), name, muscle, secondary, equipment, type, note, custom: true });

export const newPlan = (name, items = []) => ({
  id: uid(), name,
  items: items.map((i) => ({ sets: 3, repsMin: 8, repsMax: 12, restSec: 120, warmup: 0, ...i })),
});

/** Vorgaben einer Übung: eigene Werte der Übung, sonst die allgemeinen aus den Einstellungen. */
export function targets(data, exerciseId) {
  const own = data.exerciseDefaults[exerciseId], ex = exerciseMap(data).get(exerciseId), s = data.settings;
  if (own) return { ...own };
  if (ex?.muscle === "cardio") return { sets: 1, repsMin: 1200, repsMax: 1200, restSec: 0, warmup: 0 };
  if (ex?.type === "time") return { sets: s.sets, repsMin: 30, repsMax: 60, restSec: s.restSec, warmup: 0 };
  return { sets: s.sets, repsMin: s.repsMin, repsMax: s.repsMax, restSec: s.restSec, warmup: 0 };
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

/** Arbeitssätze einer Übung, also ohne Aufwärmen. */
export const workSets = (entry) => entry.sets.filter((s) => !s.warmup);
export const doneSets = (workout, exerciseId, warmup = false) =>
  workout.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done && !!s.warmup === warmup));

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
/** Verschiebt um eine Stelle. Supersätze bleiben zusammen: innerhalb wird getauscht, sonst wandert der ganze Block. */
export function moveItem(list, i, d) {
  const other = list[i + d];
  if (!other) return;
  const block = (k) => { const g = list[k].group; let a = k, b = k; while (g && list[a - 1]?.group === g) a--; while (g && list[b + 1]?.group === g) b++; return [a, b]; };
  if (list[i].group && list[i].group === other.group) { list[i + d] = list[i]; list[i] = other; return; }
  const [first, second] = d > 0 ? [block(i), block(i + 1)] : [block(i - 1), block(i)];
  const moved = list.splice(second[0], second[1] - second[0] + 1);
  list.splice(first[0], 0, ...moved);
}
/** Nächste Übung im Supersatz, die in derselben Runde noch offen ist, sonst undefined. */
export function nextInSuperset(entries, entry, set) {
  if (!entry.group) return undefined;
  const round = workSets(entry).indexOf(set), mates = entries.filter((x) => x.group === entry.group), at = mates.indexOf(entry);
  return [...mates.slice(at + 1), ...mates.slice(0, at)].find((x) => workSets(x)[round] && !workSets(x)[round].done);
}

/** Neues Training aus einem Plan (oder leer), mit den Werten vom letzten Mal vorausgefüllt. */
export function startWorkout(data, plan = null, now = new Date()) {
  return {
    id: uid(), planId: plan?.id ?? null, name: plan?.name ?? "Freies Training",
    startedAt: now.toISOString(), endedAt: null,
    entries: (plan?.items ?? []).map((item) => newEntry(data, item, now)),
  };
}

/** Übung für ein laufendes Training, vorausgefüllt. `item` wie in einem Plan, Fehlendes kommt aus den Vorgaben. */
export function newEntry(data, item, now = new Date()) {
  const own = data.exerciseDefaults[item.exerciseId], lastWarm = lastSets(data, item.exerciseId, now.getTime(), true);
  const last = lastSets(data, item.exerciseId, now.getTime()), want = { ...targets(data, item.exerciseId), ...item };
  const isTime = exerciseMap(data).get(item.exerciseId)?.type === "time";
  return {
    exerciseId: item.exerciseId, restSec: want.restSec, note: "", ...(item.group && { group: item.group }),
    repsMin: want.repsMin, repsMax: want.repsMax,
    sets: [...Array.from({ length: item.warmup ?? own?.warmup ?? lastWarm.length }, (_, i) => warmupSet(lastWarm[i])), ...Array.from({ length: item.sets ?? own?.sets ?? (last.length || want.sets) }, (_, i) => {
      const l = last[i] ?? last.at(-1);
      return {
        weight: l?.weight ?? 0, reps: isTime ? 0 : l?.reps ?? want.repsMin,
        seconds: isTime ? l?.seconds ?? want.repsMin : 0, done: false,
      };
    })],
  };
}

/** Aufwärmsatz: Gewicht und Wiederholungen sind freiwillig. */
export const warmupSet = (last) => ({ weight: last?.weight ?? 0, reps: last?.reps ?? 0, seconds: last?.seconds ?? 0, done: false, warmup: true });

/** Beendet ein Training und verwirft nicht erledigte Sätze. Verändert das Original nicht. */
export const finishWorkout = (workout, now = new Date()) => ({
  ...workout, endedAt: now.toISOString(),
  entries: tidyGroups(workout.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length)),
});

/** Hantelscheiben pro Seite, größte zuerst. null, wenn das Gewicht nicht aufgeht. */
export function platesPerSide(weight, bar = 20) {
  let rest = (weight - bar) / 2;
  if (rest < 0) return null;
  const plates = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (rest >= p) { plates.push(p); rest -= p; }
  return rest === 0 ? plates : null;
}

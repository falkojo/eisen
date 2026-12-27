// Datenmodell. Alles ist reines JSON und damit unabhängig vom Speicherort.
//
// data    { version, customExercises[], exerciseNotes{}, exerciseDefaults{}, plans[], workouts[], active: workout|null, settings }
// plan    { id, name, items: [{ exerciseId, sets, repsMin, repsMax, restSec, workSec }] }
//         repsMin/repsMax sind bei Zeitübungen Sekunden. workSec: Timer pro Satz, 0 = Stoppuhr.
//         exerciseDefaults hat pro Übung dieselben Felder wie ein Planeintrag.
// workout { id, planId|null, name, startedAt, endedAt|null (ISO), entries: [{ exerciseId, restSec, workSec, note, sets[] }] }
// set     { weight (kg), reps, seconds, done, doneAt? (ms) }
import { EXERCISES, MUSCLES } from "./exercises.js";

const uid = () => globalThis.crypto.randomUUID();

export const DEFAULT_SETTINGS = { weekGoal: 3, barWeight: 20, sound: true, lastBackup: null, sets: 3, repsMin: 8, repsMax: 12, restSec: 120 };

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
    entries: w.entries.filter((e) => isObject(e) && e.exerciseId && Array.isArray(e.sets)).map((e) => ({
      ...e, exerciseId: String(e.exerciseId), restSec: num(e.restSec), workSec: num(e.workSec), note: text(e.note),
      sets: e.sets.filter(isObject).map((s) =>
        ({ ...s, weight: num(s.weight), reps: num(s.reps), seconds: num(s.seconds), done: s.done === true })),
    })),
  };
};

const cleanTargets = (i) => ({ sets: num(i.sets) || 3, repsMin: num(i.repsMin), repsMax: num(i.repsMax), restSec: num(i.restSec), workSec: num(i.workSec) });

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
      items: p.items.filter((i) => isObject(i) && i.exerciseId).map((i) => ({
        exerciseId: String(i.exerciseId), ...cleanTargets(i),
      })),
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
  items: items.map((i) => ({ sets: 3, repsMin: 8, repsMax: 12, restSec: 120, workSec: 0, ...i })),
});

/** Vorgaben einer Übung: eigene Werte der Übung, sonst die allgemeinen aus den Einstellungen. */
export function targets(data, exerciseId) {
  const own = data.exerciseDefaults[exerciseId], ex = exerciseMap(data).get(exerciseId), s = data.settings;
  if (own) return { ...own };
  if (ex?.muscle === "cardio") return { sets: 1, repsMin: 1200, repsMax: 1200, restSec: 0, workSec: 0 };
  if (ex?.type === "time") return { sets: s.sets, repsMin: 30, repsMax: 60, restSec: s.restSec, workSec: 0 };
  return { sets: s.sets, repsMin: s.repsMin, repsMax: s.repsMax, restSec: s.restSec, workSec: 0 };
}

/** Erledigte Sätze der Übung aus dem letzten abgeschlossenen Training, sonst []. */
export function lastSets(data, exerciseId, before = Infinity) {
  let best = null;
  for (const w of data.workouts) {
    const t = Date.parse(w.startedAt);
    if (!w.endedAt || t >= before || (best && t <= best.t)) continue;
    const sets = doneSets(w, exerciseId);
    if (sets.length) best = { t, sets };
  }
  return best ? best.sets : [];
}

export const doneSets = (workout, exerciseId) =>
  workout.entries.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done));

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
  const last = lastSets(data, item.exerciseId, now.getTime()), want = { ...targets(data, item.exerciseId), ...item };
  const isTime = exerciseMap(data).get(item.exerciseId)?.type === "time";
  return {
    exerciseId: item.exerciseId, restSec: want.restSec, workSec: want.workSec, note: "",
    repsMin: want.repsMin, repsMax: want.repsMax,
    sets: Array.from({ length: item.sets ?? data.exerciseDefaults[item.exerciseId]?.sets ?? (last.length || want.sets) }, (_, i) => {
      const l = last[i] ?? last.at(-1);
      return {
        weight: l?.weight ?? 0, reps: isTime ? 0 : l?.reps ?? want.repsMin,
        seconds: isTime ? l?.seconds ?? want.repsMin : 0, done: false,
      };
    }),
  };
}

/** Beendet ein Training und verwirft nicht erledigte Sätze. Verändert das Original nicht. */
export const finishWorkout = (workout, now = new Date()) => ({
  ...workout, endedAt: now.toISOString(),
  entries: workout.entries.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length),
});

/** Hantelscheiben pro Seite, größte zuerst. null, wenn das Gewicht nicht aufgeht. */
export function platesPerSide(weight, bar = 20) {
  let rest = (weight - bar) / 2;
  if (rest < 0) return null;
  const plates = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) while (rest >= p) { plates.push(p); rest -= p; }
  return rest === 0 ? plates : null;
}

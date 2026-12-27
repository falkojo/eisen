import { doneSets, exerciseMap } from "./model.js";

export const finished = (data) =>
  data.workouts.filter((w) => w.endedAt).sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));

/** Kalendertag in Ortszeit, "2026-12-27". */
export const dayKey = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Montag der Woche, als Kalendertag. */
export const weekKey = (date) => {
  const d = new Date(date);
  return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)));
};

/** Geschätztes 1RM nach Epley. Über 12 Wiederholungen zu ungenau, daher null. */
export function oneRepMax(weight, reps) {
  if (!(weight > 0) || !(reps >= 1) || reps > 12) return null;
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

export const volume = (sets) => sets.reduce((sum, s) => sum + (s.weight || 0) * (s.reps || 0), 0);

const max = (values) => values.reduce((m, v) => (v != null && (m == null || v > m) ? v : m), null);

/** Ein Punkt pro Training, ältestes zuerst: Verlauf einer Übung. */
export const exerciseHistory = (data, exerciseId) =>
  finished(data).flatMap((w) => {
    const sets = doneSets(w, exerciseId);
    if (!sets.length) return [];
    return [{
      workoutId: w.id, date: w.startedAt, sets,
      topWeight: max(sets.map((s) => s.weight)), topReps: max(sets.map((s) => s.reps)),
      topSeconds: max(sets.map((s) => s.seconds)),
      e1rm: max(sets.map((s) => oneRepMax(s.weight, s.reps))), volume: volume(sets),
    }];
  });

const METRICS = ["topWeight", "topReps", "topSeconds", "e1rm", "volume"];

/** Bestwerte einer Übung: { topWeight: { value, date }, ... }. Bei Gleichstand gilt das frühere Datum. */
export function records(data, exerciseId) {
  const result = {};
  for (const point of exerciseHistory(data, exerciseId))
    for (const m of METRICS)
      if (point[m] > (result[m]?.value ?? 0)) result[m] = { value: point[m], date: point.date };
  return result;
}

/** Neue Rekorde eines Trainings gegenüber allen früheren. Die allererste Ausführung zählt nicht. */
export function newRecords(data, workoutId) {
  const workout = data.workouts.find((w) => w.id === workoutId);
  if (!workout) return [];
  const found = [];
  for (const exerciseId of new Set(workout.entries.map((e) => e.exerciseId))) {
    const history = exerciseHistory(data, exerciseId);
    const index = history.findIndex((p) => p.workoutId === workoutId);
    if (index < 1) continue;
    for (const metric of METRICS) {
      const previous = max(history.slice(0, index).map((p) => p[metric])) ?? 0;
      if (history[index][metric] > previous && previous > 0)
        found.push({ exerciseId, metric, value: history[index][metric], previous });
    }
  }
  return found;
}

/** Sätze pro Muskelgruppe in der Woche von `date`. Nebenmuskeln zählen halb. */
export function weeklyMuscleSets(data, date = new Date()) {
  const week = weekKey(date), exercises = exerciseMap(data), result = {};
  for (const w of finished(data)) {
    if (weekKey(w.startedAt) !== week) continue;
    for (const entry of w.entries) {
      const exercise = exercises.get(entry.exerciseId);
      const count = entry.sets.filter((s) => s.done).length;
      if (!exercise || !count) continue;
      result[exercise.muscle] = (result[exercise.muscle] ?? 0) + count;
      for (const m of exercise.secondary) result[m] = (result[m] ?? 0) + count / 2;
    }
  }
  return result;
}

/** Trainings pro Tag eines Monats (month 1-12): { "2026-12-27": [workoutId] }. */
export function calendar(data, year, month) {
  const prefix = `${year}-${String(month).padStart(2, "0")}`, result = {};
  for (const w of finished(data)) {
    const key = dayKey(w.startedAt);
    if (key.startsWith(prefix)) (result[key] ??= []).push(w.id);
  }
  return result;
}

const addDays = (date, n) => { const d = new Date(date); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); };

/** Trainings je Kalendermonat, neuester zuerst: [{ month: "2026-12", workouts[] neueste zuerst }]. */
export function months(data) {
  const result = new Map();
  for (const w of finished(data).reverse()) {
    const key = dayKey(w.startedAt).slice(0, 7);
    result.set(key, [...(result.get(key) ?? []), w]);
  }
  return [...result].map(([month, workouts]) => ({ month, workouts }));
}

/** Anzahl Trainings der letzten n Kalendermonate, ältester zuerst, auch leere: [{ month, count }]. */
export function monthlyCounts(data, n = 6, date = new Date()) {
  const counts = new Map(months(data).map((m) => [m.month, m.workouts.length])), d = new Date(date);
  return Array.from({ length: n }, (_, i) => dayKey(new Date(d.getFullYear(), d.getMonth() - n + 1 + i, 1)).slice(0, 7))
    .map((month) => ({ month, count: counts.get(month) ?? 0 }));
}

/** Bester Satz je Training für alle Übungen in einem Durchgang: Map Übung -> Werte, ältester zuerst. */
export function trends(data) {
  const exercises = exerciseMap(data), result = new Map();
  for (const w of finished(data)) {
    const best = new Map();
    for (const e of w.entries) {
      const type = exercises.get(e.exerciseId)?.type, key = type === "time" ? "seconds" : type === "bodyweight" ? "reps" : "weight";
      for (const x of e.sets) if (x.done) best.set(e.exerciseId, Math.max(best.get(e.exerciseId) ?? 0, x[key]));
    }
    for (const [id, value] of best) { if (!result.has(id)) result.set(id, []); result.get(id).push(value); }
  }
  return result;
}

/** Wochen in Folge mit mindestens einem Training. Die laufende Woche darf noch leer sein. */
export function weekStreak(data, date = new Date()) {
  const weeks = new Set(finished(data).map((w) => weekKey(w.startedAt)));
  let streak = 0, day = weeks.has(weekKey(date)) ? new Date(date) : addDays(date, -7);
  while (weeks.has(weekKey(day))) { streak++; day = addDays(day, -7); }
  return streak;
}

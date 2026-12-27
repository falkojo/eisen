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

const THINGS = [[150000, "Blauwale"], [42000, "Airbus A320"], [12000, "Linienbusse"], [5000, "Elefanten"], [1500, "Autos"], [250, "Klaviere"]];
/** Macht bewegtes Gewicht anschaulich: "So viel wie 6 Autos". Leer unter 500 kg. */
export function comparison(kg) {
  const thing = THINGS.find(([each]) => kg >= 2 * each);
  return thing ? `So viel wie ${Math.round(kg / thing[0]).toLocaleString("de-DE")} ${thing[1]}` : "";
}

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

/** Zuwachs: letzter Wert im Zeitraum minus letzter Wert davor, sonst minus erster im Zeitraum. */
export function gain(data, exerciseId, metric, [from, to]) {
  const past = exerciseHistory(data, exerciseId), at = (p) => Date.parse(p.date), inside = past.filter((p) => at(p) >= from && at(p) < to);
  const start = past.findLast((p) => at(p) < from) ?? inside[0];
  return inside.length ? inside.at(-1)[metric] - start[metric] : 0;
}

/** Übungen mit dem größten Gewichtszuwachs der letzten 90 Tage: [{ id, plus, since, values }], höchstens fünf, ab drei Trainings. */
export function highlights(data, now = new Date()) {
  const from = now - 90 * 864e5, ids = [...exerciseMap(data).values()].filter((e) => e.type === "weight").map((e) => e.id), trained = trends(data);
  return ids.filter((id) => trained.get(id)?.length >= 3).flatMap((id) => {
    const past = exerciseHistory(data, id).filter((p) => Date.parse(p.date) >= from), first = past[0]?.topWeight, plus = past.length < 3 || !first ? 0 : past.at(-1).topWeight - first;
    return plus > 0 ? [{ id, plus, since: past[0].date, values: past.map((p) => p.topWeight), share: plus / first }] : [];
  }).sort((a, b) => b.share - a.share).slice(0, 5);
}

const METRICS = ["topWeight", "topReps", "topSeconds", "e1rm", "volume"];

/** Bestwerte einer Übung: { topWeight: { value, date }, ... }. Bei Gleichstand gilt das frühere Datum. */
export function records(data, exerciseId) {
  const result = {};
  for (const point of exerciseHistory(data, exerciseId))
    for (const m of METRICS)
      if (point[m] > (result[m]?.value ?? 0)) result[m] = { value: point[m], date: point.date };
  return result;
}

/** Zeitraum als [Beginn, Ende). kind: "week" (ab Montag), "month" oder "year"; offset zählt rückwärts, 0 ist der laufende. */
export function period(kind, offset = 0, date = new Date()) {
  const d = new Date(date), y = d.getFullYear(), m = d.getMonth(), monday = d.getDate() - ((d.getDay() + 6) % 7);
  const at = (n) => (kind === "week" ? new Date(y, m, monday - 7 * n) : kind === "month" ? new Date(y, m - n, 1) : new Date(y - n, 0, 1));
  return [at(offset), at(offset - 1)];
}

/**
 * Alles über einen Zeitraum: { count, minutes, sets, volume, muscles{}, exercises: [[id, Anzahl Trainings]] häufigste zuerst }.
 * Nebenmuskeln zählen als halber Satz, Aufwärmsätze und Cardio nicht als Sätze.
 */
export function summary(data, [from, to]) {
  const known = exerciseMap(data), result = { count: 0, minutes: 0, sets: 0, volume: 0, muscles: {} }, times = new Map();
  for (const w of finished(data)) {
    const start = Date.parse(w.startedAt);
    if (start < from || start >= to) continue;
    result.count++;
    result.minutes += (Date.parse(w.endedAt) - start) / 60000;
    for (const id of new Set(w.entries.map((e) => e.exerciseId))) {
      const sets = doneSets(w, id), exercise = known.get(id);
      if (!sets.length) continue;
      times.set(id, (times.get(id) ?? 0) + 1);
      result.volume += volume(sets);
      if (exercise?.muscle === "cardio") continue;
      result.sets += sets.length;
      if (!exercise) continue;
      result.muscles[exercise.muscle] = (result.muscles[exercise.muscle] ?? 0) + sets.length;
      for (const m of exercise.secondary) result.muscles[m] = (result.muscles[m] ?? 0) + sets.length / 2;
    }
  }
  return { ...result, exercises: [...times].sort((x, y) => y[1] - x[1]) };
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

/** Bester Satz je Training für alle Übungen in einem Durchgang: Map Übung -> Werte, ältester zuerst. */
export function trends(data) {
  const exercises = exerciseMap(data), result = new Map();
  for (const w of finished(data)) {
    const best = new Map();
    for (const e of w.entries) {
      const type = exercises.get(e.exerciseId)?.type, key = type === "time" ? "seconds" : type === "bodyweight" ? "reps" : "weight";
      for (const x of e.sets) if (x.done && !x.warmup) best.set(e.exerciseId, Math.max(best.get(e.exerciseId) ?? 0, x[key]));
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

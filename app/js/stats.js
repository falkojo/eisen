import { MUSCLES } from "./exercises.js";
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

/** Zeitraum als [Beginn, Ende). kind: "week" (ab Montag), "month" oder "year"; offset zählt rückwärts, 0 ist der laufende. */
export function period(kind, offset = 0, date = new Date()) {
  const d = new Date(date), y = d.getFullYear(), m = d.getMonth(), monday = d.getDate() - ((d.getDay() + 6) % 7);
  const at = (n) => (kind === "week" ? new Date(y, m, monday - 7 * n) : kind === "month" ? new Date(y, m - n, 1) : new Date(y - n, 0, 1));
  return [at(offset), at(offset - 1)];
}

/** Teile eines Zeitraums für das Diagramm: Tage der Woche, je sieben Tage des Monats (so sind Monate vergleichbar), Monate des Jahres. */
export function parts(kind, [from, to]) {
  const y = from.getFullYear(), m = from.getMonth(), d = from.getDate(), result = [];
  for (let i = 0, start = from; start < to; i++) {
    const next = kind === "week" ? new Date(y, m, d + i + 1) : kind === "year" ? new Date(y, i + 1, 1) : new Date(y, m, d + 7 * (i + 1));
    result.push([start, next < to ? next : to]);
    start = next;
  }
  return result;
}

/** Der Zeitraum davor. Läuft der gezeigte noch, endet er am gleichen Punkt, damit der Vergleich fair ist. */
export function before(kind, offset, now = new Date()) {
  const [from] = period(kind, offset, now), [start, end] = period(kind, offset + 1, now);
  return [start, offset ? end : new Date(Math.min(+end, +start + (now - from)))];
}

const WEEK_MS = 7 * 86400000;
/** Trainierte Wochen eines Zeitraums, gezählt ab der Woche des ersten Trainings bis höchstens jetzt, mindestens eine. */
export function weeksIn(data, [from, to], now = new Date()) {
  const first = finished(data)[0], start = first ? period("week", 0, first.startedAt)[0] : now;
  return Math.max(1, (Math.min(+to, +now) - Math.max(+from, +start)) / WEEK_MS);
}

/** Der häufigste Wert, bei Gleichstand der, der zuerst so oft vorkam. */
const favourite = (values) => {
  const counts = new Map();
  let best = null;
  for (const v of values) { counts.set(v, (counts.get(v) ?? 0) + 1); if (best === null || counts.get(v) > counts.get(best)) best = v; }
  return best;
};

/** Zahlen über alle Trainings. day: Wochentag 0-6 wie Date.getDay(). */
export function overall(data, now = new Date()) {
  const all = finished(data), range = [new Date(0), new Date(8.64e15)], sum = summary(data, range);
  // Wie in weekLevel(): Wochen mit erreichtem Ziel zählen, nur eine Woche ohne Training beendet die Serie.
  let streak = 0, run = 0, last = null;
  for (const [week, { count, goal }] of weekCounts(all)) {
    if (!last || weekKey(addDays(`${last}T12:00`, 7)) !== week) run = 0;
    if (count >= goal) run++;
    streak = Math.max(streak, run); last = week;
  }
  return {
    ...sum, since: all[0]?.startedAt, perWeek: sum.count / weeksIn(data, range, now), streak,
    day: favourite(all.map((w) => new Date(w.startedAt).getDay())),
    exerciseId: favourite(all.flatMap((w) => [...new Set(w.entries.map((e) => e.exerciseId))].filter((id) => doneSets(w, id).length))),
  };
}

const addMuscles = (muscles, exercise, sets) => {
  muscles[exercise.muscle] = (muscles[exercise.muscle] ?? 0) + sets;
  for (const m of exercise.secondary) muscles[m] = (muscles[m] ?? 0) + sets / 2;
};

/** Geplante Sätze je Muskel für ein oder mehrere eigene Trainings, gezählt wie in summary(). */
export function planMuscles(data, plans) {
  const known = exerciseMap(data), result = {};
  for (const item of plans.flatMap((p) => p.items)) {
    const exercise = known.get(item.exerciseId);
    if (exercise && exercise.muscle !== "cardio") addMuscles(result, exercise, item.sets);
  }
  return result;
}
/** Muskeln, die in einer solchen Zählung fehlen. */
export const missingMuscles = (muscles) => Object.keys(MUSCLES).filter((m) => m !== "cardio" && !muscles[m]);

/**
 * Alles über einen Zeitraum: { count, minutes, average (Minuten je Training), sets, volume, muscles{} }.
 * Nebenmuskeln zählen als halber Satz, Aufwärmsätze und Cardio nicht als Sätze.
 */
export function summary(data, [from, to]) {
  const known = exerciseMap(data), result = { count: 0, minutes: 0, average: 0, sets: 0, volume: 0, muscles: {} };
  for (const w of finished(data)) {
    const start = Date.parse(w.startedAt);
    if (start < from || start >= to) continue;
    result.count++;
    result.minutes += (Date.parse(w.endedAt) - start) / 60000;
    for (const id of new Set(w.entries.map((e) => e.exerciseId))) {
      const sets = doneSets(w, id), exercise = known.get(id);
      if (!sets.length) continue;
      result.volume += volume(sets);
      if (exercise?.muscle === "cardio") continue;
      result.sets += sets.length;
      if (!exercise) continue;
      addMuscles(result.muscles, exercise, sets.length);
    }
  }
  if (result.count) result.average = result.minutes / result.count;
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

/** Trainings und Ziel je Woche, älteste zuerst: Map Montag -> { count, goal }. Es gilt das Ziel des letzten Trainings. */
function weekCounts(workouts) {
  const weeks = new Map();
  for (const w of workouts) { const key = weekKey(w.startedAt); weeks.set(key, { count: (weeks.get(key)?.count ?? 0) + 1, goal: w.goal ?? 1 }); }
  return weeks;
}

/**
 * Die Woche der Serie: { number, count, goal, reached }. Die Zahl beginnt bei 1 und steigt nur, wenn ein Wochenziel erreicht
 * ist. Eine Woche mit weniger Trainings hält sie an, erst eine Woche ohne Training setzt sie zurück. Vergangene Wochen
 * messen sich am Ziel, das beim Training galt (w.goal), damit ein neues Ziel nichts nachträglich ändert. Ältere Trainings
 * haben keines, dort zählt jede Woche mit Training.
 */
export function weekLevel(data, now = new Date()) {
  const weeks = weekCounts(finished(data)), goal = data.settings.weekGoal;
  const count = weeks.get(weekKey(now))?.count ?? 0, reached = count >= goal;
  let number = reached ? 2 : 1;
  for (let day = addDays(now, -7), week; (week = weeks.get(weekKey(day))); day = addDays(day, -7)) if (week.count >= week.goal) number++;
  return { number, count, goal, reached };
}

import { MUSCLES } from "./exercises.js";
import { doneSets, exerciseMap, setDate, workSets } from "./model.js";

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

/** Bewegtes Gewicht eines Trainings in kg. Bei unterstützten Übungen ist die Zahl eine Hilfe und zählt nicht. */
export const lifted = (known, w) => volume(w.entries.filter((e) => !known.get(e.exerciseId)?.assist).flatMap(workSets));

/** Alle erledigten Arbeitssätze einer Übung, auch die ohne Werte. */
const trained = (w, id) => w.entries.filter((e) => e.exerciseId === id).flatMap((e) => workSets(e).filter((s) => s.done));

const max = (values) => values.reduce((m, v) => (v != null && (m == null || v > m) ? v : m), null);

/** Ein Punkt pro Training, ältestes zuerst: Verlauf einer Übung. */
export const exerciseHistory = (data, exerciseId) => {
  const assist = exerciseMap(data).get(exerciseId)?.assist;
  return finished(data).flatMap((w) => {
    const sets = doneSets(w, exerciseId);
    if (!sets.length) return [];
    return [{
      workoutId: w.id, date: w.startedAt, sets,
      topWeight: assist ? Math.min(...sets.map((s) => s.weight)) : max(sets.map((s) => s.weight)), topReps: max(sets.map((s) => s.reps)),
      topSeconds: max(sets.map((s) => s.seconds)),
      e1rm: assist ? null : max(sets.map((s) => oneRepMax(s.weight, s.reps))), volume: assist ? 0 : volume(sets),
    }];
  });
};

const METRICS = ["topWeight", "topReps", "topSeconds", "e1rm", "volume"];

/** Bestwerte einer Übung: { topWeight: { value, date }, ... }. Bei Gleichstand gilt das frühere Datum. */
export function records(data, exerciseId) {
  const result = {}, assist = exerciseMap(data).get(exerciseId)?.assist;
  const better = (m, value) => (assist && m === "topWeight" ? value < (result[m]?.value ?? Infinity) : value > (result[m]?.value ?? 0));
  for (const point of exerciseHistory(data, exerciseId))
    for (const m of METRICS)
      if (better(m, point[m])) result[m] = { value: point[m], date: point.date };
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
  // Wie in weekLevel(): Jede Woche ohne erreichtes Ziel beendet die Serie.
  let streak = 0, run = 0, last = null;
  for (const [week, { reached }] of trainedWeeks(data)) {
    if (!reached || !last || weekKey(addDays(`${last}T12:00`, 7)) !== week) run = 0;
    if (reached) run++;
    streak = Math.max(streak, run); last = week;
  }
  return {
    ...sum, since: all[0]?.startedAt, perWeek: sum.count / weeksIn(data, range, now), streak,
    day: favourite(all.map((w) => new Date(w.startedAt).getDay())),
    exerciseId: favourite(all.flatMap((w) => [...new Set(w.entries.map((e) => e.exerciseId))].filter((id) => trained(w, id).length))),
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
      const sets = trained(w, id), exercise = known.get(id);
      if (!sets.length) continue;
      if (!exercise?.assist) result.volume += volume(sets);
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
      const { type, assist } = exercises.get(e.exerciseId) ?? {}, better = assist ? Math.min : Math.max, key = type === "time" ? "seconds" : type === "bodyweight" ? "reps" : "weight";
      for (const x of e.sets) if (x.done && !x.warmup && !x.blank) best.set(e.exerciseId, better(best.get(e.exerciseId) ?? x[key], x[key]));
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

/**
 * Neues Wochenziel. Es gilt für die laufende Woche und alle danach, frühere Wochen behalten ihres. Dafür merkt sich
 * settings.goals [{ from (Montag), goal }], ab wann welches Ziel gilt.
 */
export function setWeekGoal(data, goal, now = new Date()) {
  const from = weekKey(now), { settings } = data;
  settings.weekGoal = goal;
  settings.goals = [...(settings.goals ?? []).filter((g) => g.from < from), { from, goal }];
}

/**
 * Wochen mit Training, älteste zuerst: Map Montag -> { count, goal, reached }. Es gilt das Ziel aus settings.goals. Für
 * Wochen vor der ersten Änderung gilt das Ziel, das beim letzten Training galt (w.goal). Noch ältere Trainings haben
 * keines, dort zählt jede Woche mit Training. In der laufenden Woche gilt sonst das eingestellte Ziel. Einmal erreicht bleibt erreicht, auch wenn das Ziel danach steigt.
 */
function trainedWeeks(data) {
  const weeks = new Map(), { goals = [], weekGoal } = data.settings, current = weekKey(new Date());
  for (const w of finished(data)) {
    const key = weekKey(w.startedAt), last = weeks.get(key), count = (last?.count ?? 0) + 1;
    if (last?.fixed) { last.count = count; continue; }
    const fixed = w.goal > 0 && count >= w.goal;
    weeks.set(key, { count, fixed, goal: fixed ? w.goal : goals.findLast((g) => g.from <= key)?.goal ?? (key === current ? weekGoal : w.goal ?? 1) });
  }
  for (const week of weeks.values()) week.reached = week.count >= week.goal;
  return weeks;
}

/** Der Tag, für den ein Training zählt, beim laufenden der von Hand gewählte (planDay). */
export const dayOf = (w) => (w.endedAt ? null : w.day) ?? dayKey(w.startedAt);
/** Legt ein Training auf einen anderen Tag, siehe setDate. In einer anderen Woche zählt es für das Ziel, das dort galt. */
export function moveWorkout(data, w, text, now = new Date()) {
  const from = weekKey(w.startedAt);
  if (!setDate(w, text, now)) return false;
  const key = weekKey(w.startedAt), others = { ...data, workouts: data.workouts.filter((x) => x !== w) };
  if (key !== from) w.goal = trainedWeeks(others).get(key)?.goal ?? data.settings.goals?.findLast((g) => g.from <= key)?.goal ?? w.goal ?? data.settings.weekGoal;
  return true;
}

/**
 * Die Woche der Serie: { number, count, goal, reached }. Die Zahl sagt, wie viele Wochen hintereinander das Ziel
 * erreicht wurde. Endet eine Woche ohne erreichtes Ziel, beginnt sie wieder bei 0. Die laufende Woche setzt nichts zurück.
 */
export function weekLevel(data, now = new Date()) {
  const weeks = trainedWeeks(data), key = weekKey(now), week = weeks.get(key), count = week?.count ?? 0;
  const goal = week?.goal ?? data.settings.weekGoal, reached = count >= goal;
  let number = reached ? 1 : 0;
  for (let day = addDays(now, -7), past; (past = weeks.get(weekKey(day)))?.reached; day = addDays(day, -7)) number++;
  return { number, count, goal, reached };
}

// Zu zweit: der Stand beider Wochen und die gemeinsame Serie. Vom Partner sind nur Name, Farbe, Ziel und Trainingstage bekannt.
import { pairColors } from "./flame.js";
import { dayKey, finished, trainedWeeks, weekKey, weekLevel } from "./stats.js";

/** Die Trainings des Partners in der Form der eigenen, damit für beide dieselben Regeln gelten. */
const asData = ({ workouts, goal }) => ({ workouts: workouts.map((at) => ({ startedAt: at, endedAt: at, entries: [] })), settings: { weekGoal: goal, goals: [{ from: "2000-01-03", goal }] } });

/** Trainingstage beider: { mine, theirs }, je ein Set aus "2026-12-31". */
export const trainedDays = (data) => ({ mine: new Set(finished(data).map((w) => dayKey(w.startedAt))), theirs: new Set(data.partner.workouts.map(dayKey)) });

const LONGEST = 4 * 3600000;
const isTraining = ({ training }, now) => !!training && now - Date.parse(training) < LONGEST;
export const cheered = ({ cheered: day }, now = new Date()) => day === dayKey(now);

/** Stand der zwei Flammen, siehe sizes() in flame.js. */
export function pairLevel(data, now = new Date()) {
  const { mine, theirs } = together(data, now), { partner } = data;
  return { mine: mine.count / mine.goal, theirs: theirs.count / theirs.goal, colors: pairColors(data.settings.color, partner.color), training: isTraining(partner, new Date()) };
}

/**
 * Die gemeinsame Woche: { number, reached, mine, theirs }. Die Zahl zählt Wochen hintereinander, in denen beide ihr eigenes
 * Ziel erreicht haben, frühestens ab der Woche des Verbindens. Wie bei der eigenen Serie setzt die laufende Woche nichts zurück.
 */
export function together(data, date = new Date()) {
  const now = new Date(date);
  const other = asData(data.partner), weeks = [trainedWeeks(data), trainedWeeks(other)], since = weekKey(data.partner.since), both = (key) => weeks.every((w) => w.get(key)?.reached);
  const back = (day) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - 7, 12), reached = both(weekKey(now));
  let number = reached ? 1 : 0;
  for (let day = back(now); weekKey(day) >= since && both(weekKey(day)); day = back(day)) number++;
  return { number, reached, mine: weekLevel(data, now), theirs: weekLevel(other, now) };
}

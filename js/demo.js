// Beispieldaten für die Vorschau: zehn Wochen Push, Pull, Beine mit steigenden Gewichten.
import { emptyData, exerciseMap, newPlan } from "./model.js";
import { TEMPLATES, templateItems } from "./templates.js";

const START = {
  "bankdruecken-lh": [65, 2.5], "schraegbank-kh": [20, 1], butterfly: [35, 1.25], "seitheben-kabel": [5, 0.5], "trizeps-ueberkopf": [15, 1.25], "trizepsdruecken-seil": [17.5, 1.25],
  latzug: [50, 2.5], "rudern-brustgestuetzt": [18, 1], "ueberzuege-kabel": [20, 1.25], "reverse-butterfly": [25, 1.25], "curls-schraegbank": [9, 0.5], hammercurls: [12, 0.5],
  kniebeuge: [80, 2.5], rdl: [70, 2.5], beinstrecker: [45, 2.5], "beinbeuger-sitzend": [40, 1.25], "hip-thrust": [80, 5], "wadenheben-stehend": [60, 2.5],
};

export function demoData(now = new Date()) {
  const data = emptyData();
  data.plans = TEMPLATES[0].plans.map(([name, items]) =>
    newPlan(name, templateItems(items)));
  const known = exerciseMap(data);
  let n = 0;
  for (let week = 10; week >= 0; week--) {
    [0, 2, 4].forEach((weekday, p) => {
      const monday = now.getDate() - ((now.getDay() + 6) % 7);
      const start = new Date(now.getFullYear(), now.getMonth(), monday + weekday - week * 7, 18, 5 + ((week * 7) % 25));
      const end = new Date(start.getTime() + (58 + ((week * 5 + p * 7) % 20)) * 60000);
      if (end > now || (week === 6 && p === 2) || (week === 3 && p === 1)) return;
      const plan = data.plans[p], step = 10 - week;
      data.workouts.push({
        id: `demo-${++n}`, planId: plan.id, name: plan.name, startedAt: start.toISOString(), endedAt: end.toISOString(),
        entries: plan.items.map((item, i) => {
          const [base, inc] = START[item.exerciseId];
          const weight = base + inc * Math.floor((step + (i % 2)) / 2);
          return { exerciseId: item.exerciseId, restSec: item.restSec, note: "", sets: Array.from({ length: item.sets }, (_, s) => ({
            weight, reps: Math.max(item.repsMin, item.repsMax - s + (step % 2) - 1), seconds: 0, done: true,
          })) };
        }).filter((e) => known.has(e.exerciseId)),
      });
    });
  }
  return data;
}

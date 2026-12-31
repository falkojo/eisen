import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { demoData, PLANS } from "../app/js/demo.js";
import { stamped } from "../tools/release.js";
import { EQUIPMENT, EXERCISES, MUSCLES } from "../app/js/exercises.js";
import * as m from "../app/js/model.js";
import * as s from "../app/js/stats.js";

const set = (weight, reps, done = true) => ({ weight, reps, seconds: 0, done });
const workout = (id, date, entries, ended = true) => ({
  id, planId: null, name: id, startedAt: new Date(date).toISOString(),
  endedAt: ended ? new Date(date).toISOString() : null,
  entries: Object.entries(entries).map(([exerciseId, sets]) => ({ exerciseId, restSec: 90, note: "", sets })),
});
const B = "bankdruecken-lh";
const data = () => ({ ...m.emptyData(), workouts: [
  workout("b", "2026-12-23T18:00", { [B]: [set(82.5, 5), set(80, 8), set(200, 1, false)], plank: [{ weight: 0, reps: 0, seconds: 60, done: true }] }),
  workout("a", "2026-12-21T00:30", { [B]: [set(80, 5), set(80, 5)] }),
  workout("offen", "2026-12-24T18:00", { [B]: [set(150, 5)] }, false),
  workout("sonntag", "2026-12-20T23:30", { kniebeuge: [set(100, 5)] }),
] });

test("Übungsliste ist gültig", () => {
  assert.equal(new Set(EXERCISES.map((e) => e.id)).size, EXERCISES.length);
  for (const e of EXERCISES) {
    for (const x of [e.muscle, ...e.secondary]) assert.ok(MUSCLES[x], `${e.id}: ${x}`);
    assert.ok(["weight", "bodyweight", "time"].includes(e.type));
    assert.ok(!e.secondary.includes(e.muscle));
  }
  for (const e of EXERCISES) assert.ok(EQUIPMENT.includes(e.equipment) && !/[äöüß]/i.test(e.name), e.id);
  for (const k of Object.keys(MUSCLES)) assert.ok(EXERCISES.some((e) => e.muscle === k), k);
});

test("1RM", () => {
  assert.equal(s.oneRepMax(100, 1), 100);
  assert.equal(s.oneRepMax(90, 10), 120);
  assert.equal(s.oneRepMax(50, 13), null);
  assert.equal(s.oneRepMax(0, 5), null);
});

test("Letzte Werte: neuestes beendetes Training, nur erledigte Sätze", () => {
  assert.deepEqual(m.lastSets(data(), B).map((x) => x.weight), [82.5, 80]);
  assert.deepEqual(m.lastSets(data(), "dips"), []);
});

test("Training starten füllt vor und beenden räumt auf", () => {
  const plan = m.newPlan("Push", [{ exerciseId: B, sets: 3 }, { exerciseId: "dips", repsMin: 6 }]);
  const w = m.startWorkout(data(), plan, new Date("2026-12-27T18:00"));
  assert.deepEqual(w.entries[0].sets.map((x) => [x.weight, x.reps, x.done]), Array(3).fill([null, null, false]));
  const last = m.lastSets(data(), B), [one, two, three] = w.entries[0].sets, from = (x) => m.suggestion(last, w.entries[0], x);
  assert.deepEqual([one, two, three].map((x) => from(x).weight), [82.5, 80, 80]);
  two.reps = 12; assert.equal(m.fillSet("weight", two, from(two)), null); assert.deepEqual([two.weight, two.reps], [80, 12]); two.done = false;
  assert.equal(m.fillSet("weight", one, from(one)), null); assert.deepEqual([one.weight, one.reps], [82.5, 5]);
  assert.deepEqual(m.normalize(JSON.parse(JSON.stringify({ ...data(), active: w }))).active.entries[0].sets[2], three);
  const fresh = m.newEntry(m.emptyData(), { exerciseId: B }), [a, b] = fresh.sets; // noch kein letztes Mal: nichts erfinden
  assert.equal(m.fillSet("weight", a, m.suggestion([], fresh, a)), "weight"); a.weight = 40; assert.equal(m.fillSet("weight", a, undefined), "reps"); assert.equal(a.reps, null);
  a.reps = 10; a.done = true; assert.equal(m.fillSet("weight", b, m.suggestion([], fresh, b)), null); assert.deepEqual([b.weight, b.reps], [40, 10]);
  assert.equal(m.fillSet("bodyweight", m.emptySet(), undefined), "reps");
  w.entries[0].sets[0].done = true;
  const f = m.finishWorkout(w);
  assert.ok(f.endedAt);
  assert.equal(f.entries.length, 1);
  assert.equal(f.entries[0].sets.length, 1);
  assert.equal(w.entries.length, 2);
});

test("Verlauf und Rekorde", () => {
  const h = s.exerciseHistory(data(), B);
  assert.deepEqual(h.map((p) => p.workoutId), ["a", "b"]);
  assert.equal(h[0].volume, 800);
  const r = s.records(data(), B);
  assert.equal(r.topWeight.value, 82.5);
  assert.ok(Math.abs(r.e1rm.value - 80 * (1 + 8 / 30)) < 1e-9);
  assert.equal(s.records(data(), "plank").topSeconds.value, 60);
});

test("Wochensätze: Woche beginnt Montag, Nebenmuskeln halb", () => {
  const week = s.summary(data(), s.period("week", 0, new Date("2026-12-27T12:00")));
  assert.deepEqual(week, { count: 2, minutes: 0, average: 0, sets: 5, volume: 82.5 * 5 + 640 + 800, muscles: { brust: 4, trizeps: 2, schultern: 2, core: 1 } });
  assert.equal(s.weekKey(new Date("2027-01-01T12:00")), "2026-12-28");
});

test("Durchschnittliche Dauer je Training", () => {
  const d = data(), range = s.period("week", 0, new Date("2026-12-27T12:00")), length = [50, 70];
  for (const w of s.finished(d)) if (Date.parse(w.startedAt) >= range[0] && Date.parse(w.startedAt) < range[1]) w.endedAt = new Date(Date.parse(w.startedAt) + length.pop() * 60000).toISOString();
  const { count, minutes, average } = s.summary(d, range);
  assert.deepEqual([count, minutes, average], [2, 120, 60]);
});

test("Beginn und Ende von Hand ändern", () => {
  const now = new Date(2026, 11, 28, 15, 50), at = (d, h, min) => new Date(2026, 11, d, h, min).toISOString();
  const live = { startedAt: at(28, 15, 45), endedAt: null }, old = { startedAt: at(27, 18, 12), endedAt: at(27, 19, 29) }, late = { startedAt: at(27, 23, 30), endedAt: at(28, 0, 40) };
  assert.ok(m.setTime(live, "startedAt", "15:10", now)); assert.equal(live.startedAt, at(28, 15, 10));
  assert.ok(!m.setTime(live, "startedAt", "16:30", now)); assert.ok(!m.setTime(live, "startedAt", "", now)); assert.equal(live.startedAt, at(28, 15, 10));
  assert.ok(m.setTime(old, "endedAt", "20:00", now)); assert.ok(m.setTime(old, "startedAt", "18:30", now)); assert.deepEqual(old, { startedAt: at(27, 18, 30), endedAt: at(27, 20, 0) });
  assert.ok(!m.setTime(old, "endedAt", "18:00", now)); assert.ok(m.setTime(old, "endedAt", "00:15", now)); assert.equal(old.endedAt, at(28, 0, 15));
  assert.ok(m.setTime(late, "endedAt", "23:50", now)); assert.equal(late.endedAt, at(27, 23, 50)); assert.ok(m.setTime(late, "endedAt", "01:00", now)); assert.equal(late.endedAt, at(28, 1, 0));
  const night = { startedAt: at(28, 0, 10), endedAt: null }; assert.ok(m.setTime(night, "startedAt", "23:50", new Date(2026, 11, 28, 0, 20))); assert.equal(night.startedAt, at(27, 23, 50));
});

test("Eigene Übungen zählen mit", () => {
  const d = data(), e = m.newExercise({ name: "Meine", muscle: "waden" });
  d.customExercises.push(e);
  d.workouts.push(workout("x", "2026-12-26T10:00", { [e.id]: [set(10, 10)] }));
  assert.equal(s.summary(d, s.period("week", 0, new Date("2026-12-26T12:00"))).muscles.waden, 1);
});

test("Kalender in Ortszeit, ohne offene Trainings", () => {
  assert.deepEqual(s.calendar(data(), 2026, 12), { "2026-12-20": ["sonntag"], "2026-12-21": ["a"], "2026-12-23": ["b"] });
});

test("Wochen in Folge", () => {
  const now = new Date("2026-12-27T12:00");
  assert.equal(s.weekStreak(data(), now), 2);
  assert.equal(s.weekStreak(data(), new Date("2026-12-29T12:00")), 2);
  assert.equal(s.weekStreak(data(), new Date("2027-01-05T12:00")), 0);
});

test("Zeiträume: Woche, Monat, Jahr", () => {
  const now = new Date("2026-03-31T12:00"), days = (k, n) => s.period(k, n, now).map(s.dayKey);
  assert.deepEqual(days("month", 1), ["2026-02-01", "2026-03-01"]);
  assert.deepEqual(days("month", 3), ["2025-12-01", "2026-01-01"]);
  assert.deepEqual(days("week", 0), ["2026-03-30", "2026-04-06"]);
  assert.deepEqual(days("week", 1), ["2026-03-23", "2026-03-30"]);
  assert.deepEqual(days("year", 1), ["2025-01-01", "2026-01-01"]);
  const d = data(); d.workouts.push(workout("okt", "2026-10-31T23:30", { [B]: [set(70, 5)] }));
  const count = (n) => s.summary(d, s.period("month", n, new Date("2026-12-31T12:00"))).count;
  assert.deepEqual([count(0), count(1), count(2)], [3, 0, 1]);
  assert.deepEqual(s.trends(d).get(B), [70, 80, 82.5]);
  assert.deepEqual(s.trends(d).get("plank"), [60]);
});

test("Vorgaben: Startwerte, eigene Pause, Plan vor beidem", () => {
  const d = m.emptyData();
  assert.deepEqual(m.targets(d, B), { sets: 3, repsMin: 0, repsMax: 0, restSec: 120, warmup: 0 });
  assert.equal(m.targets(d, "laufband").sets, 1);
  d.exerciseDefaults[B] = { sets: 2, repsMin: 10, repsMax: 10, restSec: 30, warmup: 1 };
  const free = m.newEntry(d, { exerciseId: B });
  assert.deepEqual([free.sets.length, free.sets.at(-1).reps, free.restSec, free.sets[0].warmup], [3, null, 30, true]);
  assert.equal(free.repsMin, undefined); // ohne Plan kein Ziel
  assert.equal(m.newEntry(d, { exerciseId: B, restSec: 200 }).restSec, 200);
  d.workouts.push(workout("w", "2026-12-20T18:00", { [B]: Array(5).fill(set(80, 8)) }));
  assert.equal(m.newEntry(d, { exerciseId: B }).sets.length, 5); // so viele wie beim letzten Mal
  assert.deepEqual(m.normalize(JSON.parse(JSON.stringify(d))), d);
});

test("Aufwärmsätze zählen nirgends mit, werden aber vorausgefüllt", () => {
  const d = m.emptyData(), warm = { ...set(300, 20), warmup: true };
  d.workouts.push(workout("w", "2026-12-26T18:00", { [B]: [warm, set(80, 8)] }));
  assert.deepEqual(s.records(d, B).topWeight.value, 80);
  assert.equal(s.exerciseHistory(d, B)[0].volume, 640);
  assert.equal(s.summary(d, s.period("week", 0, new Date("2026-12-26T12:00"))).muscles.brust, 1);
  assert.deepEqual(s.trends(d).get(B), [80]);
  assert.deepEqual(m.newEntry(d, { exerciseId: B }).sets.map((x) => [x.weight, !!x.warmup]), [[0, true], [null, false]]);
  assert.deepEqual(m.normalize(JSON.parse(JSON.stringify(d))), d);
});

test("Supersätze: verbinden, trennen, verschieben, Reihenfolge der Runden", () => {
  const list = () => ["a", "b", "c", "d"].map((exerciseId) => ({ exerciseId }));
  const shape = (l) => l.map((x, i) => x.exerciseId + (m.isLinked(l, i) ? "+" : "")).join("");
  const l = list(); m.toggleLink(l, 0); assert.equal(shape(l), "a+bcd");
  m.toggleLink(l, 1); assert.equal(shape(l), "a+b+cd");
  m.toggleLink(l, 0); assert.equal(shape(l), "ab+cd");
  l.splice(1, 1); m.tidyGroups(l); assert.equal(shape(l), "acd"); assert.ok(l.every((x) => !x.group));
  const x = list(); m.toggleLink(x, 0); m.toggleLink(x, 2); assert.equal(shape(x), "a+bc+d"); m.toggleLink(x, 1); assert.equal(shape(x), "a+b+c+d"); m.toggleLink(x, 1); assert.equal(shape(x), "a+bc+d");
  const [p, q] = [{ group: "g", sets: [{ ...set(1, 1, true), warmup: true }, set(1, 1, true), set(1, 1, false)] }, { group: "g", sets: [set(1, 1, false)] }];
  assert.equal(m.nextInSuperset([p, q], p, p.sets[1]), q);
  q.sets[0].done = true; assert.equal(m.nextInSuperset([p, q], q, q.sets[0]), undefined);
  assert.equal(m.nextInSuperset([p, q], p, p.sets[2]), undefined);
});

test("Timer: Pause der aktuellen Übung, nach dem letzten Satz die der nächsten", () => {
  const e = (exerciseId, restSec, group) => ({ exerciseId, restSec, sets: [set(1, 1, false), set(1, 1, false)], ...(group && { group }) });
  const w = { entries: [e("bank", 150), e("seit", 99), e("a", 60, "g"), e("b", 80, "g")] }, rest = () => m.restOf(w.entries, m.currentEntry(w));
  let at = 0; const tick = (i, k) => Object.assign(w.entries[i].sets[k], { done: true, doneAt: ++at });
  assert.equal(rest(), 150); tick(0, 0); assert.equal(rest(), 150); tick(0, 1); assert.equal(rest(), 99);
  tick(2, 0); assert.equal(rest(), 80); tick(3, 0); tick(2, 1); tick(3, 1); assert.equal(rest(), 99);
  tick(1, 0); tick(1, 1); assert.equal(rest(), 99);
});

test("Timer von Hand: läuft auch ohne festgelegte Pause und unabhängig von ihr", () => {
  const d = m.emptyData(), w = { entries: [] }, sec = () => m.timerSec(d, w);
  assert.equal(sec(), 120); d.settings.timerSec = 75; assert.equal(sec(), 75);
  w.entries = [{ exerciseId: B, restSec: 0, sets: [set(1, 1, false)] }]; assert.equal(sec(), 75);
  w.entries[0].restSec = 90; assert.equal(sec(), 90);
  w.restOff = true; assert.deepEqual([sec(), m.restNow(w)], [90, 0]);
});

test("Daten der ersten Version laden ohne Verlust", () => {
  const old = m.normalize({ version: 1, plans: [{ id: "p", name: "Alt", items: [{ exerciseId: B, sets: 4, repsMin: 6, repsMax: 8, restSec: 180 }] }], workouts: [data().workouts[0]], settings: { weekGoal: 4 } });
  assert.deepEqual(old.plans[0].items[0], { exerciseId: B, sets: 4, repsMin: 6, repsMax: 8, restSec: 180, warmup: 0 });
  assert.deepEqual([old.workouts.length, old.settings.weekGoal, old.settings.autoRest], [1, 4, true]);
});

test("Deutsche Daten der ersten Version laufen im englischen Stand weiter", () => {
  const old = m.normalize({ version: 1, plans: [], workouts: [{ ...workout("Freies Training", "2026-12-20T18:00", { [B]: [set(80, 5)], eigen: [set(20, 10)] }) }],
    customExercises: [{ id: "eigen", name: "Meine Übung", muscle: "brust", equipment: "Kurzhantel", secondary: [], type: "weight" }] });
  assert.equal(old.workouts[0].name, "Workout");
  assert.equal(old.workouts[0].entries.length, 2);
  assert.deepEqual([old.customExercises[0].name, old.customExercises[0].equipment], ["Meine Übung", "Dumbbell"]);
  assert.equal(m.exerciseMap(old).get(B).name, "Bench Press (Barbell)");
});

test("Backup: hin und zurück gleich, fremde Dateien abgelehnt, Kaputtes bereinigt", () => {
  const d = { ...data(), workouts: data().workouts.filter((w) => w.endedAt) };
  assert.deepEqual(m.normalize(JSON.parse(JSON.stringify(d))), d);
  for (const bad of [null, [], {}, "x", { plans: [], workouts: [], version: 2 }]) assert.throws(() => m.normalize(bad));
  const dirty = m.normalize({ plans: [null, { id: 1, items: [{}] }], workouts: [{ id: "x" }, null], customExercises: [{ id: "a", name: "A", muscle: "nix" }], settings: null });
  assert.deepEqual([dirty.plans.length, dirty.plans[0].items.length, dirty.workouts.length, dirty.customExercises.length, dirty.settings.weekGoal], [1, 0, 0, 0, 3]);
});

test("Beispieltrainings nutzen nur bekannte Übungen", () => {
  const ids = new Set(EXERCISES.map((e) => e.id));
  for (const [, items] of PLANS) for (const [id] of items) assert.ok(ids.has(id), id);
  assert.equal(demoData().plans.length, 3);
});

test("Service Worker ist aktuell (sonst: npm run release)", () => {
  assert.equal(readFileSync(new URL("../app/sw.js", import.meta.url), "utf8"), stamped());
});

test("Teile von Woche, Monat und Jahr", () => {
  const at = new Date(2026, 11, 28, 16), days = (kind) => s.parts(kind, s.period(kind, 0, at)).map(([a, b]) => Math.round((b - a) / 86400000));
  assert.deepEqual(days("week"), [1, 1, 1, 1, 1, 1, 1]);
  assert.deepEqual(days("month"), [7, 7, 7, 7, 3]);
  assert.deepEqual(days("year"), [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
});

test("Vergleich nur bis zum gleichen Punkt, solange der Zeitraum läuft", () => {
  const now = new Date(2026, 11, 28, 16);
  assert.deepEqual(s.before("week", 0, now), [new Date(2026, 11, 21), new Date(2026, 11, 21, 16)]);
  assert.deepEqual(s.before("week", 1, now), [new Date(2026, 11, 14), new Date(2026, 11, 21)]);
  assert.deepEqual(s.before("month", 0, new Date(2026, 2, 31, 9))[1], new Date(2026, 2, 1));
});

test("Allgemeine Zahlen und Serie", () => {
  const d = m.emptyData();
  for (const day of ["2026-11-30", "2026-12-07", "2026-12-08", "2026-12-21"]) d.workouts.push(workout(day, `${day}T18:00`, { [B]: [set(50, 5)] }));
  const all = s.overall(d, new Date("2026-12-28T00:00"));
  assert.deepEqual([all.count, all.streak, all.day, all.exerciseId, all.perWeek], [4, 2, 1, B, 1]);
});

test("Muskeln eines Plans", () => {
  const d = m.emptyData(), a = m.newPlan("A", [{ exerciseId: B, sets: 4 }]), b = m.newPlan("B", [{ exerciseId: "plank", sets: 3 }]);
  assert.deepEqual(s.planMuscles(d, [a, b]), { brust: 4, trizeps: 2, schultern: 2, core: 3 });
  const missing = s.missingMuscles(s.planMuscles(d, [a, b]));
  assert.ok(missing.includes("ruecken") && !missing.includes("core") && !missing.includes("cardio"));
});

test("Übung ersetzen übernimmt die Einstellungen, erledigte Sätze bleiben bei der alten", () => {
  const d = m.emptyData(), O = "schraegbank-kh", item = m.newPlan("A", [{ exerciseId: B, sets: 4, repsMin: 6, repsMax: 10, restSec: 150, warmup: 2, group: "g" }]).items[0];
  assert.deepEqual(m.replaceItem(d, item, O), { ...item, exerciseId: O });
  assert.deepEqual(m.replaceItem(d, item, "plank"), { ...item, exerciseId: "plank", repsMin: 0, repsMax: 0, warmup: 0 });
  const entry = m.newEntry(d, item), all = m.replaceEntry(d, entry, O);
  assert.equal(all.kept, null); assert.deepEqual(all.fresh, { ...entry, exerciseId: O });
  for (const x of entry.sets.slice(0, 3)) Object.assign(x, { weight: 50, reps: 8, done: true });
  const { fresh, kept } = m.replaceEntry(d, entry, O);
  assert.deepEqual([kept.exerciseId, kept.sets.length, kept.group], [B, 3, undefined]);
  assert.deepEqual([fresh.exerciseId, fresh.sets, fresh.restSec, fresh.group, fresh.repsMin], [O, Array.from({ length: 3 }, m.emptySet), 150, "g", 6]);
  assert.equal(entry.sets.length, 6);
});

test("Woche der Serie steigt nur mit erreichtem Ziel", () => {
  const d = m.emptyData(), now = new Date("2026-12-30T12:00"), add = (day, goal) => d.workouts.push({ ...workout(day, `${day}T10:00`, { [B]: [set(50, 5)] }), ...(goal && { goal }) });
  d.settings.weekGoal = 2;
  assert.deepEqual(s.weekLevel(d, now), { number: 0, count: 0, goal: 2, reached: false });
  add("2026-12-28", 2); assert.equal(s.weekLevel(d, now).number, 0);
  add("2026-12-29", 2); assert.deepEqual(s.weekLevel(d, now), { number: 1, count: 2, goal: 2, reached: true });
  add("2026-12-14"); add("2026-12-21", 2); assert.equal(s.weekLevel(d, now).number, 1); // Vorwoche zu wenig: Serie gerissen
  assert.equal(s.weekLevel(d, new Date("2026-12-27T12:00")).number, 1); // in der Vorwoche selbst war sie noch nicht gerissen
  assert.equal(s.overall(d).streak, 1);
  add("2026-12-22", 2); assert.deepEqual([s.weekLevel(d, now).number, s.overall(d).streak], [3, 3]); // älteres Training ohne Ziel zählt
  add("2026-11-30"); assert.equal(s.weekLevel(d, now).number, 3); // davor eine leere Woche
  d.settings.weekGoal = 5; assert.equal(s.weekLevel(d, now).number, 3); // schon erreicht, bleibt erreicht
});

test("Neues Wochenziel gilt nur für die laufende Woche und danach", () => {
  const d = m.emptyData(), day = (n) => new Date(Date.now() + n * 864e5), monday = new Date(); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7)); monday.setHours(0, 5, 0, 0);
  const add = (weeksAgo, n, goal) => { for (let i = 0; i < n; i++) { const at = new Date(monday); at.setDate(at.getDate() - 7 * weeksAgo); at.setMinutes(5 + i); d.workouts.push({ ...workout(`${weeksAgo}-${i}`, at.toISOString(), { [B]: [set(50, 5)] }), ...(goal && { goal }) }); } };
  const level = (now) => s.weekLevel(m.normalize(JSON.parse(JSON.stringify(d))), now); // wie nach Backup und Wiederherstellen
  d.settings.weekGoal = 2; add(3, 1); add(2, 2, 2); add(1, 2, 2);
  assert.equal(level().number, 3);
  s.setWeekGoal(d, 5); assert.deepEqual(level(), { number: 3, count: 0, goal: 5, reached: false }); // frühere Wochen bleiben
  s.setWeekGoal(d, 2); assert.equal(d.settings.goals.length, 1);
  add(0, 1); assert.deepEqual([level().number, s.overall(d).streak], [3, 3]); // Ziel noch offen: Stats und Startseite gleich
  d.workouts.pop();
  add(0, 2, 2); assert.equal(level().number, 4);
  s.setWeekGoal(d, 4); assert.deepEqual(level(), { number: 4, count: 2, goal: 2, reached: true }); // schon erreicht bleibt erreicht
  add(0, 1, 4); assert.equal(level().number, 4);
  assert.deepEqual([level(day(7)).number, level(day(7)).goal], [4, 4]); // auch nächste Woche noch
  d.workouts = d.workouts.filter((w) => !w.id.startsWith("0-")); d.settings.goals = []; s.setWeekGoal(d, 3); add(0, 2, 3);
  assert.equal(level().number, 3);
  s.setWeekGoal(d, 2); assert.equal(level().number, 4); // gesenkt: zählt jetzt und nächste Woche
  assert.equal(level(day(7)).number, 4);
  s.setWeekGoal(d, 3, day(7)); assert.equal(level(day(14)).number, 0); // leere Woche dazwischen
  assert.equal(s.weekLevel(d, day(7)).number, 4);
});

test("Training ohne Einträge zählt, lässt Gewichte und letzte Werte aber in Ruhe", () => {
  const d = m.emptyData(), now = new Date("2026-12-30T12:00");
  d.settings.weekGoal = 1; d.workouts.push(workout("home", "2026-12-22T10:00", { [B]: [set(50, 5)] }));
  const before = [m.lastSets(d, B), s.records(d, B), s.exerciseHistory(d, B)];
  const away = workout("away", "2026-12-29T10:00", { [B]: [{ ...set(50, 5), done: false }] });
  d.workouts.push({ ...m.finishWorkout(away, new Date("2026-12-29T11:00")), goal: 1 });
  const read = m.normalize(JSON.parse(JSON.stringify(d))); // wie nach Backup und Wiederherstellen
  assert.deepEqual(read.workouts[1].entries, []);
  assert.deepEqual([m.lastSets(read, B), s.records(read, B), s.exerciseHistory(read, B)], before);
  assert.deepEqual(s.weekLevel(read, now), { number: 2, count: 1, goal: 1, reached: true });
  assert.deepEqual(s.calendar(read, 2026, 12)["2026-12-29"], ["away"]);
});

test("Datum eines Trainings ändern: Uhrzeit und Dauer bleiben, Serie und Ziel ziehen mit", () => {
  const d = m.emptyData(), now = new Date("2026-12-30T12:00"), add = (at, goal) => { const w = { ...workout(at, `${at}:00`, { [B]: [set(50, 5)] }), goal }; w.endedAt = new Date(Date.parse(w.startedAt) + 36e5).toISOString(); d.workouts.push(w); return w; };
  d.settings.weekGoal = 2;
  add("2026-12-22T18:00", 2); const w = add("2026-12-29T18:30", 2);
  assert.equal(s.weekLevel(d, now).number, 0);
  assert.ok(s.moveWorkout(d, w, "2026-12-23", now));
  assert.deepEqual([w.startedAt, w.endedAt], [new Date("2026-12-23T18:30").toISOString(), new Date("2026-12-23T19:30").toISOString()]);
  assert.deepEqual(s.weekLevel(d, now), { number: 1, count: 0, goal: 2, reached: false });
  for (const bad of ["", "2026-12-31", "0002-01-01"]) assert.ok(!s.moveWorkout(d, w, bad, now)); assert.equal(s.dayKey(w.startedAt), "2026-12-23");
  assert.ok(s.moveWorkout(d, w, "2026-12-30", now)); assert.deepEqual([w.startedAt, w.endedAt], [new Date("2026-12-30T11:00").toISOString(), now.toISOString()]); // 18:30 kommt heute noch
  // Damals galt ein höheres Ziel: das heutige darf die Woche nicht erfüllen.
  d.workouts = []; d.settings.goals = [{ from: "2026-12-14", goal: 3 }, { from: "2026-12-28", goal: 2 }]; add("2026-12-22T18:00", 3); const late = add("2026-12-29T18:30", 2);
  s.moveWorkout(d, late, "2026-12-23", now); assert.equal(late.goal, 3); assert.equal(s.weekLevel(d, now).number, 0);
});

test("Unterstützte Übung: weniger Hilfe ist der Rekord, sie zählt nicht als bewegtes Gewicht", () => {
  const A = "klimmzug-maschine", d = { ...m.emptyData(), workouts: [
    workout("a", "2026-12-21T18:00", { [A]: [set(40, 8), set(45, 8)] }),
    workout("b", "2026-12-23T18:00", { [A]: [set(30, 6)], [B]: [set(80, 5)] }),
    workout("c", "2026-12-25T18:00", { [A]: [set(0, 3)] }),
  ] };
  assert.equal(s.records(d, A).topWeight.value, 0);
  assert.equal(s.records(d, A).e1rm, undefined);
  assert.deepEqual(s.exerciseHistory(d, A).map((p) => p.topWeight), [40, 30, 0]);
  assert.deepEqual(s.trends(d).get(A), [40, 30, 0]);
  assert.equal(s.lifted(m.exerciseMap(d), d.workouts[1]), 400);
  assert.equal(s.summary(d, [new Date("2026-12-20"), new Date("2026-12-30")]).volume, 400);
});

test("Unglaubwürdige Gewichte werden erkannt, bestätigte und normale nicht", () => {
  const odd = (d, weight, sure) => {
    const w = workout("neu", "2026-12-28T18:00", { [B]: [{ ...set(weight, 5), sure }] }, false);
    return m.oddWeight(d, w, w.entries[0], w.entries[0].sets[0]);
  };
  assert.deepEqual(odd(data(), 825), { best: 82.5 });
  assert.equal(odd(data(), 120), null);
  assert.equal(odd(data(), 825, 825), null);
  assert.deepEqual(odd(m.emptyData(), 6250), { best: 0 });
  assert.equal(odd(m.emptyData(), 200), null);
});

test("Sätze ohne Werte abhaken: zählen als Training, ändern aber keine Bestwerte", () => {
  const d = data(), all = [new Date(0), new Date(8e15)], keep = () => [m.lastSets(d, B), s.records(d, B), s.exerciseHistory(d, B), s.trends(d).get(B)];
  const last = keep(), before = s.summary(d, all), w = m.startWorkout(d, m.newPlan("Push", [{ exerciseId: B, sets: 2 }]), new Date("2026-12-26T18:00"));
  const [entry] = w.entries, [a, b] = entry.sets;
  assert.ok(m.isEmpty("weight", a) && !m.isEmpty("weight", { ...a, reps: 8 }) && !m.isEmpty("weight", { ...a, weight: 50 }));
  m.setBlank(a, true); a.done = true; m.setBlank(b, true); b.done = true;
  d.workouts.push(m.finishWorkout(w, new Date("2026-12-26T19:00")));
  Object.assign(d, m.normalize(JSON.parse(JSON.stringify(d))));
  assert.deepEqual(keep(), last);
  const after = s.summary(d, all);
  assert.deepEqual([after.count, after.sets, after.volume], [before.count + 1, before.sets + 2, before.volume]);
  assert.equal(m.suggestion([], entry, m.emptySet()), undefined);
  a.done = false; m.setBlank(a, false);
  assert.deepEqual(a, m.emptySet());
});

test("Gespeichertes Training bearbeiten: Offenes bleibt drin, nur leere Übungen gehen", () => {
  const d = data(), w = d.workouts.find((x) => x.id === "b"), before = s.records(d, B);
  w.entries = [
    { exerciseId: B, restSec: 90, note: "", sets: [set(82.5, 5), set(80, 8, false), m.warmupSet()] },
    { exerciseId: "klimmzug", restSec: 90, note: "", sets: [m.emptySet(), m.emptySet()] },
    { exerciseId: "beinpresse", restSec: 90, note: "", sets: [{ ...m.emptySet(), weight: 100 }, { ...m.emptySet(), reps: 9 }] },
    { exerciseId: "plank", restSec: 90, note: "", sets: [] },
  ];
  m.keepOpenSets(d, w);
  assert.deepEqual(w.entries.map((e) => [e.exerciseId, e.sets.length]), [[B, 3], ["klimmzug", 2], ["beinpresse", 2]]);
  assert.ok(w.entries.every((e) => e.sets.every((x) => x.done)));
  assert.deepEqual([w.entries[0].sets[1].weight, w.entries[0].sets[1].reps], [80, 8]);
  assert.ok(w.entries[1].sets.every((x) => x.blank) && w.entries[2].sets[0].blank && !w.entries[2].sets[1].blank);
  assert.deepEqual([w.entries[2].sets[0].weight, w.entries[2].sets[1].reps], [100, 9]);
  assert.deepEqual(s.records(d, B), before);
  assert.deepEqual(m.normalize(JSON.parse(JSON.stringify(d))).workouts.find((x) => x.id === "b"), w);
});

test("Einmalige Ergänzung: fehlende Übungen kommen ohne Werte dazu, genau einmal", () => {
  const items = [{ exerciseId: B, sets: 4, warmup: 2 }, { exerciseId: "butterfly", sets: 2, warmup: 1 }, { exerciseId: "klimmzug", sets: 3 }, { exerciseId: "beinstrecker", sets: 3, group: "g" }, { exerciseId: "beinbeuger-liegend", sets: 3, group: "g" }];
  const plan = m.newPlan("Full Body A", items), d = { ...m.emptyData(), plans: [plan] };
  const old = { ...workout("alt", "2026-12-29T18:00", { klimmzug: [set(0, 8)], [B]: [set(90, 2), set(80, 6)] }), planId: plan.id, name: "Workout" };
  const other = { ...workout("neu", "2026-12-30T18:00", { [B]: [set(80, 5)] }), planId: plan.id, name: "Full Body A" };
  d.workouts = [old, other]; d.active = m.startWorkout(d, plan, new Date("2026-12-31T18:00"));
  const copy = (x) => JSON.parse(JSON.stringify(x)), was = copy(d), last = m.lastSets(d, B);
  m.fillOnce(d);
  assert.deepEqual(old.entries.map((e) => e.exerciseId), items.map((i) => i.exerciseId));
  assert.deepEqual(old.entries[0].sets, was.workouts[0].entries[1].sets);
  assert.deepEqual(old.entries[2].sets, was.workouts[0].entries[0].sets);
  assert.deepEqual(old.entries[1].sets.map((x) => [!!x.warmup, !!x.blank, x.done, x.weight, x.reps]), [[true, false, true, 0, 0], [false, true, true, 0, 0], [false, true, true, 0, 0]]);
  assert.ok(m.isLinked(old.entries, 3));
  assert.deepEqual(copy([d.plans, d.workouts[1], d.active]), [was.plans, was.workouts[1], was.active]);
  assert.deepEqual(m.lastSets(d, B), last);
  old.entries.splice(1, 1); m.keepOpenSets(d, old);
  const next = m.normalize(copy(d)); m.fillOnce(next);
  assert.equal(next.workouts[0].entries.length, 4);
});

test("Laufendes Training auf einen früheren Tag legen: Beginn und Dauer laufen weiter, beim Beenden wandert es", () => {
  const d = m.emptyData(), now = new Date("2026-12-31T20:32"), w = { id: "x", startedAt: new Date("2026-12-31T18:02").toISOString(), endedAt: null, entries: [] };
  assert.ok(!m.planDay(w, "2027-01-01", now)); assert.ok(!m.planDay(w, "", now)); assert.equal(w.day, undefined);
  assert.ok(m.planDay(w, "2026-12-30", now)); assert.equal(s.dayOf(w), "2026-12-30"); assert.equal(w.startedAt, new Date("2026-12-31T18:02").toISOString());
  assert.equal(m.normalize({ ...d, active: w }).active.day, "2026-12-30");
  const { day, ...done } = m.finishWorkout(w, now); assert.ok(s.moveWorkout(d, done, day, now));
  assert.deepEqual([done.startedAt, done.endedAt], ["2026-12-30T18:02", "2026-12-30T20:32"].map((t) => new Date(t).toISOString()));
  assert.ok(m.planDay(w, "2026-12-31", now)); assert.ok(!("day" in w));
});

test("Einmalige Ergänzung läuft auch nach geändertem Datum nur einmal", () => {
  const plan = m.newPlan("Full Body A", [{ exerciseId: B, sets: 1 }, { exerciseId: "klimmzug", sets: 1 }]), d = { ...m.emptyData(), plans: [plan] }, now = new Date("2026-12-31T20:32");
  const w = { ...workout("a", "2026-12-29T18:00", { [B]: [set(90, 2)] }), planId: plan.id, name: "Full Body A", goal: 3 }; d.workouts = [w];
  m.fillOnce(d); assert.equal(w.entries.length, 2); w.entries.pop();
  assert.ok(s.moveWorkout(d, w, "2026-12-28", now)); m.fillOnce(d); assert.ok(s.moveWorkout(d, w, "2026-12-29", now));
  const next = m.normalize(JSON.parse(JSON.stringify(d))); m.fillOnce(next); assert.equal(next.workouts[0].entries.length, 1);
});

test("Übung in einem gespeicherten Training ersetzen: Sätze bleiben, nur unpassende Werte gehen", () => {
  const d = m.emptyData(), warm = { ...m.warmupSet(), done: true }, entry = { exerciseId: B, restSec: 90, note: "", repsMin: 6, repsMax: 8, group: "g", sets: [warm, { ...set(80, 8), sure: 80 }, { ...set(0, 0), blank: true }] }, was = JSON.stringify(entry);
  const same = m.replaceSaved(d, entry, "schraegbank-kh"); assert.deepEqual(same, { ...entry, exerciseId: "schraegbank-kh", sets: [warm, set(80, 8), entry.sets[2]] });
  const body = m.replaceSaved(d, entry, "klimmzug"); assert.deepEqual(body.sets.map((x) => [x.weight, x.reps, !!x.blank, x.done]), [[0, 0, false, true], [0, 8, false, true], [0, 0, true, true]]);
  assert.deepEqual(m.replaceSaved(d, entry, "klimmzug-maschine").sets[1], { ...set(0, 8), blank: true });
  const time = m.replaceSaved(d, entry, "plank"); assert.deepEqual([time.repsMin, time.sets.length, time.sets.every((x) => x.done && x.blank)], [0, 2, true]);
  assert.equal(m.replaceSaved(d, { ...entry, sets: [warm] }, "plank").sets.length, 1);
  assert.equal(JSON.stringify(entry), was);
});

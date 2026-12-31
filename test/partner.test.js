import test from "node:test";
import assert from "node:assert/strict";
import { emptyData, normalize } from "../app/js/model.js";
import { pairLevel, together } from "../app/js/partner.js";

// Mittwoch; Wochen beginnen am Montag, day zählt ab dem Montag dieser Woche.
const now = new Date(2026, 11, 30, 20), at = (day) => new Date(2026, 11, 28 + day, 10).toISOString();
const own = (days) => days.map((day, i) => ({ id: `w${i}`, name: "W", planId: null, startedAt: at(day), endedAt: at(day), entries: [], goal: 2 }));
const pair = (mine, theirs, since = -14) => ({ ...emptyData(), workouts: own(mine), settings: { ...emptyData().settings, weekGoal: 2, goals: [{ from: "2000-01-03", goal: 2 }] },
  partner: { name: "Mia", color: "pink", goal: 1, since: at(since), workouts: theirs.map(at), training: null } });

test("Gemeinsame Serie: zählt nur Wochen, in denen beide ihr eigenes Ziel erreichen", () => {
  assert.deepEqual([together(pair([-14, -13, -7, -6, 0], [-14, -7]), now)].map((t) => [t.number, t.reached]), [[2, false]]);
  assert.deepEqual([together(pair([-14, -13, -7, -6, 0, 1], [-14, -7, 1]), now)].map((t) => [t.number, t.reached]), [[3, true]]);
  assert.equal(together(pair([-14, -13, -7, -6, 0], [-14]), now).number, 0, "Partner hat letzte Woche ausgelassen");
  assert.equal(together(pair([-14, -13, -7, 0], [-14, -7]), now).number, 0, "eigenes Ziel letzte Woche verfehlt");
});
test("Gemeinsame Serie beginnt mit dem Verbinden", () => {
  assert.equal(together(pair([-14, -13, -7, -6], [-14, -7], -5), now).number, 1);
});
test("Flammenstand: groß die eigene, klein die des Partners", () => {
  const { mine, theirs, training } = pairLevel(pair([0], []), now);
  assert.deepEqual([mine, theirs, training], [0.5, 0, false]);
});
test("Partner bleibt im Backup, Kaputtes fällt weg", () => {
  const data = pair([0], [1]);
  assert.deepEqual(normalize(JSON.parse(JSON.stringify(data))).partner, data.partner);
  assert.equal("partner" in normalize({ ...data, partner: { name: "Mia" } }), false);
});

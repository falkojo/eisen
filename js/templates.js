// Vorschläge. Übung: [id, Sätze, Wdh. von, Wdh. bis, Pause in Sekunden, Aufwärmsätze]

export const TEMPLATES = [
  { id: "ppl", name: "Push, Pull, Legs", hint: "3 workouts, ideally 6 days a week", plans: [
    ["Push", [["bankdruecken-lh", 4, 6, 10, 150, 2], ["schraegbank-kh", 3, 8, 12, 120], ["butterfly", 2, 10, 15, 90], ["seitheben-kabel", 4, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75], ["trizepsdruecken-seil", 2, 10, 15, 75]]],
    ["Pull", [["latzug", 4, 8, 12, 120, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["ueberzuege-kabel", 2, 10, 15, 90], ["reverse-butterfly", 3, 12, 20, 75], ["curls-schraegbank", 3, 8, 12, 75], ["hammercurls", 2, 10, 15, 75]]],
    ["Legs", [["kniebeuge", 4, 6, 10, 180, 2], ["rdl", 3, 8, 12, 150], ["beinstrecker", 3, 10, 15, 90], ["beinbeuger-sitzend", 3, 10, 15, 90], ["hip-thrust", 2, 8, 12, 120], ["wadenheben-stehend", 5, 8, 15, 75]]],
  ] },
  { id: "frauen", name: "Women, Glute Focus", hint: "4 workouts, 4 days a week", plans: [
    ["Glutes & Legs A", [["hip-thrust", 4, 8, 12, 150, 2], ["split-squats", 3, 8, 12, 120], ["rdl", 3, 8, 12, 120], ["abduktion", 4, 12, 20, 75], ["wadenheben-stehend", 3, 10, 15, 75]]],
    ["Upper Body A", [["latzug", 4, 8, 12, 120, 1], ["schraegbank-kh", 4, 8, 12, 120, 1], ["rudern-kabel", 3, 8, 12, 120], ["seitheben-kh", 3, 12, 20, 75], ["trizeps-ueberkopf", 2, 10, 15, 75], ["curls-kh", 2, 10, 15, 75]]],
    ["Glutes & Legs B", [["kniebeuge", 4, 6, 10, 180, 2], ["hip-thrust", 4, 10, 15, 120, 1], ["beinbeuger-sitzend", 4, 10, 15, 90], ["kickbacks", 4, 12, 20, 75]]],
    ["Upper Body B", [["rudern-brustgestuetzt", 4, 8, 12, 120, 1], ["schulterdruecken-kh", 3, 8, 12, 120, 1], ["brustpresse", 3, 8, 12, 120], ["latzug-neutral", 3, 8, 12, 120], ["seitheben-kabel", 3, 12, 20, 75]]],
  ] },
  { id: "gk", name: "Full Body A & B", hint: "2 workouts, alternating 2 to 4 days a week", plans: [
    ["Full Body A", [["kniebeuge", 4, 6, 10, 180, 2], ["bankdruecken-lh", 4, 6, 10, 150, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["beinbeuger-sitzend", 3, 10, 15, 90], ["seitheben-kabel", 3, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75]]],
    ["Full Body B", [["rdl", 4, 8, 12, 150, 2], ["schraegbank-kh", 4, 8, 12, 120, 1], ["latzug", 4, 8, 12, 120, 1], ["beinpresse", 4, 8, 12, 120], ["curls-schraegbank", 3, 8, 12, 75], ["wadenheben-stehend", 3, 8, 15, 75]]],
  ] },
];

/** Übungen einer Vorlage als Planeinträge. */
export const templateItems = (items) =>
  items.map(([exerciseId, sets, repsMin, repsMax, restSec, warmup = 0]) => ({ exerciseId, sets, repsMin, repsMax, restSec, warmup }));

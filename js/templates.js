// Vorlagen. Übung: [id, Sätze, Wdh. von, Wdh. bis, Pause in Sekunden, Aufwärmsätze]
// Die Studien stützen die Bausteine (Satzzahl, Wiederholungen, Pausen, Übungswahl), nicht den fertigen Plan als Ganzes.
const VOLUME = ["ACSM guidelines 2026: about 10 sets per muscle and week to build muscle", "https://acsm.org/resistance-training-guidelines-update-2026/"];
const REPS = ["Review 2021: muscles grow across a wide range of reps if the sets are hard", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7927075/"];
const REST = ["Meta-analysis 2024: resting more than 60 seconds has a small benefit", "https://doaj.org/article/18363f4031e0487793db2084bee23f38"];
const SPLIT = ["Meta-analysis 2024: split and full body build the same muscle with equal sets", "https://pubmed.ncbi.nlm.nih.gov/38595233/"];
const LEG_CURL = ["Study: seated leg curls led to more growth than lying leg curls", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7969179/"];

export const TEMPLATES = [
  { id: "ppl", name: "Push, Pull, Legs", hint: "3 workouts, ideally 6 days a week",
    why: "Doing each workout twice a week gives every major muscle at least 10 sets. With only 3 days it is half of that.",
    sources: [VOLUME, REPS, REST, SPLIT, LEG_CURL], plans: [
    ["Push", [["bankdruecken-lh", 4, 6, 10, 150, 2], ["schraegbank-kh", 3, 8, 12, 120], ["butterfly", 2, 10, 15, 90], ["seitheben-kabel", 4, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75], ["trizepsdruecken-seil", 2, 10, 15, 75]]],
    ["Pull", [["latzug", 4, 8, 12, 120, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["ueberzuege-kabel", 2, 10, 15, 90], ["reverse-butterfly", 3, 12, 20, 75], ["curls-schraegbank", 3, 8, 12, 75], ["hammercurls", 2, 10, 15, 75]]],
    ["Legs", [["kniebeuge", 4, 6, 10, 180, 2], ["rdl", 3, 8, 12, 150], ["beinstrecker", 3, 10, 15, 90], ["beinbeuger-sitzend", 3, 10, 15, 90], ["hip-thrust", 2, 8, 12, 120], ["wadenheben-stehend", 5, 8, 15, 75]]],
  ] },
  { id: "frauen", name: "Women, Glute Focus", hint: "4 workouts, 4 days a week",
    why: "The glutes get 16 direct sets a week and also work during squats, split squats and deadlifts. Relative to their size, women build muscle just as well as men. So only the focus is different here, not the way of training.",
    sources: [["Study 2023: hip thrusts and squats grew the glutes similarly, squats also grew the thighs", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10593473/"],
      ["Meta-analysis 2025: similar relative muscle growth in women and men", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11869894/"], VOLUME, REPS, REST, LEG_CURL], plans: [
    ["Glutes & Legs A", [["hip-thrust", 4, 8, 12, 150, 2], ["split-squats", 3, 8, 12, 120], ["rdl", 3, 8, 12, 120], ["abduktion", 4, 12, 20, 75], ["wadenheben-stehend", 3, 10, 15, 75]]],
    ["Upper Body A", [["latzug", 4, 8, 12, 120, 1], ["schraegbank-kh", 4, 8, 12, 120, 1], ["rudern-kabel", 3, 8, 12, 120], ["seitheben-kh", 3, 12, 20, 75], ["trizeps-ueberkopf", 2, 10, 15, 75], ["curls-kh", 2, 10, 15, 75]]],
    ["Glutes & Legs B", [["kniebeuge", 4, 6, 10, 180, 2], ["hip-thrust", 4, 10, 15, 120, 1], ["beinbeuger-sitzend", 4, 10, 15, 90], ["kickbacks", 4, 12, 20, 75]]],
    ["Upper Body B", [["rudern-brustgestuetzt", 4, 8, 12, 120, 1], ["schulterdruecken-kh", 3, 8, 12, 120, 1], ["brustpresse", 3, 8, 12, 120], ["latzug-neutral", 3, 8, 12, 120], ["seitheben-kabel", 3, 12, 20, 75]]],
  ] },
  { id: "gk", name: "Full Body A & B", hint: "2 workouts, alternating 2 to 4 days a week",
    why: "Two days a week give the major muscles about 7 to 8 sets. For maximum growth, alternate A and B on 3 to 4 days to get above 10 sets.",
    sources: [SPLIT, ["Study 2022 with 50 women: full body twice a week worked as well as a four-day split", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9107721/"], VOLUME, REPS, REST, LEG_CURL], plans: [
    ["Full Body A", [["kniebeuge", 4, 6, 10, 180, 2], ["bankdruecken-lh", 4, 6, 10, 150, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["beinbeuger-sitzend", 3, 10, 15, 90], ["seitheben-kabel", 3, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75]]],
    ["Full Body B", [["rdl", 4, 8, 12, 150, 2], ["schraegbank-kh", 4, 8, 12, 120, 1], ["latzug", 4, 8, 12, 120, 1], ["beinpresse", 4, 8, 12, 120], ["curls-schraegbank", 3, 8, 12, 75], ["wadenheben-stehend", 3, 8, 15, 75]]],
  ] },
];

/** Übungen einer Vorlage als Planeinträge. */
export const templateItems = (items) =>
  items.map(([exerciseId, sets, repsMin, repsMax, restSec, warmup = 0]) => ({ exerciseId, sets, repsMin, repsMax, restSec, warmup }));

// Vorlagen. Übung: [id, Sätze, Wdh. von, Wdh. bis, Pause in Sekunden, Aufwärmsätze]
// Die Studien stützen die Bausteine (Satzzahl, Wiederholungen, Pausen, Übungswahl), nicht den fertigen Plan als Ganzes.
const VOLUME = ["ACSM-Leitlinie 2026: für Muskelaufbau etwa 10 Sätze pro Muskel und Woche", "https://acsm.org/resistance-training-guidelines-update-2026/"];
const REPS = ["Übersichtsarbeit 2021: Muskeln wachsen in einem breiten Wiederholungsbereich, wenn die Sätze anstrengend sind", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7927075/"];
const REST = ["Meta-Analyse 2024: mehr als 60 Sekunden Pause bringt einen kleinen Vorteil", "https://doaj.org/article/18363f4031e0487793db2084bee23f38"];
const SPLIT = ["Meta-Analyse 2024: Split und Ganzkörper bauen bei gleicher Satzzahl gleich viel Muskeln auf", "https://pubmed.ncbi.nlm.nih.gov/38595233/"];
const LEG_CURL = ["Studie: Beinbeuger sitzend brachte mehr Wachstum als liegend", "https://pmc.ncbi.nlm.nih.gov/articles/PMC7969179/"];

export const TEMPLATES = [
  { id: "ppl", name: "Push, Pull, Beine", hint: "3 Einheiten, am besten 6 Tage pro Woche",
    why: "Jede Einheit zweimal pro Woche ergibt für alle großen Muskeln mindestens 10 Sätze. Bei nur 3 Tagen ist es die Hälfte.",
    sources: [VOLUME, REPS, REST, SPLIT, LEG_CURL], plans: [
    ["Push", [["bankdruecken-lh", 4, 6, 10, 150, 2], ["schraegbank-kh", 3, 8, 12, 120], ["butterfly", 2, 10, 15, 90], ["seitheben-kabel", 4, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75], ["trizepsdruecken-seil", 2, 10, 15, 75]]],
    ["Pull", [["latzug", 4, 8, 12, 120, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["ueberzuege-kabel", 2, 10, 15, 90], ["reverse-butterfly", 3, 12, 20, 75], ["curls-schraegbank", 3, 8, 12, 75], ["hammercurls", 2, 10, 15, 75]]],
    ["Beine", [["kniebeuge", 4, 6, 10, 180, 2], ["rdl", 3, 8, 12, 150], ["beinstrecker", 3, 10, 15, 90], ["beinbeuger-sitzend", 3, 10, 15, 90], ["hip-thrust", 2, 8, 12, 120], ["wadenheben-stehend", 5, 8, 15, 75]]],
  ] },
  { id: "frauen", name: "Frauen-Split mit Fokus Gesäß", hint: "4 Einheiten, 4 Tage pro Woche",
    why: "Das Gesäß bekommt pro Woche 16 direkte Sätze und arbeitet bei Kniebeugen, Split Squats und Kreuzheben zusätzlich mit. Frauen bauen im Verhältnis genauso gut Muskeln auf wie Männer. Anders ist hier also nur der Schwerpunkt, nicht die Art zu trainieren.",
    sources: [["Studie 2023: Hip Thrust und Kniebeugen ließen das Gesäß ähnlich wachsen, Kniebeugen zusätzlich die Oberschenkel", "https://pmc.ncbi.nlm.nih.gov/articles/PMC10593473/"],
      ["Meta-Analyse 2025: im Verhältnis ähnlicher Muskelaufbau bei Frauen und Männern", "https://pmc.ncbi.nlm.nih.gov/articles/PMC11869894/"], VOLUME, REPS, REST, LEG_CURL], plans: [
    ["Gesäß und Beine A", [["hip-thrust", 4, 8, 12, 150, 2], ["split-squats", 3, 8, 12, 120], ["rdl", 3, 8, 12, 120], ["abduktion", 4, 12, 20, 75], ["wadenheben-stehend", 3, 10, 15, 75]]],
    ["Oberkörper A", [["latzug", 4, 8, 12, 120, 1], ["schraegbank-kh", 4, 8, 12, 120, 1], ["rudern-kabel", 3, 8, 12, 120], ["seitheben-kh", 3, 12, 20, 75], ["trizeps-ueberkopf", 2, 10, 15, 75], ["curls-kh", 2, 10, 15, 75]]],
    ["Gesäß und Beine B", [["kniebeuge", 4, 6, 10, 180, 2], ["hip-thrust", 4, 10, 15, 120, 1], ["beinbeuger-sitzend", 4, 10, 15, 90], ["kickbacks", 4, 12, 20, 75]]],
    ["Oberkörper B", [["rudern-brustgestuetzt", 4, 8, 12, 120, 1], ["schulterdruecken-kh", 3, 8, 12, 120, 1], ["brustpresse", 3, 8, 12, 120], ["latzug-neutral", 3, 8, 12, 120], ["seitheben-kabel", 3, 12, 20, 75]]],
  ] },
  { id: "gk", name: "Ganzkörper A und B", hint: "2 Einheiten, 2 bis 4 Tage pro Woche im Wechsel",
    why: "Zwei Tage pro Woche ergeben etwa 7 bis 8 Sätze für die großen Muskeln. Wer das Maximum will, wechselt A und B an 3 bis 4 Tagen ab und kommt so über 10 Sätze.",
    sources: [SPLIT, ["Studie 2022 mit 50 Frauen: zweimal Ganzkörper war so wirksam wie ein Split an vier Tagen", "https://pmc.ncbi.nlm.nih.gov/articles/PMC9107721/"], VOLUME, REPS, REST, LEG_CURL], plans: [
    ["Ganzkörper A", [["kniebeuge", 4, 6, 10, 180, 2], ["bankdruecken-lh", 4, 6, 10, 150, 2], ["rudern-brustgestuetzt", 4, 8, 12, 120], ["beinbeuger-sitzend", 3, 10, 15, 90], ["seitheben-kabel", 3, 12, 20, 75], ["trizeps-ueberkopf", 3, 10, 15, 75]]],
    ["Ganzkörper B", [["rdl", 4, 8, 12, 150, 2], ["schraegbank-kh", 4, 8, 12, 120, 1], ["latzug", 4, 8, 12, 120, 1], ["beinpresse", 4, 8, 12, 120], ["curls-schraegbank", 3, 8, 12, 75], ["wadenheben-stehend", 3, 8, 15, 75]]],
  ] },
];

/** Übungen einer Vorlage als Planeinträge. */
export const templateItems = (items) =>
  items.map(([exerciseId, sets, repsMin, repsMax, restSec, warmup = 0]) => ({ exerciseId, sets, repsMin, repsMax, restSec, warmup }));

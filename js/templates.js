// Startpläne: [Übung, Sätze, Wdh. von, Wdh. bis, Pause in Sekunden]
export const TEMPLATES = [
  { id: "ppl", name: "Push, Pull, Beine", hint: "3 bis 6 Tage pro Woche", plans: [
    ["Push", [["bankdruecken-lh", 4, 6, 8, 180], ["schraegbank-kh", 3, 8, 12, 120], ["schulterpresse", 3, 8, 12, 120], ["seitheben-kh", 3, 12, 15, 75], ["trizepsdruecken-kabel", 3, 10, 15, 75]]],
    ["Pull", [["latzug", 4, 8, 12, 120], ["rudern-kabel", 3, 8, 12, 120], ["face-pulls", 3, 12, 15, 75], ["curls-kh", 3, 8, 12, 90], ["hammercurls", 3, 10, 12, 75]]],
    ["Beine", [["kniebeuge", 4, 6, 8, 180], ["rdl", 3, 8, 10, 150], ["beinpresse", 3, 10, 12, 120], ["beinbeuger-sitzend", 3, 10, 12, 90], ["wadenheben-stehend", 4, 10, 15, 60]]],
  ] },
  { id: "gk", name: "Ganzkörper A und B", hint: "2 bis 3 Tage pro Woche", plans: [
    ["Ganzkörper A", [["kniebeuge", 3, 6, 10, 180], ["bankdruecken-lh", 3, 6, 10, 150], ["rudern-kabel", 3, 8, 12, 120], ["seitheben-kh", 3, 12, 15, 75], ["plank", 3, 30, 60, 60]]],
    ["Ganzkörper B", [["rdl", 3, 8, 10, 150], ["schulterdruecken-kh", 3, 8, 12, 120], ["latzug", 3, 8, 12, 120], ["hip-thrust", 3, 8, 12, 120], ["curls-kh", 3, 10, 12, 75]]],
  ] },
  { id: "ouk", name: "Oberkörper, Unterkörper", hint: "2 bis 4 Tage pro Woche", plans: [
    ["Oberkörper", [["bankdruecken-lh", 4, 6, 10, 150], ["rudern-kabel", 4, 8, 12, 120], ["schulterdruecken-kh", 3, 8, 12, 120], ["latzug", 3, 8, 12, 120], ["curls-kh", 2, 10, 12, 75], ["trizepsdruecken-kabel", 2, 10, 12, 75]]],
    ["Unterkörper", [["kniebeuge", 4, 6, 10, 180], ["hip-thrust", 3, 8, 12, 120], ["beinbeuger-sitzend", 3, 10, 12, 90], ["beinstrecker", 3, 10, 15, 90], ["wadenheben-stehend", 3, 10, 15, 60]]],
  ] },
];

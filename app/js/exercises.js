// Fertige Übungsliste. type: "weight" (kg x Wdh.), "bodyweight" (Wdh., optional Zusatzgewicht), "time" (Sekunden).
// secondary-Muskeln zählen in der Wochenstatistik als halber Satz.
export const MUSCLES = {
  brust: "Brust", ruecken: "Rücken", schultern: "Schultern", bizeps: "Bizeps", trizeps: "Trizeps",
  quadrizeps: "Quadrizeps", beinbeuger: "Beinbeuger", gesaess: "Gesäß", waden: "Waden", core: "Bauch & Core",
};

const list = [
  // id, Name, Hauptmuskel, Nebenmuskeln, Gerät, Typ
  ["bankdruecken-lh", "Bankdrücken (Langhantel)", "brust", ["trizeps", "schultern"], "Langhantel"],
  ["bankdruecken-kh", "Bankdrücken (Kurzhantel)", "brust", ["trizeps", "schultern"], "Kurzhantel"],
  ["schraegbank-lh", "Schrägbankdrücken (Langhantel)", "brust", ["schultern", "trizeps"], "Langhantel"],
  ["schraegbank-kh", "Schrägbankdrücken (Kurzhantel)", "brust", ["schultern", "trizeps"], "Kurzhantel"],
  ["brustpresse", "Brustpresse", "brust", ["trizeps", "schultern"], "Maschine"],
  ["butterfly", "Butterfly", "brust", [], "Maschine"],
  ["cable-fly", "Fliegende am Kabelzug", "brust", [], "Kabel"],
  ["dips", "Dips", "brust", ["trizeps", "schultern"], "Körpergewicht", "bodyweight"],
  ["liegestuetze", "Liegestütze", "brust", ["trizeps", "schultern"], "Körpergewicht", "bodyweight"],

  ["klimmzug", "Klimmzüge", "ruecken", ["bizeps"], "Körpergewicht", "bodyweight"],
  ["latzug", "Latzug", "ruecken", ["bizeps"], "Kabel"],
  ["latzug-eng", "Latzug (enger Griff)", "ruecken", ["bizeps"], "Kabel"],
  ["rudern-lh", "Rudern vorgebeugt (Langhantel)", "ruecken", ["bizeps"], "Langhantel"],
  ["rudern-kh", "Rudern einarmig (Kurzhantel)", "ruecken", ["bizeps"], "Kurzhantel"],
  ["rudern-kabel", "Rudern sitzend (Kabel)", "ruecken", ["bizeps"], "Kabel"],
  ["rudern-maschine", "Rudern (Maschine)", "ruecken", ["bizeps"], "Maschine"],
  ["t-bar-rudern", "T-Bar-Rudern", "ruecken", ["bizeps"], "Langhantel"],
  ["kreuzheben", "Kreuzheben", "ruecken", ["gesaess", "beinbeuger"], "Langhantel"],
  ["rueckenstrecker", "Rückenstrecker", "ruecken", ["gesaess", "beinbeuger"], "Körpergewicht", "bodyweight"],
  ["shrugs", "Shrugs", "ruecken", [], "Kurzhantel"],

  ["schulterdruecken-lh", "Schulterdrücken (Langhantel)", "schultern", ["trizeps"], "Langhantel"],
  ["schulterdruecken-kh", "Schulterdrücken (Kurzhantel)", "schultern", ["trizeps"], "Kurzhantel"],
  ["schulterpresse", "Schulterpresse", "schultern", ["trizeps"], "Maschine"],
  ["seitheben-kh", "Seitheben (Kurzhantel)", "schultern", [], "Kurzhantel"],
  ["seitheben-kabel", "Seitheben (Kabel)", "schultern", [], "Kabel"],
  ["reverse-butterfly", "Reverse Butterfly", "schultern", ["ruecken"], "Maschine"],
  ["face-pulls", "Face Pulls", "schultern", ["ruecken"], "Kabel"],

  ["curls-lh", "Bizepscurls (Langhantel/SZ)", "bizeps", [], "Langhantel"],
  ["curls-kh", "Bizepscurls (Kurzhantel)", "bizeps", [], "Kurzhantel"],
  ["hammercurls", "Hammercurls", "bizeps", [], "Kurzhantel"],
  ["curls-kabel", "Bizepscurls (Kabel)", "bizeps", [], "Kabel"],
  ["scottcurls", "Scottcurls", "bizeps", [], "Maschine"],

  ["trizepsdruecken-kabel", "Trizepsdrücken (Kabel)", "trizeps", [], "Kabel"],
  ["trizeps-ueberkopf", "Trizepsstrecken über Kopf", "trizeps", [], "Kabel"],
  ["french-press", "French Press", "trizeps", [], "Langhantel"],
  ["bankdruecken-eng", "Enges Bankdrücken", "trizeps", ["brust", "schultern"], "Langhantel"],

  ["kniebeuge", "Kniebeugen (Langhantel)", "quadrizeps", ["gesaess"], "Langhantel"],
  ["frontkniebeuge", "Frontkniebeugen", "quadrizeps", ["gesaess"], "Langhantel"],
  ["hackenschmidt", "Hackenschmidt-Kniebeugen", "quadrizeps", ["gesaess"], "Maschine"],
  ["beinpresse", "Beinpresse", "quadrizeps", ["gesaess"], "Maschine"],
  ["beinstrecker", "Beinstrecker", "quadrizeps", [], "Maschine"],
  ["split-squats", "Bulgarische Split Squats", "quadrizeps", ["gesaess"], "Kurzhantel"],
  ["ausfallschritte", "Ausfallschritte", "quadrizeps", ["gesaess"], "Kurzhantel"],

  ["rdl", "Rumänisches Kreuzheben", "beinbeuger", ["gesaess", "ruecken"], "Langhantel"],
  ["beinbeuger-liegend", "Beinbeuger liegend", "beinbeuger", [], "Maschine"],
  ["beinbeuger-sitzend", "Beinbeuger sitzend", "beinbeuger", [], "Maschine"],

  ["hip-thrust", "Hip Thrust", "gesaess", ["beinbeuger"], "Langhantel"],
  ["abduktion", "Abduktion", "gesaess", [], "Maschine"],
  ["kickbacks", "Kickbacks (Kabel)", "gesaess", [], "Kabel"],

  ["wadenheben-stehend", "Wadenheben stehend", "waden", [], "Maschine"],
  ["wadenheben-sitzend", "Wadenheben sitzend", "waden", [], "Maschine"],

  ["plank", "Plank", "core", [], "Körpergewicht", "time"],
  ["beinheben", "Beinheben hängend", "core", [], "Körpergewicht", "bodyweight"],
  ["crunch-kabel", "Crunches (Kabel)", "core", [], "Kabel"],
  ["crunches", "Crunches", "core", [], "Körpergewicht", "bodyweight"],
];

export const EXERCISES = list.map(([id, name, muscle, secondary, equipment, type = "weight"]) =>
  ({ id, name, muscle, secondary, equipment, type, custom: false }));

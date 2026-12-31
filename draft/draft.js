// Nur für den Entwurf: erfundene Partnerin "Mia" und eine Leiste oben, mit der man sie trainieren lässt. Gehört nicht zur App.
import { demoData } from "./js/demo.js";
import * as store from "./js/store.js";
import { weekKey } from "./js/stats.js";

const at = (now, monday, day, hour) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + day, hour, 10);
/** Ein Zeitpunkt am gewünschten Wochentag, spätestens kurz vor jetzt. */
const early = (now, monday, day, hour, gap) => new Date(Math.min(at(now, monday, day, hour), now - gap * 3600000));

/** Du 2 von 3, Mia 1 von 2, seit vier vollen Wochen zusammen: So fehlt beiden genau ein Training. */
export function sample(now = new Date()) {
  const data = demoData(now), [y, m, d] = weekKey(now).split("-").map(Number), monday = new Date(y, m - 1, d);
  const old = data.workouts.filter((w) => new Date(w.startedAt) < monday), template = old.slice(-3);
  data.workouts = [...old, ...[0, 2].map((day, i) => {
    const start = early(now, monday, Math.min(day, (now.getDay() + 6) % 7), i ? 18 : 9, i ? 2 : 5), w = structuredClone(template[i]);
    return { ...w, id: `demo-now-${i}`, startedAt: start.toISOString(), endedAt: new Date(+start + 64 * 60000).toISOString() };
  })];
  data.settings.name = "Falk";
  data.partner = { name: "Mia", color: "pink", goal: 2, since: at(now, monday, -28, 12).toISOString(), training: null,
    workouts: [...[4, 3, 2, 1].flatMap((week) => [1, 4].map((day) => at(now, monday, day - 7 * week, 17).toISOString())), early(now, monday, Math.min(1, (now.getDay() + 6) % 7), 17, 3).toISOString()] };
  return data;
}
globalThis.duoSample = sample;

const bar = document.getElementById("draft");
const tell = (kind, change) => { dispatchEvent(new CustomEvent("partner", { detail: { kind, change } })); draw(); };
const does = {
  start: () => tell("training", ({ partner }) => { partner.training = new Date().toISOString(); }),
  finish: () => tell("finished", ({ partner }) => { partner.training = null; partner.workouts.push(new Date().toISOString()); }),
  cheer: () => tell("cheer"),
  join: () => tell("joined", (data) => { delete data.invited; const { partner } = sample(); data.partner = { ...partner, since: new Date().toISOString(), workouts: partner.workouts.slice(-1) }; }),
  reset: () => { store.replaceAll(sample()); tell("reset"); },
};
function draw() {
  const { partner, invited } = store.data;
  const buttons = partner ? [partner.training ? ["finish", "Mia ist fertig"] : ["start", "Mia trainiert"], ["cheer", "Mia feuert dich an"]] : invited ? [["join", "Mia nimmt an"]] : [];
  bar.innerHTML = `<b>Entwurf</b>${[...buttons, ["reset", "Neu"]].map(([key, name]) => `<button data-does="${key}">${name}</button>`).join("")}`;
}
bar.addEventListener("click", (e) => does[e.target.dataset?.does]?.());
addEventListener("invited", draw);
addEventListener("hashchange", () => setTimeout(draw));
// Erst wenn die App geladen hat, steht fest, ob es eine Partnerin gibt.
draw(); import("./js/app.js").then(draw);

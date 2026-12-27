// Speichert alles als ein JSON-Dokument im Browser dieses Geräts. Kein Server beteiligt.
import { emptyData, normalize } from "./model.js";

// Der Name stammt aus der ersten Version. Nicht ändern, sonst fehlen die gespeicherten Trainings.
// Die Probeversion bekommt einen eigenen Bereich, jeden Tag einen neuen, damit die Beispieltrainings immer bis heute reichen.
const KEY = document.documentElement.dataset.demo === undefined ? "eisen-data" : `duo-probe-${new Date().toLocaleDateString("sv-SE")}`;
const DEMO = KEY !== "eisen-data";
let timer = null, onError = () => {};

export let data = emptyData();
export let persistent = true;

export function load(errorHandler) {
  onError = errorHandler;
  let raw = null;
  // Die Probeversion räumt ihre früheren Tage weg. Sie teilt sich den Speicherplatz mit der echten App, fasst deren Daten aber nie an.
  if (DEMO) try { for (const k of Object.keys(localStorage)) if (k.startsWith("duo-probe-") && k !== KEY) localStorage.removeItem(k); } catch { /* gesperrt */ }
  try { raw = localStorage.getItem(KEY); } catch { persistent = false; }
  if (!raw) return false;
  try { data = normalize(JSON.parse(raw)); return true; }
  catch {
    // Unlesbare Daten nie überschreiben, sondern beiseitelegen.
    try { localStorage.setItem(`${KEY}-defekt-${Date.now()}`, raw); } catch { /* voll */ }
    onError("Your saved data could not be read. A copy was kept.");
    return false;
  }
}

export function flush() {
  clearTimeout(timer); timer = null;
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { persistent = false; onError("Saving failed. Please save a backup."); }
}

/** Für Tippen in Feldern: bündelt schnelle Änderungen. */
export function saveSoon() { clearTimeout(timer); timer = setTimeout(flush, 250); }

export function replaceAll(next) { data = next; flush(); }

addEventListener("pagehide", () => timer && flush());
document.addEventListener("visibilitychange", () => document.hidden && timer && flush());

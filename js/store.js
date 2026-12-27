// Speichert alles als ein JSON-Dokument im Browser dieses Geräts. Kein Server beteiligt.
import { emptyData, normalize } from "./model.js";

// Der Name stammt aus der ersten Version. Nicht ändern, sonst fehlen die gespeicherten Trainings.
// Die Vorschau bekommt einen eigenen Bereich.
const KEY = document.documentElement.dataset.demo === undefined ? "eisen-data" : "duo-vorschau";
let timer = null, onError = () => {};

export let data = emptyData();
export let persistent = true;

export function load(errorHandler) {
  onError = errorHandler;
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch { persistent = false; }
  if (!raw) return false;
  try { data = normalize(JSON.parse(raw)); return true; }
  catch {
    // Unlesbare Daten nie überschreiben, sondern beiseitelegen.
    try { localStorage.setItem(`${KEY}-defekt-${Date.now()}`, raw); } catch { /* voll */ }
    onError("Gespeicherte Daten waren nicht lesbar. Eine Kopie wurde aufgehoben.");
    return false;
  }
}

export function flush() {
  clearTimeout(timer); timer = null;
  try { localStorage.setItem(KEY, JSON.stringify(data)); }
  catch { persistent = false; onError("Speichern nicht möglich. Bitte ein Backup sichern."); }
}

/** Für Tippen in Feldern: bündelt schnelle Änderungen. */
export function saveSoon() { clearTimeout(timer); timer = setTimeout(flush, 250); }

export function replaceAll(next) { data = next; flush(); }

addEventListener("pagehide", () => timer && flush());
document.addEventListener("visibilitychange", () => document.hidden && timer && flush());

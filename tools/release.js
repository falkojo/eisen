// Schreibt Dateiliste und Prüfsumme in den Service Worker, damit Handys jede Änderung bemerken.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
const root = new URL("../app/", import.meta.url);

export function stamped() {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => `${f.parentPath ?? f.path}/${f.name}`.replace(/\/+/g, "/").split("/app/").pop())
    .filter((f) => ![".nojekyll", "sw.js"].includes(f)).sort();
  const hash = createHash("sha256");
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  return readFileSync(new URL("sw.js", root), "utf8")
    .replace(/const VERSION = .*;/, `const VERSION = "${hash.digest("hex").slice(0, 12)}";`)
    .replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(["./", "demo/", ...files])};`);
}

/** Die Probeversion unter /demo/: dieselbe App mit Beispieltrainings und eigenem Speicher, ohne Installation. Der Service Worker gilt für beide. */
export function demoPage() {
  return readFileSync(new URL("index.html", root), "utf8")
    .replace('<html lang="en">', '<html lang="en" data-demo>')
    .replace("<title>Duo</title>", `<title>Duo Demo</title>
<meta name="robots" content="noindex">
<meta property="og:title" content="Duo Demo">
<meta property="og:description" content="Workout log for the gym, filled with sample workouts">
<meta property="og:image" content="https://falkojo.github.io/eisen/icons/plate-512.png">`)
    .replace('app-title" content="Duo"', 'app-title" content="Duo Demo"')
    .replace(/<link rel="manifest".*>\n/, "")
    .replace(/(href|src)="(icons|style|js)/g, '$1="../$2');
}
if (process.argv[1]?.endsWith("release.js")) {
  mkdirSync(new URL("demo/", root), { recursive: true });
  writeFileSync(new URL("demo/index.html", root), demoPage());
  writeFileSync(new URL("sw.js", root), stamped()); // zuletzt, die Prüfsumme umfasst auch die Demo
}

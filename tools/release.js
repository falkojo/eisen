// Schreibt Dateiliste und Prüfsumme in den Service Worker, damit Handys jede Änderung bemerken.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const root = new URL("../app/", import.meta.url);

export function stamped() {
  const files = readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())
    .map((f) => `${f.parentPath ?? f.path}/${f.name}`.replace(/\/+/g, "/").split("/app/").pop())
    .filter((f) => ![".nojekyll", "sw.js", "fonts/LICENSE.txt"].includes(f)).sort();
  const hash = createHash("sha256");
  for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
  return readFileSync(new URL("sw.js", root), "utf8")
    .replace(/const VERSION = .*;/, `const VERSION = "${hash.digest("hex").slice(0, 12)}";`)
    .replace(/const FILES = .*;/, `const FILES = ${JSON.stringify(["./", ...files])};`);
}
if (process.argv[1]?.endsWith("release.js")) writeFileSync(new URL("sw.js", root), stamped());

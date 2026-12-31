// Baut den Entwurf "zu zweit" als eigene Seite: node tools/draft.js <Zielordner>. Die App und die Probeversion bleiben unberührt.
import { cpSync, readFileSync, writeFileSync } from "node:fs";
const out = process.argv[2], root = new URL("../", import.meta.url);
if (!out) throw new Error("Zielordner fehlt");
for (const part of ["js", "icons", "style.css"]) cpSync(new URL(`app/${part}`, root), `${out}/${part}`, { recursive: true });
cpSync(new URL("draft/draft.js", root), `${out}/draft.js`);
writeFileSync(`${out}/index.html`, readFileSync(new URL("app/index.html", root), "utf8")
  .replace('<html lang="en">', '<html lang="en" data-demo>')
  .replace("<title>Duo</title>", `<title>Duo zu zweit, Entwurf</title>\n<meta name="claude:search" content="Clickable draft of the Duo gym tracker for two people: a shared double flame in both colours, a shared weekly streak and cheering. An invented partner can be made to train with the buttons at the top. Dark, minimalist phone app with sample data.">`)
  .replace(/<link rel="manifest".*>\n/, "")
  .replace("</head>", `<style>
:root { --safe-t: calc(env(safe-area-inset-top, 0px) + 46px) !important } [data-demo] .brand h1::after { content: none !important }
#draft { position: fixed; inset: 0 0 auto; z-index: 15; height: var(--safe-t); padding: calc(var(--safe-t) - 46px) 12px 0; display: flex; align-items: center; gap: 6px; background: #1b2029; font-size: 13px; color: var(--soft) }
@media (max-width: 370px) { #draft b { display: none } }
#draft b { margin-right: auto; font-weight: 600 } #draft button { min-height: 34px; padding: 0 10px; border-radius: 10px; background: #2d3440; color: var(--ink); font-weight: 600; white-space: nowrap }
</style>
</head>`)
  .replace('<div id="status"></div>', '<div id="status"></div>\n<div id="draft"></div>')
  .replace('<script type="module" src="js/app.js">', '<script type="module" src="draft.js"></script>\n<script type="module" src="js/app.js">'));

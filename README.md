# Duo

Trainingstagebuch als Web-App fürs iPhone. Reines HTML, CSS und JavaScript ohne Abhängigkeiten, ohne Server und ohne Konto. Alle Daten liegen im Browser des jeweiligen Handys.

- `app/` ist die komplette App. Dieser Ordner wird so, wie er ist, auf einen beliebigen Webspace mit HTTPS gelegt.
- `npm test` prüft Berechnungen und Daten, `npm start` öffnet die App unter http://localhost:8080.
- Nach jeder Änderung in `app/` einmal `npm run release` ausführen, sonst bekommen Handys die neue Version nicht.
- `app/demo/` ist die Probeversion mit Beispieltrainings zum Zeigen. `npm run release` erzeugt sie aus `app/index.html`. Sie hat einen eigenen Speicher und beginnt jeden Tag neu.
- Der Speicherschlüssel `eisen-data` und die Adresse `/eisen/` stammen vom alten Namen. Nicht umbenennen, sonst fehlen gespeicherte Trainings.

## Veröffentlichen

GitHub Pages liefert den Zweig `gh-pages` aus, der nur den Inhalt von `app/` enthält. Nach einem Commit auf `main`:

    git subtree push --prefix app origin gh-pages

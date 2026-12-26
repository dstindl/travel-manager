# Asien-Auszeit 2027

Reiseplanungs-App (PWA). Live: https://dstindl.github.io/travel-manager/

## Versionen

**Vollversionen** (0.81, 0.82, …) sind feste, geprüfte Stände und dienen als dauerhaftes Backup:
- als eigene Datei in `releases/` (z. B. `releases/Asien-Auszeit-v0_81.html`) – wird nie gelöscht oder überschrieben,
- optional zusätzlich als Git-Tag/GitHub-Release (`v0.81`, …), angelegt auf github.com unter Releases → „Draft a new release“.

Eine Vollversion lässt sich jederzeit wiederherstellen: Datei aus `releases/` öffnen oder als `index.html` einsetzen. Ab 0.95 liegt zusätzlich ein ZIP mit allen Begleitdateien dabei (Bibliotheken, Service Worker, Symbole, Dienste); entpackt läuft es auf jedem Webserver.

**Arbeitsversionen** (z. B. 0.95_01, 0.95_02, …) bauen auf der letzten Vollversion auf und werden laufend gepusht. Im Hauptordner liegt nur die jeweils aktuelle Kopie (derzeit `Asien-Auszeit-v0_95_XX.html`).

| Vollversion | Datum | Datei | Tag |
|---|---|---|---|
| 0.81 | 26.11.2026 | releases/Asien-Auszeit-v0_81.html | Commit d372a3a |
| 0.90 | 26.11.2026 | releases/Asien-Auszeit-v0_90.html | Commit e26ce6b · Neuaufbau: neue Oberfläche, gleicher Datenbestand |
| 0.91 | 26.11.2026 | releases/Asien-Auszeit-v0_91.html | Commit 9405024 · Verbindungen mit echten Angeboten, Unterkunft/Ausflüge finden (KI), Einreise-Karten, Erinnerungen, Kalender, verschlüsselter Abgleich, Reisehinweise, Wetter, Fahrzeiten, Sicherheitslage, Google-Maps-Import, Testmodus |
| 0.92 | 29.11.2026 | releases/Asien-Auszeit-v0_92.html | Commit 7a0698e · Reise-Film (Globus/3D-Karten, Nur 3D mit Länder-Banner, 3D-Fahrzeuge, echte Strecken, Musik inkl. eigener Titel, Texte, Vorlagen), Fotos/Videos teilen und zuordnen, Kostenanalyse und Geld neu, Suchen mit echten Preisen (Preis-Dienst), Verbindungen über alle Verkehrsmittel, Route umsortieren |
| 0.93 | 07.12.2026 | releases/Asien-Auszeit-v0_93.html | Commit da70e35 · Reise-Film (neue 3D-Modelle, Ausflüge als Fahrt, Vorlagen, echte Straßenverläufe, Anreise/Rückreise als 3D-Flug), Fotos und schnellerer Start, Route in Blöcken mit Status-Etiketten, eigene Seiten für Etappe/Transfer/Unterkunft, Geld und Prognose nach Methode, Ausflugspreise, einheitliche Pop-up-Ebenen, Karte mit einheitlichen Markierungen, Schriftsystem und Kontrast |
| 0.95 | 26.12.2026 | releases/Asien-Auszeit-v0_95.html und .zip | Commit af79098 · Route mit Reiseband, Status-Ring und Halten, Karte mit Verlauf Tag für Tag, Relief und Offline-Karten, Heute und To-dos, Claude als Chat mit Suche, zentrales Menü, Übersetzen und Zeigen, Restaurants, Prognose mit Rechenweg, Medien und Dokumentencenter, mehrere Projekte, App-Sperre, Einladen und Abgleich, Einrichtungsassistent |

## Aufbau der App (ab 0.90)

- `index.html` ist die App (installierbar, offline nutzbar). Sie besteht aus einem **Kern** (Datenmodell und Logik, übernommen aus 0.81 – gleiche Reisedaten) und der **neuen Oberfläche** (Übersicht, Route, KI, Orte, Geld).
- Updates: `version.json` nennt die aktuelle Version. Die App prüft beim Start und beim Zurückwechseln, lädt sich selbst neu und zeigt danach „Neu in Version …“.
- `service-worker.js`: Netz zuerst, offline aus dem Speicher; nimmt geteilte Dateien und Texte entgegen (Teilen-Ziel aus `manifest.json`).
- Vor der ersten Änderung eines Tages legt die App eine **Tagessicherung** an (Einstellungen → Daten).
- `alt/` enthält die vorherige App 0.81 (gleiche Daten) für Funktionen, die noch nicht übernommen sind; erreichbar unter Einstellungen → „Vorherige App 0.81“.
- `v2/` leitet auf die App um (früherer Prototyp-Link).

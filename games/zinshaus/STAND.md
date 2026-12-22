# Stand beim Unterbrechen

Gestoppt auf Wunsch mitten im Parallelbau. Aufbau und Schnittstellen: `ARCHITEKTUR.md`.
Spielen: `dist/zinshaus.html` im Browser öffnen. Weiterbauen: `npm install`, `npm run dev`, `npm run build`.

## Geprüft beim Speichern

- Alle Quelldateien sind syntaktisch gültig, `npm run build` erzeugt eine Datei mit 2,4 MB.
- Der Build startet per `file://`: Hauptmenü über der 3D-Stadt, neues Spiel, sechs Monate vorgespult, keine Fehler in der Konsole.
- Simulation: 480 Monate ohne Spielereingriff laufen durch.
- Bildrate auf echter Grafikkarte: **nicht gemessen** (nur Software-Rendering). In Qualität „niedrig“ rund 1,04 Mio. Dreiecke, 83 Zeichenaufrufe; das ist mehr als die geplanten 300.000 bis 500.000.

## Fertig gemeldet (von den Bearbeitern selbst getestet)

- Objektfenster und zehn Listenfenster, HUD und Menüs
- Verhandlung, Finanzierung, Auktion, Sanierung, Neubau, Verkauf, Kredit
- Ereigniskarten, Bewerber, Jahresbericht, Einstieg, Tipps, Porträts, Illustrationen

## Abgebrochen, Code vorhanden, kein Abschlussbericht

| Teil | Dateien | Was fehlt |
|---|---|---|
| Gebäude | `src/world/buildings.js`, `architecture/` | Endkontrolle aller Stile und Zustände, Dreiecke in „niedrig“ senken |
| Umgebung | `src/world/surroundings.js`, `environment/` | Endkontrolle, vor allem Stadtprojekte, Winter, Nacht |
| Licht, Kamera, Verkehr | `world.js`, `sky.js`, `camera.js`, `markers.js`, `post.js`, `life.js` | Endkontrolle, automatische Qualitätsstufe auf echter Hardware |
| Spielkern, Balancing | `src/sim/`, `tests/bots.mjs` | `tests/sim.test.js` und `tests/BALANCING.md` fehlen; ob die Zielzeiten erreicht werden, ist offen |
| Ton | `src/audio.js` | Endkontrolle, Lautstärken, `setMood` einbinden |

Zielzeiten Balancing (normal, Erbschaft): Stufe 2 nach 6–18 Monaten, Stufe 3 in 3–5 Jahren, Stufe 4 in 6–10, Stufe 5 in 10–15, Stufe 6 in 15–22, Stufe 7 in 20–32. Keine Strategie mehr als 1,7-mal so gut wie die nächste. Zocker gehen in rund einem Drittel der Läufe pleite.

## Bekannte offene Punkte

1. `format.js`: geschütztes Leerzeichen nach € und vor %, vor Mio./Tsd. Beträge brechen sonst am Zeilenende um.
2. `tenants.js`: Vornamen und Berufe passen im Geschlecht nicht zusammen („Helmut Kern, Apothekerin“).
3. `base.css`: `.scene-wrap` braucht `grid-template-rows: minmax(0, 1fr)`, sonst laufen hohe Dialoge bei 1100x680 unten hinaus.
4. Meldungen (Toasts) verdecken bei offenen Dialogen und bei schmalen Fenstern Knöpfe.
5. `app.audio.setMood(...)` bei Marktphase, Spielstart und Menü aufrufen; `play()` gegen Ausnahmen absichern (`play('win')` warf einmal einen InvalidStateError).
6. Doppelte Formeln in der Oberfläche durch Exporte aus dem Kern ersetzen: Vermietungsprognose (`panels-kit.js`), Verkaufschance (`offerChance` in der Verkaufsszene), Anfragegebühr und Wartezeit.
7. Verdacht auf Ungleichgewicht: „Mängel beheben“ hob den Wert eines Zinshauses um € 250.000 bei € 22.000 Kosten (Mangel im Test künstlich gesetzt).
8. `lineChart`: unterste Achsenzahl wird von der Kurve durchgestrichen, Achsentext auf 13 px.
9. Einstieg erscheint auch beim Laden eines unberührten Spielstands im Monat 0.
10. Tasten A und S in `panels-business.js` fest auf R und L setzen (das HUD weicht schon aus).

## Nächste Schritte

1. Die fünf abgebrochenen Teile abschließen, dann die Liste oben abarbeiten.
2. Einmal komplett im Browser durchspielen: Kauf, Sanierung, Mieter, Auktion, Neubau, Konkurs, Sieg.
3. Unabhängige Prüfrunde: Fehler, Balancing, Optik, Spielspaß.
4. Als privates Artifact veröffentlichen.

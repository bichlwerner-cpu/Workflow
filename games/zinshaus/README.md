# Zinshaus

Immobilien-Tycoon in einer 3D-Stadt, für den PC. Du beginnst mit einer Erbschaft in der fiktiven österreichischen Stadt Marienbruck, kaufst, verhandelst, sanierst, vermietest, baust und trittst gegen drei Konkurrenten an.

Das ganze Spiel ist eine einzige Datei: `dist/zinshaus.html` im Browser öffnen. Es braucht weder Server noch Internet.

## Bedienung

- **Stadt:** ziehen, drehen und zoomen mit der Maus, ein Klick auf ein Haus öffnet sein Fenster.
- **Vollbild:** Knopf oben rechts oder Taste F. In kleinen Fenstern wechselt das Spiel beim Start selbst ins Vollbild, wenn der Browser es erlaubt.
- **Speichern:** automatisch alle drei Monate, beim Verlassen und bevor es eng wird, dazu drei Plätze im Menü. Läuft ein Browser ohne Speicher, lässt sich der Stand als Text sichern.

## Weiterbauen

```bash
npm install
```

```bash
npm run dev
```

```bash
npm test
```

```bash
npm run build
```

`npm run build` schreibt `dist/zinshaus.html` neu. Mit `?world=flat` startet statt der 3D-Stadt eine flache Karte, mit `?quality=low`, `medium` oder `high` eine feste Qualitätsstufe.

Aufbau und Schnittstellen stehen in `ARCHITEKTUR.md`, Zielwerte und gemessene Spielverläufe in `tests/BALANCING.md`. `node tests/bots.mjs --seeds 24` lässt acht Spielweisen je 24 Partien durchspielen.

## Bekannte Grenzen

- Die Bildrate ist nur mit Software-Darstellung geprüft, nicht auf einer echten Grafikkarte. Die Qualitätsstufe regelt sich selbst und lässt sich in den Einstellungen festlegen.
- Unter etwa 420 × 380 Pixeln ist das Spiel nicht bedienbar und sagt das auch.
- Steuern, Mietrecht und Kredite sind an Österreich angelehnt, aber stark vereinfacht. Das ist keine Beratung.

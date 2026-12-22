# Zinshaus – Aufbau

Immobilien-Tycoon für den PC. Eine HTML-Datei, kein Server, kein Internet nötig.
Spielstadt: **Marienbruck** (fiktiv). Sprache: Deutsch mit österreichischen Begriffen (Jänner, Stiegenhaus, Vadium, Zinshaus).
Code: englische Bezeichner, deutsche Kommentare und Texte.

```
src/sim/     Spielkern. Reines JavaScript, kein DOM, deterministisch (Zufall steckt in state.rng). Einstieg: game.js (newGame, advanceMonth, act, sel)
src/world/   3D-Stadt (Three.js). Liest den Stadtplan und sel.worldView(state). Kennt keine Wirtschaft
src/ui/      Oberfläche (DOM). Ändert den Spielstand nur über app.act(name, params), liest über app.sel
src/audio.js Klang, vollständig mit WebAudio erzeugt
styles/      base.css = Gestaltungssystem „Emailschild“, dazu hud/panels/scenes
tests/       node --test (Kern, Balancing-Bots) und Browsertests
```

## Welt-Schnittstelle (`src/world/world.js`, Klasse `World`)

`flatmap.js` erfüllt dieselbe Schnittstelle in 2D (Ersatz ohne WebGL, `?world=flat`).

| Methode | Zweck |
|---|---|
| `new World(canvas, plan, { quality })`, `await build(step)` | Aufbau; `step(text, 0..1)` meldet Fortschritt |
| `sync(views, full)` | Zustand je Haus (`sel.worldView`), nur Unterschiede werden neu gebaut |
| `setProjects(list)` | Stadtprojekte (`sel.projects`) |
| `setOverlay(null \| { key, values: {id: 0..1\|null} })` | Karten-Ebene einfärben |
| `select(id\|null)`, `focus(id)`, `focusDistrict(key)` | Auswahl und Kamerafahrt |
| `pick(clientX, clientY)`, `screenPosition(id)` | Treffer bzw. Bildschirmposition |
| `on('hover'\|'select', fn)` | Maus auf Haus bzw. Klick (id oder null) |
| `setMode('menu'\|'play')` | Menü: langsame Kamerafahrt; Spiel: freie Kamera |
| `setTime({ month, running })`, `setDaytime('auto'\|'day'\|'evening'\|'night')`, `setQuality('auto'\|'low'\|'medium'\|'high')` | Umgebung |
| `burst(id, 'buy'\|'sell'\|'done'\|'level')` | kurzer Effekt am Haus |
| `update(dt)`, `resize()`, `stats()` | Schleife; `stats()` → `{ fps, calls, triangles }` |

### Module der Welt

Jedes Modul bekommt `ctx = { scene, plan, env, quality, renderer, camera }` und liefert ein Objekt mit `group` (THREE.Group, noch nicht in der Szene), `update(dt)` und `setQuality(q)`.

- `buildings.js` → `createBuildings(ctx)`: zusätzlich `sync(views, full)`, `setOverlay(o)`, `highlight(hoverId, selectedId)`, `pick(raycaster) → id|null`, `top(id) → THREE.Vector3` (Dachmitte)
- `surroundings.js` → `createSurroundings(ctx)`: Gelände, Straßen, Fluss, Brücken, Parks, Wahrzeichen, Umland; zusätzlich `setProjects(list)`
- `life.js` → `createLife(ctx)`: Verkehr, Straßenbahn, Schiffe, Menschen, Vögel, Rauch
- `sky.js`, `camera.js`, `markers.js`, `post.js`, `world.js`: Licht, Wetter, Kamera, Schilder über Häusern, Bildnachbearbeitung, Zusammenbau

Gemeinsames Licht, Schnee und Jahreszeit kommen aus `env.js`. 1 Einheit = 1 Meter, x Ost, z Süd, y oben. Hausgrundrisse sind Vierecke `corners = [NW, NO, SO, SW]`, `frontEdges` nennt Straßenseiten (0 Nord, 1 Ost, 2 Süd, 3 West).

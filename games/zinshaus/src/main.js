/** Start: Schriften, Stadt, Oberfläche, Hauptschleife. */
import { plan } from './sim/game.js';
import { app, mountPanels, mountTips } from './ui/app.js';
import { h } from './ui/dom.js';
import { mountHud } from './ui/hud.js';
import { mountFullscreen } from './ui/fullscreen.js';
import { registerMenus } from './ui/menus.js';
import { registerPropertyViews } from './ui/panels-property.js';
import { registerBusinessPanels } from './ui/panels-business.js';
import { registerDealScenes } from './ui/scenes-deals.js';
import { registerStoryScenes } from './ui/scenes-story.js';
import { createAudio } from './audio.js';
import { FlatMap } from './world/flatmap.js';

const params = new URLSearchParams(location.search);
const step = async (text, share) => { document.getElementById('boot-step').textContent = text; document.getElementById('boot-fill').style.width = `${share * 100}%`; await new Promise((r) => setTimeout(r, 16)); };

async function createWorld(canvas) {
  if (params.get('world') === 'flat') return new FlatMap(canvas, plan);
  try {
    const { World } = await import('./world/world.js');
    const world = new World(canvas, plan, { quality: params.get('quality') ?? app.settings.quality });
    await world.build(step);
    return world;
  } catch (e) {
    console.error('3D-Stadt nicht verfügbar, zeige Karte', e);
    const fresh = canvas.cloneNode(); canvas.replaceWith(fresh);
    app.flat = true;
    return new FlatMap(fresh, plan);
  }
}

async function boot() {
  await step('Stadtplan wird gezeichnet …', 0.08);
  const ui = document.getElementById('ui');
  app.world = await createWorld(document.getElementById('city'));
  await step('Schilder werden montiert …', 0.95);
  try { app.audio = createAudio(app.settings); } catch (e) { console.error('Ton nicht verfügbar', e); }
  ui.append(h('div', { id: 'toasts', 'aria-live': 'polite' }));
  registerMenus(app); registerPropertyViews(app); registerBusinessPanels(app); registerDealScenes(app); registerStoryScenes(app);
  mountPanels(); mountHud(app); mountTips(); mountFullscreen(app);
  app.world.on('select', (id) => { if (app.mode === 'play' && !app.sceneStack.length) app.select(id); });
  app.on('settings', (key) => { if (key === 'quality') app.world.setQuality(app.settings.quality); if (key === 'daytime') app.world.setDaytime(app.settings.daytime); });
  app.world.setDaytime(app.settings.daytime);
  // Eingebettet bekommt die Seite ihre Größe manchmal erst nach dem Laden; angepasst wird im nächsten Bild, damit nichts flackert
  let resized = false; new ResizeObserver(() => { resized = true; }).observe(document.getElementById('city')); addEventListener('resize', () => { resized = true; });
  // Beim Verlassen speichern. Mobile Browser und geschlossene Tabs melden sich nur über pagehide oder visibilitychange, oft über mehrere zugleich: Gespeichert wird je Abschied einmal.
  let savedAt = null;
  const farewell = () => {
    if (app.mode !== 'play' || !app.settings.autosave || !app.state) return;
    const mark = `${app.state.month}|${app.state.serial}|${app.state.player.cash}`, now = Date.now();
    if (savedAt?.state === app.state && savedAt.mark === mark && now - savedAt.now < 1000) return;
    savedAt = { state: app.state, mark, now }; app.save('auto');
  };
  addEventListener('beforeunload', farewell); addEventListener('pagehide', farewell);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') farewell(); });
  // Musik folgt der Konjunktur, Stadtgeräusche folgen Tageszeit und Schnee
  const setMood = () => { const phase = app.state?.market.phase; app.audio.setMood?.(app.mode === 'menu' ? 'menu' : { boom: 'boom', crisis: 'crisis' }[phase] ?? 'calm'); };
  for (const type of ['game', 'month', 'menu']) app.on(type, () => { if (!app.sceneStack.some((x) => x.name === 'auction')) setMood(); });
  setInterval(() => { const env = app.world.env; if (env) app.audio.setAmbience?.({ night: env.night ?? 0, snow: env.snow ?? 0 }); }, 2000);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    try { if (resized) { resized = false; app.world.resize(); } app.tick(dt); app.world.setTime({ month: (app.state?.month ?? 4) + app.progress, running: app.speed > 0 }); app.world.update(dt); } catch (e) { if (!frame.failed) { frame.failed = true; console.error('Fehler in der Hauptschleife', e); } }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  app.world.setMode('menu'); app.emit('menu');
  keepAcrossVersions();
  document.getElementById('boot').classList.add('done');
  setTimeout(() => document.getElementById('boot')?.remove(), 700);
}
/** Erscheint eine neue Version, während das Spiel offen ist, geht die laufende Partie danach weiter. */
function keepAcrossVersions() {
  const hot = globalThis.claude?.hot; if (!hot) return;
  const resume = (data) => { if (data?.save) app.importSave(JSON.stringify(data.save)); };
  try { hot.snapshot?.(() => (app.state && app.mode === 'play' ? { save: JSON.parse(app.exportSave()) } : {})); hot.ready ? hot.ready(resume) : resume(hot.data); } catch (e) { console.warn('Partie wird nicht über Versionen hinweg gemerkt', e); }
}
globalThis.zinshaus = app;
boot().catch((e) => { console.error(e); document.getElementById('boot-step').textContent = `Start fehlgeschlagen: ${e.message}`; });

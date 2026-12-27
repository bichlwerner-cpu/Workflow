/**
 * Steuerung zwischen Spielkern, Stadt und Oberfläche. Es gibt genau ein `app`.
 *
 * Ereignisse (app.on): 'game' (Spiel gestartet/geladen), 'change' (nach jeder Aktion), 'month' (report), 'select' (id|null),
 *   'speed', 'panel' ({ name, params }|null), 'overlay' (key|null), 'settings', 'menu'
 */
import { newGame, advanceMonth, act, sel, serialize, deserialize } from '../sim/game.js';
import { h, clear, icon } from './dom.js';
import { button, iconButton } from './components.js';
import { dateLabel, eurShort } from '../sim/format.js';

const SPEEDS = [0, 1 / 9, 1 / 4.5, 1 / 1.8]; // Monate pro Sekunde
const SAVE_PREFIX = 'zinshaus.save.', SETTINGS_KEY = 'zinshaus.settings';
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del(k) { try { localStorage.removeItem(k); } catch { /* egal */ } } };

const listeners = {}, panels = {}, scenes = {};
/** Panel links: { title, icon, key, order, render(body, app, params) → cleanup? } */
export const registerPanel = (name, def) => { panels[name] = def; };
/** Szene (Dialog): { width?, dismissable?: true, render(root, app, params, close) → cleanup? } root ist die .scene-Platte. */
export const registerScene = (name, def) => { scenes[name] = def; };
/** Objektfenster rechts: render(body, header, app, property) */
let inspector = null;
export const registerInspector = (fn) => { inspector = fn; };

export const app = {
  state: null, world: null, audio: { play() {}, setMusic() {}, setVolume() {}, setMood() {} },
  speed: 0, progress: 0, selected: null, panel: null, overlay: null, mode: 'menu', lastSpeed: 1,
  settings: { quality: 'auto', music: 0.5, sound: 0.7, daytime: 'auto', autosave: true, pauseOnEvent: true, pauseOnNews: true, tutorial: true, ...safeParse(store.get(SETTINGS_KEY)) },
  panels, scenes, sel,

  on(type, fn) { (listeners[type] ??= new Set()).add(fn); return () => listeners[type].delete(fn); },
  emit(type, data) { for (const fn of listeners[type] ?? []) { try { fn(data); } catch (e) { console.error(`Fehler in ${type}`, e); } } },

  // ── Spielstand ──
  start(options) { app.isNew = true; app.attach(newGame(options)); app.isNew = false; if (app.settings.autosave) app.save('auto'); },
  attach(state) {
    app.state = state; app.mode = 'play'; app.progress = 0; app.selected = null; app.panel = null; app.overlay = null; app.speed = 0;
    app.closeAllScenes(); app.syncWorld(true); app.world?.setMode('play');
    app.emit('game', state); app.emit('change'); app.emit('speed'); app.emit('select', null); app.emit('panel', null);
  },
  toMenu() { if (app.state && app.settings.autosave) app.save('auto'); app.setSpeed(0); app.closeAllScenes(); app.mode = 'menu'; app.closePanel(); app.select(null); app.world?.setMode('menu'); app.emit('menu'); },
  save(slot = 'auto') {
    if (!app.state) return false;
    const s = app.state, meta = { slot, company: s.player.companyName, date: dateLabel(s.month), worth: eurShort(sel.netWorth(s)), level: s.player.level, scenario: s.scenario, at: Date.now() };
    return store.set(SAVE_PREFIX + slot, serialize(s)) && store.set(SAVE_PREFIX + slot + '.meta', JSON.stringify(meta));
  },
  load(slot) { const t = store.get(SAVE_PREFIX + slot); if (!t) return { ok: false, error: 'Hier ist kein Spielstand.' }; return app.importSave(t); },
  importSave(text) { try { app.attach(deserialize(text)); return { ok: true }; } catch (e) { return { ok: false, error: e.message || 'Der Spielstand ist beschädigt.' }; } },
  exportSave: () => serialize(app.state),
  deleteSave(slot) { store.del(SAVE_PREFIX + slot); store.del(SAVE_PREFIX + slot + '.meta'); },
  saves: () => ['auto', '1', '2', '3'].map((slot) => ({ slot, meta: safeParse(store.get(SAVE_PREFIX + slot + '.meta')) })).map((x) => ({ slot: x.slot, meta: x.meta && Object.keys(x.meta).length ? x.meta : null })),
  setSetting(key, value) { app.settings[key] = value; store.set(SETTINGS_KEY, JSON.stringify(app.settings)); app.emit('settings', key); },

  // ── Aktionen ──
  /** Führt eine Spielaktion aus, zeigt Fehler als Meldung, aktualisiert Stadt und Fenster. */
  act(name, params = {}, { silent = false, sound } = {}) {
    const r = act[name](app.state, params);
    if (!r.ok) { app.audio.play('error'); if (!silent) app.toast('bad', r.error); return r; }
    if (sound) app.audio.play(sound);
    if (!silent && r.text) app.toast('good', r.text, params.propertyId);
    app.syncWorld(); app.emit('change');
    return r;
  },
  syncWorld(full = false) { if (app.state && app.world) { app.world.sync(sel.worldView(app.state), full); app.world.setProjects(sel.projects(app.state)); if (app.overlay) app.world.setOverlay(sel.overlay(app.state, app.overlay)); } },

  // ── Zeit ──
  setSpeed(n) { if (n && (app.sceneStack.length || app.state?.over)) return; app.speed = n; if (n) app.lastSpeed = n; app.emit('speed'); },
  togglePause() { app.setSpeed(app.speed ? 0 : app.lastSpeed); },
  /** Von der Hauptschleife jeden Frame gerufen. */
  tick(dt) {
    if (app.mode !== 'play' || !app.speed || app.sceneStack.length) return;
    app.progress += Math.min(dt, 0.1) * SPEEDS[app.speed];
    if (app.progress >= 1) { app.progress = 0; app.nextMonth(); }
  },
  nextMonth() {
    const report = advanceMonth(app.state);
    app.syncWorld(); app.emit('month', report); app.emit('change');
    if (app.settings.autosave && report.month % 3 === 0) app.save('auto');
    return report;
  },

  // ── Auswahl, Fenster, Szenen ──
  select(id, { focus = false } = {}) { app.selected = id; app.world?.select(id); if (id && focus) app.world?.focus(id); if (id) app.audio.play('select'); app.emit('select', id); },
  setOverlay(key) { app.overlay = app.overlay === key ? null : key; app.world?.setOverlay(app.overlay && app.state ? sel.overlay(app.state, app.overlay) : null); app.emit('overlay', app.overlay); },
  openPanel(name, params = {}) { app.panel = { name, params }; app.audio.play('open'); app.emit('panel', app.panel); },
  togglePanel(name) { app.panel?.name === name ? app.closePanel() : app.openPanel(name); },
  closePanel() { app.panel = null; app.emit('panel', null); },

  sceneStack: [],
  /** Öffnet einen Dialog; hält die Zeit an. Gibt ein Promise auf das Ergebnis von close(result) zurück. */
  openScene(name, params = {}) {
    const def = scenes[name];
    if (!def) { console.error('Unbekannte Szene', name); return Promise.resolve(null); }
    return new Promise((resolve) => {
      const plate = h('section.scene.plate', { role: 'dialog', 'aria-modal': 'true', style: { '--scene-w': `${def.width ?? 720}px` } });
      const wrap = h('div.scene-wrap', { onpointerdown: (e) => { if (e.target === wrap && def.dismissable !== false) close(null); } }, plate);
      const entry = { name, wrap, def, resume: app.speed, cleanup: null, close: null };
      const close = (result = null) => {
        if (!app.sceneStack.includes(entry)) return;
        app.sceneStack.splice(app.sceneStack.indexOf(entry), 1);
        entry.cleanup?.(); wrap.remove();
        if (!app.sceneStack.length && entry.resume && app.mode === 'play') app.setSpeed(entry.resume);
        app.emit('change'); resolve(result);
      };
      entry.close = close;
      if (app.sceneStack.length) entry.resume = app.sceneStack[0].resume;
      app.speed = 0; app.emit('speed');
      app.sceneStack.push(entry); uiRoot().append(wrap);
      entry.cleanup = def.render(plate, app, params, close) ?? null;
      (plate.querySelector('[autofocus]') ?? plate.querySelector('button:not([aria-disabled=true])'))?.focus({ preventScroll: true });
    });
  },
  closeScene() { const top = app.sceneStack.at(-1); if (top && top.def.dismissable !== false) { top.close(null); return true; } return false; },
  closeAllScenes() { for (const x of [...app.sceneStack]) { x.resume = 0; x.close(null); } },
  confirm: (opts) => app.openScene('confirm', opts),

  toast(tone, text, propertyId = null) {
    const box = document.getElementById('toasts'); if (!box || !text) return;
    const el = h(`button.toast.${tone}`, { type: 'button', onclick: () => { el.remove(); if (propertyId) app.select(propertyId, { focus: true }); } }, icon(tone === 'good' ? 'check' : tone === 'bad' ? 'warn' : 'info'), h('span', text));
    box.append(el); while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => el.remove(), tone === 'bad' ? 9000 : 5500);
  },
};
function safeParse(t) { try { return JSON.parse(t) ?? {}; } catch { return {}; } }
export const uiRoot = () => document.getElementById('ui');

registerScene('confirm', { width: 480, render(root, _, { title, text, ok = 'Ja', cancel = 'Abbrechen', tone }, close) {
  root.append(h('header', h('h2', title)), h('p', text), h('footer', button(cancel, () => close(false), { kind: 'quiet' }), button(ok, () => close(true), { kind: tone })));
} });

/** Baut linke Fenster und das Objektfenster; wird einmal beim Start gerufen. */
export function mountPanels() {
  const ui = uiRoot();
  let left = null, right = null, leftClean = null;
  const renderLeft = (enter) => {
    const def = app.panel && panels[app.panel.name];
    const top = left?.querySelector('.body')?.scrollTop ?? 0, same = left?.dataset.name === app.panel?.name;
    leftClean?.(); leftClean = null;
    if (!def || app.mode !== 'play') { left?.remove(); left = null; return; }
    const body = h('div.body');
    const next = h(`aside.panel.left.plate${enter && !same ? '.enter-left' : ''}`, { 'aria-label': def.title }, h('header', h('h2', def.title), iconButton('close', 'Schließen', () => app.closePanel())), body);
    next.dataset.name = app.panel.name;
    leftClean = def.render(body, app, app.panel.params) ?? null;
    left ? left.replaceWith(next) : ui.append(next);
    left = next; if (same) body.scrollTop = top;
  };
  const renderRight = (enter) => {
    const p = app.state?.properties[app.selected], top = right?.querySelector('.body')?.scrollTop ?? 0, same = right?.dataset.id === app.selected;
    document.getElementById('game').classList.toggle('panel-open-right', !!p);
    if (!p || app.mode !== 'play') { right?.remove(); right = null; return; }
    const body = h('div.body'), header = h('header');
    const next = h(`aside.panel.right.plate${enter && !same ? '.enter-right' : ''}`, { 'aria-label': p.address }, header, body);
    next.dataset.id = app.selected;
    inspector?.(body, header, app, p);
    right ? right.replaceWith(next) : ui.append(next);
    right = next; if (same) body.scrollTop = top;
  };
  // Während ein Regler gezogen oder getippt wird, nicht neu zeichnen
  const busy = (el) => el && el.contains(document.activeElement) && /^(range|text|number|textarea)$/.test(document.activeElement.type ?? '');
  app.on('panel', () => renderLeft(true)); app.on('select', () => renderRight(true));
  app.on('change', () => { if (!busy(left)) renderLeft(false); if (!busy(right)) renderRight(false); });
  app.on('menu', () => { renderLeft(false); renderRight(false); });
}

/** Sprechblase für alle Elemente mit data-tip. */
export function mountTips() {
  const tip = h('div', { id: 'tip' }); uiRoot().append(tip);
  let current = null;
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest?.('[data-tip]'); if (el === current) return; current = el;
    if (!el?.dataset.tip) { tip.classList.remove('on'); return; }
    tip.textContent = el.dataset.tip; tip.classList.add('on');
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    tip.style.left = `${Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2))}px`;
    tip.style.top = `${r.bottom + t.height + 12 > innerHeight ? r.top - t.height - 8 : r.bottom + 8}px`;
  });
  document.addEventListener('pointerdown', () => { tip.classList.remove('on'); current = null; });
}
export { clear };

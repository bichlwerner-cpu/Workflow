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
/** So lange nimmt ein neuer Dialog weder Klick noch Taste an: Der zweite Klick eines Doppelklicks soll nichts kaufen. Ziffern brauchen länger, weil sie sonst das Tempo steuern. */
const LOCK = 400, LOCK_DIGITS = 800, LOCK_CHAIN = 900; // Klickketten von vorher: Wer ungeduldig weiterklickt, kommt danach wieder durch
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
  speed: 0, progress: 0, strained: false, selected: null, panel: null, overlay: null, mode: 'menu', lastSpeed: 1,
  settings: { quality: 'auto', music: 0.5, sound: 0.7, daytime: 'auto', autosave: true, pauseOnEvent: true, pauseOnNews: true, tutorial: true, ...safeParse(store.get(SETTINGS_KEY)) },
  panels, scenes, sel,

  on(type, fn) { (listeners[type] ??= new Set()).add(fn); return () => listeners[type].delete(fn); },
  emit(type, data) { for (const fn of listeners[type] ?? []) { try { fn(data); } catch (e) { console.error(`Fehler in ${type}`, e); } } },

  // ── Spielstand ──
  start(options) { app.isNew = true; app.attach(newGame(options)); app.isNew = false; if (app.settings.autosave) app.save('auto'); },
  attach(state) {
    app.state = state; app.mode = 'play'; app.progress = 0; app.selected = null; app.panel = null; app.overlay = null; app.speed = 0; app.strained = overdrawn(state);
    app.closeAllScenes(); app.syncWorld(true); app.world?.setMode('play', app.isNew ? sel.playerProperties(state)[0]?.id : undefined);
    app.emit('game', state); app.emit('change'); app.emit('speed'); app.emit('select', null); app.emit('panel', null);
  },
  toMenu() { if (app.state && app.settings.autosave) app.save('auto'); app.setSpeed(0); app.closeAllScenes(); app.mode = 'menu'; app.closePanel(); app.select(null); app.world?.setMode('menu'); app.emit('menu'); },
  /** Eine verlorene Partie überschreibt nie den letzten lebenden Stand. */
  save(slot = 'auto') {
    if (!app.state || (slot === 'auto' && app.state.over)) return false;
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
    const report = advanceMonth(app.state), before = app.strained; app.strained = overdrawn(app.state);
    app.syncWorld(); app.emit('month', report); app.emit('change');
    // Beim ersten Mal über dem Kontorahmen wird gespeichert, danach bleibt dieser Rettungsstand liegen, bis das Konto wieder im Rahmen ist. Ein Notverkauf allein genügt nicht
    if (app.settings.autosave && (app.strained ? !before : report.month % 3 === 0)) app.save('auto');
    return report;
  },

  // ── Auswahl, Fenster, Szenen ──
  select(id, { focus = false } = {}) { app.selected = id; app.world?.select(id); if (id && focus) app.world?.focus(id); if (id) app.audio.play('select'); app.emit('select', id); },
  setOverlay(key) { app.overlay = app.overlay === key ? null : key; app.world?.setOverlay(app.overlay && app.state ? sel.overlay(app.state, app.overlay) : null); app.emit('overlay', app.overlay); },
  // Im kleinen Rahmen ist nur für ein Fenster Platz: Das zuletzt geöffnete gewinnt (small.css blendet die Liste hinter dem Haus aus)
  openPanel(name, params = {}) { if (app.selected && innerWidth <= 1100) app.select(null); app.panel = { name, params }; app.audio.play('open'); app.emit('panel', app.panel); },
  togglePanel(name) { app.panel?.name === name && !(app.selected && innerWidth <= 1100) ? app.closePanel() : app.openPanel(name); },
  closePanel() { app.panel = null; app.emit('panel', null); },

  sceneStack: [],
  /** Öffnet einen Dialog; hält die Zeit an. Gibt ein Promise auf das Ergebnis von close(result) zurück. */
  openScene(name, params = {}) {
    const def = scenes[name];
    if (!def) { console.error('Unbekannte Szene', name); return Promise.resolve(null); }
    return new Promise((resolve) => {
      const plate = h('section.scene.plate', { role: 'dialog', 'aria-modal': 'true', style: { '--scene-w': `${def.width ?? 720}px` } });
      const wrap = h('div.scene-wrap', { onpointerdown: (e) => { if (e.target === wrap && def.dismissable !== false) close(null); } }, plate);
      const entry = { name, wrap, def, resume: app.speed, cleanup: null, close: null, shownAt: 0 };
      for (const type of ['pointerdown', 'mousedown', 'click']) wrap.addEventListener(type, (e) => { if (tooSoon(entry, e)) { e.preventDefault(); e.stopPropagation(); } }, true);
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
      // Was vorher gut ging, muss die neue Szene nicht verdecken. Fehler bleiben stehen
      document.querySelectorAll('#toasts > :not(.bad)').forEach((x) => x.remove());
      app.sceneStack.push(entry); uiRoot().append(wrap); app.shield(entry);
      entry.cleanup = def.render(plate, app, params, close) ?? null;
      (plate.querySelector('[autofocus]') ?? plate.querySelector('button:not([aria-disabled=true])'))?.focus({ preventScroll: true });
      placeToasts();
    });
  },
  /** Ab jetzt gilt der Dialog als neu: für Dialoge, die ihren Inhalt austauschen und deren neuer Knopf dort liegt, wo der alte war. */
  shield(entry = app.sceneStack.at(-1)) { if (!entry) return; entry.shownAt = performance.now(); requestAnimationFrame((now) => { entry.shownAt = Math.max(entry.shownAt, now); }); },
  closeScene() { const top = app.sceneStack.at(-1); if (top && top.def.dismissable !== false) { top.close(null); return true; } return false; },
  closeAllScenes() { for (const x of [...app.sceneStack]) { x.resume = 0; x.close(null); } },
  confirm: (opts) => app.openScene('confirm', opts),

  toast(tone, text, propertyId = null) {
    const box = document.getElementById('toasts'); if (!box || !text) return;
    const el = h(`button.toast.${tone}`, { type: 'button', onclick: () => { el.remove(); if (propertyId) app.select(propertyId, { focus: true }); } }, icon(tone === 'good' ? 'check' : tone === 'bad' ? 'warn' : 'info'), h('span', text));
    box.append(el); while (box.children.length > 4) box.firstChild.remove();
    placeToasts();
    setTimeout(() => el.remove(), tone === 'bad' ? 9000 : 5500);
  },
};
/** In einer Szene sucht sich die Meldung einen Platz, an dem sie weder Knopf noch Überschrift und möglichst wenig Text verdeckt. Am liebsten links oben. */
function placeToasts() {
  const box = document.getElementById('toasts'), wrap = app.sceneStack.at(-1)?.wrap, el = box?.lastElementChild; if (!wrap || !el) return;
  const w = box.offsetWidth, t = el.offsetHeight, gap = 14, seen = (q, weight) => [...wrap.querySelectorAll(q)].filter((x) => x.checkVisibility()).map((x) => [x.getBoundingClientRect(), weight]);
  const taken = [...seen('button, input, textarea, h2, .sign', 50), ...seen('h3, p, b, small, dt, dd, .meter, .icon', 1)];
  let best = null;
  for (const x of [gap, innerWidth - w - gap, (innerWidth - w) / 2]) for (let y = gap; y <= innerHeight - t - gap; y += 12) {
    const cost = taken.reduce((a, [r, weight]) => a + weight * Math.max(0, Math.min(r.right, x + w) - Math.max(r.left, x) + 4) * Math.max(0, Math.min(r.bottom, y + t) - Math.max(r.top, y) + 4), 0);
    if (!best || cost < best.cost) best = { cost, x, y };
  }
  if (best) { box.style.setProperty('--say-x', `${best.x}px`); box.style.setProperty('--say-y', `${best.y}px`); }
}
/** Gehört dieser Klick oder Tastendruck noch zu dem, was vor dem Öffnen war? Ein langsamer Doppelklick zählt ab seinem ersten Klick. */
let clickStart = 0, down = null;
function tooSoon(entry, e, wait = LOCK) { return e.timeStamp - entry.shownAt < wait || ((e.detail > 1 || (e.type === 'pointerdown' && down.again)) && clickStart < entry.shownAt && e.timeStamp - entry.shownAt < LOCK_CHAIN); }
// Der Zeigerdruck selbst zählt keine Klicks mit, also merken wir uns Ort und Zeit des letzten
document.addEventListener('pointerdown', (e) => { const again = !!down && e.timeStamp - down.at < 550 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 10; down = { x: e.clientX, y: e.clientY, at: e.timeStamp, again }; if (!again) clickStart = e.timeStamp; }, true);
addEventListener('keydown', (e) => {
  const top = app.sceneStack.at(-1), digit = /^[0-9]$/.test(e.key); if (!top || !(digit || e.key === 'Enter' || e.key === ' ')) return;
  const typing = /^(text|number|textarea)$/.test(document.activeElement?.type ?? '') && e.key !== 'Enter';
  if ((e.repeat && !typing) || tooSoon(top, e, digit && !typing ? LOCK_DIGITS : LOCK)) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);
/** Läuft eine Frist der Bank, oder liegt das Konto unter dem Rahmen? */
const overdrawn = (s) => s.player.missed > 0 || s.player.cash < -sel.overdraftLimit(s);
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
    const p = app.state?.properties[app.selected], top = right?.querySelector('.body')?.scrollTop ?? 0, same = right?.dataset.id === app.selected, kept = same && right.dataset.owner === p?.owner;
    document.getElementById('game').classList.toggle('panel-open-right', !!p);
    if (!p || app.mode !== 'play') { right?.remove(); right = null; return; }
    const body = h('div.body'), header = h('header');
    const next = h(`aside.panel.right.plate${enter && !same ? '.enter-right' : ''}`, { 'aria-label': p.address }, header, body);
    next.dataset.id = app.selected; next.dataset.owner = p.owner; // nach dem Kauf beginnt das Fenster wieder oben
    inspector?.(body, header, app, p);
    right ? right.replaceWith(next) : ui.append(next);
    right = next; if (kept) body.scrollTop = top;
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

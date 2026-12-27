/**
 * Tipps für die ersten zehn Minuten: kleine Hinweise, die auf echte Bedienelemente oder Häuser zeigen und dem folgen,
 * was der Spieler gerade tut. Sie halten nichts auf, sind einzeln schließbar und verschwinden, sobald der Schritt erledigt ist.
 */
import { h, icon } from './dom.js';
import { iconButton } from './components.js';
import { sel } from '../sim/game.js';
import { TYPES } from '../sim/constants.js';
import { eur, monthsLabel } from '../sim/format.js';

const PATIENCE = 4, LAST_MONTH = 30, GAP = 18, EDGE = 10; // Monate, die ein Tipp stehen bleibt; Ende der Tipps; Abstände in Pixel

// ── Ziele finden ────────────────────────────────────────────────────────────

/** Sichtbarer Teil eines Elements; null, wenn es fehlt oder aus dem Fenster gescrollt ist. */
function rectOf(el) {
  if (!el?.isConnected) return null;
  const r = el.getBoundingClientRect(), clip = el.closest('.body')?.getBoundingClientRect(), top = Math.max(r.top, clip?.top ?? 0), bottom = Math.min(r.bottom, clip?.bottom ?? innerHeight);
  return r.width && bottom - top > Math.min(18, r.height * 0.6) ? { x: r.left, y: top, w: r.width, h: bottom - top } : null;
}
/** Für Ziele in einem Fenster zählt dessen Breite: Der Hinweis steht daneben und verdeckt auch den Rest des Fensters nicht. */
function besides(el, r) { const w = el?.closest?.('.panel, .hud-dock')?.getBoundingClientRect(); return w ? { ...r, x: w.left, w: w.width } : r; }
const visible = (list) => list.find((el) => rectOf(el)) ?? null;
/** Erster sichtbarer Knopf im Objektfenster rechts, dessen Aufschrift passt. */
const action = (pattern) => visible([...document.querySelectorAll('.panel.right button')].filter((b) => pattern.test(b.textContent) && b.getAttribute('aria-disabled') !== 'true'));
const alertWith = (pattern) => visible([...document.querySelectorAll('.hud-alerts .hud-alert')].filter((b) => pattern.test(b.textContent)));
const dock = (title) => document.querySelector(`.hud-dock .dock-item[aria-label="${title}"]`);
const house = (id) => ({ house: id });

// ── Schritte ────────────────────────────────────────────────────────────────

/** Alles, was die Schritte über die Lage wissen müssen. */
function situation(app, ran) {
  const s = app.state, own = sel.playerProperties(s), flat = own.find((p) => TYPES[p.type].single && !p.occupied && p.type !== 'plot') ?? null, chosen = s.properties[app.selected] ?? null;
  const listing = chosen && chosen.owner !== 'player' ? s.listings.find((l) => l.propertyId === chosen.id && !l.closed) : null;
  return { app, s, own, flat, chosen, listing, ran, deal: s.deals[0], busy: !!flat && !!(flat.works || flat.advertised), limit: listing ? sel.affordablePrice(s, chosen, listing.private ? 'direct' : 'listing') : 0, onFlat: !!flat && app.selected === flat.id };
}

/** Der erste Schritt, dessen Bedingung zutrifft, wird gezeigt. at liefert ein Element, { house } oder null. */
const STEPS = [
  { id: 'finance', when: (c) => c.deal, at: (c) => action(/^Finanzierung klären/) ?? alertWith(/Finanzier/i) ?? house(c.deal.propertyId),
    text: () => 'Preis vereinbart. Jetzt fehlt das Geld: Such dir die Bank mit der passenden Rate, dann gehört das Objekt dir.' },
  { id: 'choose', when: (c) => c.flat?.applicants.length, at: (c) => action(/^Bewerbungen ansehen/) ?? alertWith(/bewerb/i) ?? house(c.flat.id),
    text: () => 'Es hat sich wer gemeldet. Wer am meisten zahlt, ist nicht immer der angenehmste Mieter.' },
  { id: 'home', when: (c) => c.flat && !c.busy && !c.onFlat && !c.s.player.stats.bought, at: (c) => house(c.flat.id),
    text: (c) => `Hier steht deine leere Wohnung. Klick das Haus an, denn unvermietet kostet sie dich ${eur(sel.monthlyCosts(c.s, c.flat))} im Monat.` },
  { id: 'renovate', when: (c) => c.onFlat && !c.busy && !c.s.player.stats.works, at: () => action(/^Sanierung planen|^Mängel beheben/) ?? action(/^Bauen$/),
    text: () => 'Zuerst herrichten, solange niemand drin wohnt. Schau bei jeder Maßnahme, ob Wert und Miete mehr steigen, als sie kostet.' },
  { id: 'advertise', when: (c) => c.onFlat && !c.busy, at: () => action(/^Mieter suchen/) ?? action(/^Mieter$/),
    text: (c) => `${c.s.player.stats.works ? 'Die Handwerker sind fertig. ' : ''}Das Inserat ist gratis, und rund ${eur(sel.askingRent(c.s, c.flat) * c.flat.area)} Miete im Monat sind drin.` },
  { id: 'time', when: (c) => c.busy && !c.ran, at: () => document.querySelector('.hud-speed button:nth-child(2)'),
    text: (c) => `${c.flat.works ? `Die Baustelle dauert rund ${monthsLabel(Math.max(1, c.flat.works.monthsTotal - c.flat.works.monthsDone))}.` : 'Bewerbungen kommen zum Monatswechsel.'} Lass die Zeit laufen, mit der Leertaste hältst du sie wieder an.` },
  { id: 'done', when: (c) => c.s.player.stats.bought, at: () => document.querySelector('.hud-goal'), last: true,
    text: () => 'Gekauft! Das Handwerk kannst du jetzt. Hier unten steht immer, was sich als Nächstes auszahlt.' },
  { id: 'visit', when: (c) => c.listing && !c.chosen.inspected && c.chosen.type !== 'plot', at: () => action(/^Besichtigen/),
    text: () => 'Kauf nie ungesehen. Der Rundgang ist gratis und zeigt den Zustand und erste Mängel.' },
  { id: 'dear', when: (c) => c.listing && c.limit < (c.listing.talk?.ask ?? c.listing.ask) * 0.9, at: () => document.querySelector('.panel.right .k-limit') ?? dock('Markt'),
    text: () => 'Das geht sich noch nicht aus. Im Markt zeigt dir „Nur leistbare“, was mit Kredit und Nebenkosten drin ist.' },
  { id: 'negotiate', when: (c) => c.listing, at: () => action(/^(Weiter v|V)erhandeln/),
    text: () => 'Der Preis ist Verhandlungssache. Fang etwas darunter an, aber nicht zu frech: Das kostet Stimmung und Geduld.' },
  { id: 'market', when: (c) => (!c.flat || c.ran) && c.app.panel?.name !== 'market', at: () => dock('Markt'),
    text: (c) => (c.own.length ? `${c.busy ? 'Während du wartest: ' : ''}Schau dich am Markt nach deiner nächsten Wohnung um.` : 'Hier findest du alles, was in Marienbruck zu haben ist.') },
  { id: 'pick', when: (c) => c.app.panel?.name === 'market', at: () => { const rows = [...document.querySelectorAll('.panel.left .l-row')].filter((r) => !r.querySelector('.l-price.dim')); return visible(rows.filter((r) => !r.querySelector('.l-est .bad'))) ?? visible(rows); },
    text: () => 'Klick ein Inserat an, dann fährt die Kamera hin. Der Strich im Balken zeigt, ob der Preis unter oder über deiner Schätzung liegt.' },
];

// ── Hinweis zeichnen und mitführen ──────────────────────────────────────────

/** Sucht die Seite mit Platz. Der Hinweis darf das Ziel nie verdecken, bei Häusern auch nicht die Fahne darüber. → { side, x, y, arrow } oder null */
function place(r, w, hgt, onHouse) {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, clamp = (v, max) => Math.max(EDGE, Math.min(max - EDGE, v));
  const across = clamp(r.w > w * 0.7 ? r.x : r.y + r.h < 100 && cx > innerWidth * 0.6 ? cx + 44 - w : cx - w / 2, innerWidth - w);
  const spots = { right: [r.x + r.w + GAP, clamp(cy - hgt / 2, innerHeight - hgt)], left: [r.x - GAP - w, clamp(cy > innerHeight - 160 ? cy - hgt + 40 : cy - hgt / 2, innerHeight - hgt)], bottom: [across, r.y + r.h + GAP], top: [across, r.y - GAP - hgt] };
  const order = onHouse ? ['left', 'right'] : r.y + r.h < 100 ? ['bottom'] : r.y > innerHeight - 210 && r.h > 60 ? ['top', 'right'] : cx < innerWidth * 0.36 ? ['right'] : cx > innerWidth * 0.6 ? ['left'] : [];
  for (const side of [...order, 'top', 'right', 'left', 'bottom']) {
    const [x, y] = spots[side]; if (x < EDGE - 1 || y < EDGE - 1 || x + w > innerWidth - EDGE + 1 || y + hgt > innerHeight - EDGE + 1) continue;
    const along = side === 'top' || side === 'bottom' ? cx - x : cy - y, size = side === 'top' || side === 'bottom' ? w : hgt;
    return { side, x, y, arrow: Math.max(20, Math.min(size - 20, along)) };
  }
  return null;
}

/** Startet die Tipps für ein frisches Spiel. Rückgabe beendet sie wieder. */
export function startTutorial(app) {
  const { state } = app; if (!['inheritance', 'selfmade'].includes(state.scenario)) return () => {};
  const closed = new Set(), since = {}, text = h('p'), ring = h('div.story-coach-ring', { 'aria-hidden': 'true' });
  const off = h('button.link', { type: 'button', tip: 'Blendet auch die Zielkarte aus. In den Einstellungen kannst du beides wieder einschalten.', onclick: () => app.setSetting('tutorial', false) }, 'Tipps ausschalten');
  const bubble = h('aside.story-coach', { role: 'status', 'aria-label': 'Tipp' }, h('i.story-coach-arrow'), h('div.story-coach-text', icon('storyBulb'), text, iconButton('close', 'Tipp schließen', () => dismiss())), off);
  let step = null, target = null, ran = false, quiet = false, frame = 0, tick = 0, ended = false;

  function dismiss() { if (!step) return; if (step.last) { stop(); return; } closed.add(step.id); quiet = true; step = null; hide(); }
  const hide = () => { bubble.classList.remove('on'); ring.classList.remove('on'); };
  function update() {
    if (ended || app.state !== state) return;
    if (sel.played(state) > LAST_MONTH || state.over) { stop(); return; }
    const c = situation(app, ran), next = STEPS.find((x) => !closed.has(x.id) && x.when(c)) ?? null;
    if (next && state.month - (since[next.id] ??= state.month) >= PATIENCE) { closed.add(next.id); step = null; hide(); return; }
    if (next !== step) { step = next; target = null; hide(); }
    if (step) { const words = step.text(c); if (text.textContent !== words) text.textContent = words; target = step.at(c); }
  }
  /** Folgt dem Ziel; Häuser bewegen sich mit der Kamera, Fenster werden laufend neu gezeichnet. */
  function follow() {
    if (ended) return;
    frame = requestAnimationFrame(follow);
    if (!step || quiet || !app.settings.tutorial || app.mode !== 'play' || app.sceneStack.length) { hide(); return; }
    if (++tick % 12 === 0 || (target?.nodeType && !target.isConnected)) target = step.at(situation(app, ran));
    const p = target?.house ? app.world?.screenPosition(target.house) : null;
    const free = p?.visible && document.elementFromPoint(p.x, p.y)?.closest('.plate, .hud-alert, .panel') == null;
    const el = target?.house && !free ? dock('Meine Objekte') : target, r = el?.house ? { x: p.x - 24, y: p.y - 24, w: 48, h: 48 } : rectOf(el);
    const spot = r && place(besides(el, r), bubble.offsetWidth, bubble.offsetHeight, !!el.house);
    if (!spot) { hide(); return; }
    bubble.dataset.side = spot.side; bubble.style.transform = `translate(${Math.round(spot.x)}px, ${Math.round(spot.y)}px)`; bubble.style.setProperty('--arrow', `${Math.round(spot.arrow)}px`);
    ring.style.transform = `translate(${Math.round(r.x - 5)}px, ${Math.round(r.y - 5)}px)`; ring.style.width = `${Math.round(r.w + 10)}px`; ring.style.height = `${Math.round(r.h + 10)}px`; ring.classList.toggle('round', !!el.house);
    bubble.classList.add('on'); ring.classList.add('on');
  }
  const wake = () => { quiet = false; update(); };
  const subscriptions = [app.on('change', update), app.on('month', wake), app.on('select', wake), app.on('panel', wake), app.on('settings', update), app.on('speed', () => { if (app.speed) { ran = true; quiet = false; } update(); })];
  function stop() { ended = true; cancelAnimationFrame(frame); subscriptions.forEach((x) => x()); bubble.remove(); ring.remove(); }

  document.getElementById('ui').append(ring, bubble);
  update(); follow();
  return stop;
}

/**
 * Tipps: kleine Hinweise, die auf echte Bedienelemente oder Häuser zeigen und dem folgen, was der Spieler gerade tut.
 * Sie halten nichts auf, sind einzeln schließbar und verschwinden, sobald der Schritt erledigt ist.
 *   startTutorial: die ersten zehn Minuten · startFirsts: je ein Tipp beim ersten Mal (Gericht, Team, Verkauf, Umschuldung), einmal für alle Partien
 */
import { h, icon } from './dom.js';
import { iconButton } from './components.js';
import { sel } from '../sim/game.js';
import { TYPES } from '../sim/constants.js';
import { eur, monthsLabel } from '../sim/format.js';
import { auctionHurdle, idle, renovated } from './panels-kit.js';

const PATIENCE = 4, FIRST_PATIENCE = 3, LAST_MONTH = 30, GAP = 18, EDGE = 10, WIDE = 336, SLIM = 248; // Monate, die ein Tipp stehen bleibt; Ende der Tipps; Abstände und Breiten in Pixel

// ── Ziele finden ────────────────────────────────────────────────────────────

/** Sichtbarer Teil eines Elements; null, wenn es fehlt oder aus dem Fenster gescrollt ist. */
function rectOf(el) {
  if (!el?.isConnected) return null;
  const r = el.getBoundingClientRect(), clip = el.closest('.body')?.getBoundingClientRect(), top = Math.max(r.top, clip?.top ?? 0), bottom = Math.min(r.bottom, clip?.bottom ?? innerHeight);
  return r.width && bottom - top > Math.min(18, r.height * 0.6) ? { x: r.left, y: top, w: r.width, h: bottom - top } : null;
}
/** Für Ziele in einem Fenster zählt dessen Breite: Der Hinweis steht daneben und verdeckt auch den Rest des Fensters nicht. */
function besides(el, r) { const w = el?.closest?.('.panel, .hud-dock')?.getBoundingClientRect(); return w ? { ...r, x: w.left, w: w.width, top: w.top } : r; }
const visible = (list) => list.find((el) => rectOf(el)) ?? null;
/** Erster sichtbarer Knopf im Objektfenster rechts, dessen Aufschrift passt. */
const action = (pattern) => visible([...document.querySelectorAll('.panel.right button')].filter((b) => pattern.test(b.textContent) && b.getAttribute('aria-disabled') !== 'true'));
const anyAction = (pattern) => visible([...document.querySelectorAll('.panel button')].filter((b) => pattern.test(b.textContent) && b.getAttribute('aria-disabled') !== 'true'));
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
  { id: 'home', when: (c) => c.flat && !c.busy && !c.onFlat && !c.s.player.stats.bought && !c.listing && c.app.panel?.name !== 'market', at: (c) => house(c.flat.id),
    text: (c, away) => `${away ? 'Unter „Objekte“ findest du deine leere Wohnung. Schau sie dir an' : 'Hier steht deine leere Wohnung. Klick das Haus an'}, denn unvermietet kostet sie dich ${eur(sel.monthlyCosts(c.s, c.flat))} im Monat.` },
  { id: 'advertise', when: (c) => c.onFlat && idle(c.flat), at: () => action(/^Mieter suchen/) ?? action(/^Mieter$/),
    text: (c) => `${renovated(c.flat) ? 'Die Handwerker sind fertig. ' : ''}Das Inserat ist gratis, und rund ${eur(sel.askingRent(c.s, c.flat) * c.flat.area)} Miete im Monat sind drin.${renovated(c.flat) || c.flat.condition >= 62 ? '' : ' Willst du lieber zuerst herrichten, dann jetzt: Zieht wer ein, ist das Bad tabu.'}` },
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

/** Beim ersten Mal. when prüft auch, ob es sich gerade auszahlt; over: Der Spieler hat es schon getan, der Tipp ist überflüssig. */
const FIRSTS = [
  { id: 'court', over: ({ s }) => s.player.stats.auctions || s.auctions.some((a) => a.registered), when: ({ s }) => s.player.level >= 2 && s.auctions.some((a) => a.status === 'announced' && !auctionHurdle(s, a)), at: (c) => anyAction(/^Anmelden, /) ?? (c.app.panel?.name === 'auctions' ? null : dock('Versteigerungen')),
    text: () => 'Am Gericht geht manches unter Wert weg. Schau dir das Haus vorher an, denn reklamieren kannst du nachher nichts. Das Vadium bekommst du zurück, wenn ein anderer gewinnt.' },
  { id: 'team', over: ({ s }) => Object.keys(s.player.team).length, when: ({ s }) => s.player.level >= 2, at: (c) => (c.app.panel?.name === 'team' ? anyAction(/^Einstellen/) : dock('Team')),
    text: () => 'Du musst nicht mehr alles selbst machen. Bei jeder Person steht, ab wann sie sich rechnet. Das Gehalt läuft jeden Monat, eine Trennung kostet Abfertigung.' },
  { id: 'sell', over: ({ s }) => s.player.stats.sold, when: () => action(/^Verkauf vorbereiten/), at: () => action(/^Verkauf vorbereiten/),
    text: () => 'Entscheidend ist „Bleibt am Konto“: Gebühr und Kredit sind da schon weg, die Steuer kommt im Jänner. Dein eigener Preis bringt mehr als der Sofortverkauf, braucht aber Geduld.' },
  { id: 'loan', over: ({ app }) => app.sceneStack.some((x) => x.name === 'loan'), when: () => anyAction(/^(Objekt beleihen|Tilgen oder aufstocken)/), at: () => anyAction(/^(Objekt beleihen|Tilgen oder aufstocken)/),
    text: () => 'Ist ein Haus mehr wert als sein Kredit, leiht dir die Bank auf den Unterschied. Damit zahlst du das nächste an. Die neue Rate muss die Miete aber mittragen.' },
];

// ── Hinweis zeichnen und mitführen ──────────────────────────────────────────

const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
const boxes = (query) => [...document.querySelectorAll(query)].map(box).filter((r) => r.w && r.h);
const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Was der Hinweis nie verdecken darf (Fenster, Kopfleiste, Navigation) und was er nur im Notfall streift (Hinweise, Ziel, untere Leiste). */
const surroundings = () => ({ hard: boxes('.panel, .hud-top > *, .hud-dock'), soft: [['.hud-alert', 8], ['.hud-goal, .hud-strip, .hud-keys > .on', 40], ['.toast', 70]].flatMap(([query, ease]) => boxes(query).map((r) => ({ ...r, ease }))) });
/** Freier Streifen der Stadt zwischen den Fenstern. */
function gap() {
  const side = (query) => boxes(query).filter((r) => r.y < innerHeight * 0.4), left = Math.max(0, ...side('.hud-dock, .panel.left').map((r) => r.x + r.w)), right = Math.min(innerWidth, ...side('.panel.right').map((r) => r.x)); // Fenster, die unten liegen, lassen oben die ganze Breite frei
  return { left: left + EDGE, right: right - EDGE };
}
/**
 * Sucht den besten Platz für einen Hinweis der Größe w × hgt: neben dem Ziel oder dessen Fenster, über der Stadt.
 * r = Ziel, host = Fenster, in dem es liegt (sonst das Ziel). Bei Häusern bleibt auch die Fahne darüber frei. → { side, x, y, arrow } oder null
 */
function place(r, host, w, hgt, onHouse, zone) {
  const { hard, soft } = surroundings(), cx = r.x + r.w / 2, cy = r.y + r.h / 2, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), keep = onHouse ? { x: r.x - 6, y: r.y - 60, w: r.w + 12, h: r.h + 66 } : { x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 };
  const ys = [0, -60, 60, -120, 120, -180, 180, -260, 260].map((d) => clamp(cy - hgt / 2 + d, EDGE, innerHeight - hgt - EDGE)), xs = [cx - w / 2, r.x, r.x + r.w - w, zone.left, zone.right - w].map((x) => clamp(x, EDGE, innerWidth - w - EDGE));
  const spots = [...ys.flatMap((y) => [['right', host.x + host.w + GAP, y], ['left', host.x - GAP - w, y]]), ...xs.flatMap((x) => [['bottom', x, r.y + r.h + GAP], ['top', x, (onHouse ? keep.y : r.y) - GAP - hgt]]),
    ...(host.top > innerHeight * 0.3 ? xs.map((x) => ['none', x, host.top - EDGE - hgt]) : []), // schmaler Rahmen: Das Fenster liegt unten, darüber ist Platz
    ...ys.flatMap((y) => [['none', zone.left, y], ['none', zone.right - w, y]])];
  let best = null;
  for (const [side, x, y] of spots) {
    const at = { x, y, w, h: hgt }; if (x < EDGE - 1 || y < EDGE - 1 || x + w > innerWidth - EDGE + 1 || y + hgt > innerHeight - EDGE + 1 || overlap(at, keep) || hard.some((o) => overlap(at, o))) continue;
    const beside = side === 'left' || side === 'right', along = beside ? cy - y : cx - x, size = beside ? hgt : w, reach = along > 14 && along < size - 14;
    const cost = soft.reduce((a, o) => a + overlap(at, o) / o.ease, 0) + Math.hypot(x + w / 2 - cx, y + hgt / 2 - cy) / 6 + (side === 'none' ? 90 : reach ? 0 : 40) + (beside ? 0 : 12);
    if (!best || cost < best.cost) best = { cost, side: reach ? side : 'none', x, y, arrow: clamp(along, 20, size - 20) };
  }
  return best;
}

/** Startet die Tipps für ein frisches Spiel. Rückgabe beendet sie wieder. */
export const startTutorial = (app) => (['inheritance', 'selfmade'].includes(app.state.scenario) ? run(app, { name: 'intro', steps: STEPS, patience: PATIENCE, last: LAST_MONTH }) : () => {});
/** Tipps beim ersten Mal, in jeder Partie. Was gezeigt und erledigt ist, merken sich die Einstellungen. */
export const startFirsts = (app) => run(app, { name: 'firsts', steps: FIRSTS, patience: FIRST_PATIENCE, seen: app.settings.seenTips ?? [], waits: () => !!document.querySelector('.story-coach.intro.on'), remember: (id) => { const list = app.settings.seenTips ?? []; if (!list.includes(id)) app.setSetting('seenTips', [...list, id]); } });

/** last: Monat, nach dem Schluss ist · waits: gerade hat ein anderer Tipp Vorrang · remember(id): Der Tipp kommt nie wieder. */
function run(app, { name, steps, patience, last = Infinity, seen = [], waits = () => false, remember = () => {} }) {
  const { state } = app;
  const closed = new Set(seen), since = {}, text = h('p'), ring = h('div.story-coach-ring', { 'aria-hidden': 'true' });
  const off = h('button.link', { type: 'button', tip: 'Blendet auch die Zielkarte aus. In den Einstellungen kannst du beides wieder einschalten.', onclick: () => app.setSetting('tutorial', false) }, 'Tipps ausschalten');
  const bubble = h(`aside.story-coach.${name}`, { role: 'status', 'aria-label': 'Tipp' }, h('i.story-coach-arrow'), h('div.story-coach-text', icon('storyBulb'), text, iconButton('close', 'Tipp schließen', () => dismiss())), off);
  let step = null, target = null, lines = {}, ran = false, quiet = false, frame = 0, tick = 0, ended = false;

  function dismiss() { if (!step) return; if (step.last) { stop(); return; } close(step.id); quiet = true; step = null; hide(); }
  const close = (id) => { closed.add(id); remember(id); };
  const hide = () => { bubble.classList.remove('on'); ring.classList.remove('on'); };
  function update() {
    if (ended || app.state !== state) return;
    if (sel.played(state) > last || state.over) { stop(); return; }
    const c = situation(app, ran);
    for (const x of steps) if (x.over?.(c) && !closed.has(x.id)) close(x.id);
    const next = waits() ? null : steps.find((x) => !closed.has(x.id) && x.when(c)) ?? null;
    if (next && state.month - (since[next.id] ??= state.month) >= patience) { close(next.id); step = null; hide(); return; }
    if (next !== step) { step = next; target = null; hide(); }
    if (step) { target = step.at(c); lines = { here: step.text(c, false), away: step.text(c, true) }; say(false); }
  }
  /** away: Das Haus selbst ist nicht zu sehen, gezeigt wird stattdessen auf „Objekte“. */
  function say(away) { const words = away ? lines.away : lines.here; if (text.textContent !== words) text.textContent = words; }
  /** Folgt dem Ziel; Häuser bewegen sich mit der Kamera, Fenster werden laufend neu gezeichnet. */
  function follow() {
    if (ended) return;
    frame = requestAnimationFrame(follow);
    if (name === 'firsts' && tick++ % 20 === 0 && !app.sceneStack.length) { update(); if (ended) return; } // Reiter im Objektfenster melden sich nicht
    if (!step || quiet || !app.settings.tutorial || app.mode !== 'play' || app.sceneStack.length) { hide(); return; }
    if (++tick % 12 === 0 || (target?.nodeType && !target.isConnected)) target = step.at(situation(app, ran));
    const p = target?.house ? app.world?.screenPosition(target.house) : null;
    const free = p?.visible && document.elementFromPoint(p.x, p.y)?.closest('.plate, .hud-alert, .panel') == null;
    const el = target?.house && !free ? dock('Meine Objekte') : target, r = el?.house ? { x: p.x - 24, y: p.y - 24, w: 48, h: 48 } : rectOf(el);
    if (!r) { hide(); return; }
    say(target?.house && !free);
    // Zwischen zwei Fenstern ist wenig Stadt übrig: Dann wird der Hinweis schmäler, statt etwas zu verdecken
    const zone = gap(), width = Math.max(SLIM, Math.min(WIDE, zone.right - zone.left)); if (bubble.offsetWidth !== width) bubble.style.width = `${width}px`;
    const spot = place(r, besides(el, r), width, bubble.offsetHeight, !!el.house, zone);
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

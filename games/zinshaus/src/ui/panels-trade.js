/** Fenster links rund ums Handeln: Markt, eigene Objekte, Versteigerungen. */
import { h, icon } from './dom.js';
import { sign, button, rows, tag, note, segmented, signed } from './components.js';
import { sel } from '../sim/game.js';
import { TYPES, DISTRICTS, MOTIVES, LEVELS } from '../sim/constants.js';
import { dateLabel, monthsDative } from '../sim/format.js';
import { eur, eurShort, pct, fact, facts, chip, keepFocus, priceScale, askInfo, purchasePlan, contender, rentIn, nextStep, sizeLabel, auctionHurdle, heatWord, plural, section } from './panels-kit.js';

const flip = (set, key, on) => { on ? set.add(key) : set.delete(key); };
/** Zeichnet das Fenster neu, ohne die übrige Oberfläche anzufassen (Filter, Sortierung). */
export const painter = (body, draw) => { const run = () => { keepFocus(body); body.replaceChildren(...[draw(run)].flat(3).filter(Boolean)); }; run(); return run; };
/** Anklickbare Zeile, die ein Haus auswählt und die Kamera hinfährt. */
export const houseRow = (app, p, ...kids) => h('button.l-row', { type: 'button', 'aria-current': app.selected === p.id ? 'true' : null, onclick: () => { app.select(p.id, { focus: true }); } }, kids);
/** Markiert die Auswahl, wenn anderswo ein Haus gewählt wird. Rückgabe = Abmelden. */
const followSelection = (app, run) => app.on('select', run);

// ── Markt ───────────────────────────────────────────────────────────────────

const market = { sort: 'new', types: new Set(), districts: new Set(), affordable: false, watched: false, open: false, seen: null };
const SORTS = { new: (a, b) => b.l.since - a.l.since || a.ask - b.ask, price: (a, b) => a.ask - b.ask, yield: (a, b) => b.yield - a.yield, deal: (a, b) => a.info.d - b.info.d };

export function renderMarket(body, app, params) {
  if (params?.district && market.seen !== params) { market.seen = params; market.districts = new Set([params.district]); market.types.clear(); market.affordable = market.watched = false; market.open = true; }
  const st = app.state;
  const run = painter(body, (redraw) => {
    const all = st.listings.filter((l) => !l.closed && !st.deals.some((d) => d.propertyId === l.propertyId)).map((l) => {
      const p = st.properties[l.propertyId], ask = l.talk?.ask ?? l.ask, est = sel.estimate(st, p), source = l.private ? 'direct' : 'listing';
      return { l, p, ask, est, info: askInfo(ask, est), yield: p.type === 'plot' ? -1 : purchasePlan(st, p, ask, source).netYield, can: sel.affordablePrice(st, p, source) >= ask };
    });
    const list = all.filter((x) => (!market.types.size || market.types.has(x.p.type)) && (!market.districts.size || market.districts.has(x.p.district)) && (!market.affordable || x.can) && (!market.watched || st.watch.includes(x.p.id))).sort(SORTS[market.sort]);
    const filters = market.types.size + market.districts.size, set = (fn) => (v) => { fn(v); redraw(); };
    return [
      st.deals.map((d) => note([h('b', st.properties[d.propertyId].address), `: Preis vereinbart, Finanzierung offen bis Ende ${dateLabel(d.until)}. `, h('button.link', { type: 'button', onclick: () => app.openScene('finance', { dealId: d.id }) }, 'Finanzierung klären')], 'sun')),
      h('p.k-line', `${plural(all.length, 'Angebot', 'Angebote')}, ${all.filter((x) => x.can).length} davon kannst du dir leisten`),
      h('div.l-tools', segmented([['new', 'Neueste'], ['price', 'Preis'], ['yield', 'Rendite'], ['deal', 'Schnäppchen']], market.sort, set((v) => { market.sort = v; }), 'Sortierung'),
        h('button.iconbtn', { type: 'button', 'aria-label': 'Filter', 'aria-expanded': String(market.open), tip: filters ? `${filters} Filter aktiv` : 'Nach Art und Bezirk filtern', class: filters ? 'active' : '', onclick: set(() => { market.open = !market.open; }) }, icon('pFilter'))),
      h('div.l-chips', chip('Nur leistbare', market.affordable, set((v) => { market.affordable = v; })), chip('Beobachtete', market.watched, set((v) => { market.watched = v; })), filters ? h('button.link', { type: 'button', onclick: set(() => { market.types.clear(); market.districts.clear(); }) }, 'Filter löschen') : null),
      market.open ? h('div.l-filter', h('div.l-chips', Object.entries(TYPES).filter(([k]) => k !== 'hotel').map(([k, t]) => chip(t.short, market.types.has(k), set((v) => flip(market.types, k, v))))), h('div.l-chips', Object.entries(DISTRICTS).map(([k, d]) => chip(d.name, market.districts.has(k), set((v) => flip(market.districts, k, v)))))) : null,
      list.length ? h('div.l-list', list.map((x) => listingRow(app, x))) : h('p.empty', all.length ? 'Mit diesen Filtern ist gerade nichts dabei. Neue Inserate kommen jeden Monat.' : 'Der Markt ist leergefegt. Schau nächsten Monat wieder.'),
    ];
  });
  return followSelection(app, run);
}
function listingRow(app, { l, p, ask, est, info, yield: y, can }) {
  const st = app.state, foe = contender(st, l);
  return houseRow(app, p,
    h('span.l-head', sign(p.address, true), p.inspected ? h('span.l-mark', { tip: p.inspected === 2 ? 'Gutachten liegt vor' : 'Besichtigt' }, icon(p.inspected === 2 ? 'doc' : 'eye')) : null, st.watch.includes(p.id) ? h('span.l-mark', { tip: 'Beobachtet' }, icon('star')) : null, l.since === st.month && st.month ? tag('neu', 'sun') : null,),
    h(`b.l-price${can ? '' : '.dim'}`, { tip: can ? null : 'Derzeit nicht leistbar' }, eur(ask)),
    h('span.l-sub', `${TYPES[p.type].short}, ${sizeLabel(p)}, ${DISTRICTS[p.district].name}`),
    h('span.l-est', priceScale(est, ask, { mini: true }), h(`span${info.tone ? '.' + info.tone : ''}`, info.short)),
    h('span.l-sub', `${MOTIVES[l.motive].name}, `, foe ? h('b.bad', `${foe.name.split(' ')[0]} bietet mit`) : l.private ? 'auf Anfrage' : heatWord(l.heat)),
    h('span.l-sub.end', p.type === 'plot' ? 'unbebaut' : `${pct(y)} Rendite`));
}

// ── Eigene Objekte ──────────────────────────────────────────────────────────

const objects = { sort: 'net', dir: -1 };
const occupancy = (p) => (p.type === 'plot' ? -1 : p.occupied / p.units);
const COLUMNS = [['name', 'Objekt', (x) => x.p.address], ['net', 'pro Monat', (x) => x.net], ['value', 'Wert', (x) => x.value], ['occ', 'vermietet', (x) => occupancy(x.p)]];

export function renderObjects(body, app) {
  const st = app.state;
  const run = painter(body, (redraw) => {
    const list = sel.playerProperties(st).map((p) => ({ p, value: sel.valueOf(st, p), net: rentIn(st, p) - sel.monthlyCosts(st, p) - sel.loanOf(st, p.id).reduce((a, l) => a + l.payment, 0), step: nextStep(app, p) }));
    if (!list.length) return [h('p.empty', 'Du besitzt noch nichts. Am Markt findest du deine erste Immobilie.'), h('div.row', { style: { justifyContent: 'center' } }, button('Zum Markt', () => app.openPanel('market'), { icon: 'market' }))];
    const key = COLUMNS.find((c) => c[0] === objects.sort)[2];
    list.sort((a, b) => (typeof key(a) === 'string' ? key(a).localeCompare(key(b), 'de') : key(a) - key(b)) * objects.dir);
    const homes = list.filter((x) => x.p.type !== 'plot' && !x.p.construction), units = homes.reduce((a, x) => a + x.p.units, 0), full = homes.reduce((a, x) => a + x.p.occupied, 0), worth = list.reduce((a, x) => a + x.value, 0), debt = sel.totalDebt(st), todo = list.filter((x) => x.step.urgent).length;
    const flow = sel.cashflow(st);
    return [
      facts(fact(signed(list.reduce((a, x) => a + x.net, 0)), 'bringen die Objekte im Monat', { tip: `Mieten ${eur(flow.rent)}, laufende Kosten ${eur(flow.costs)}, Kreditraten ${eur(flow.service)}. Team und Gehalt sind nicht dabei, die stecken im Überschuss oben.` }), fact(eurShort(worth), `wert, ${debt ? `davon ${pct(debt / worth, 0)} Kredit` : 'ohne Schulden'}`), fact(units ? `${full} von ${units}` : 'keine', units === 1 ? 'Einheit vermietet' : 'Einheiten vermietet')),
      h('p.k-line.l-count', plural(list.length, 'Objekt', 'Objekte'), h('span', todo ? `${todo} ${todo === 1 ? 'braucht' : 'brauchen'} dich` : 'alles läuft')),
      h('div.l-table',
        h('div.l-cols', COLUMNS.map(([k, name]) => h('button', { type: 'button', 'aria-label': `Nach ${name} sortieren`, 'aria-pressed': String(objects.sort === k), onclick: () => { objects.dir = objects.sort === k ? -objects.dir : k === 'name' ? 1 : -1; objects.sort = k; redraw(); } }, name, objects.sort === k ? icon(objects.dir < 0 ? 'down' : 'up') : null))),
        list.map((x) => objectRow(app, x))),
    ];
  });
  return followSelection(app, run);
}
function objectRow(app, { p, value, net, step }) {
  const use = p.construction ? 'im Bau' : p.type === 'plot' ? 'Baugrund' : p.works && !p.occupied ? 'Umbau' : TYPES[p.type].single ? (p.occupied ? 'ja' : 'leer') : `${p.occupied}/${p.units}`;
  return h('div.l-obj',
    houseRow(app, p, h('span.l-head', sign(p.address, true)), h('b.num', signed(net)), h('b.num', eurShort(value)), h(`span.num${sel.vacancy(p) > 0.2 && !p.works ? '.bad' : ''}`, use), h('span.l-sub', `${sel.typeName(p)}, ${DISTRICTS[p.district].name}`)),
    h(`p.l-step${step.urgent ? '.urgent' : ''}`, icon(step.icon), h('span', step.text), step.urgent && step.action ? button(step.action, step.run ?? (() => app.select(p.id, { focus: true })), { small: true, kind: 'quiet' }) : null));
}

// ── Versteigerungen ─────────────────────────────────────────────────────────

export function renderAuctions(body, app) {
  const st = app.state;
  const run = painter(body, () => {
    const open = st.auctions.filter((a) => a.status !== 'done').sort((a, b) => a.month - b.month), done = st.auctions.filter((a) => a.status === 'done').sort((a, b) => b.month - a.month), locked = st.player.level < 2;
    return [
      h('p.muted', 'Das Bezirksgericht versteigert Häuser säumiger Schuldner. Geboten wird ab dem halben Schätzwert, eine Maklerprovision fällt nicht an. Wer mitbieten will, hinterlegt vorher das Vadium.'),
      locked && !open.length ? note([h('b', `Ab Stufe 2 (${LEVELS[1].name}). `), `Dafür brauchst du ${eur(LEVELS[1].worth)} Eigenkapital. Dir fehlen noch ${eur(Math.max(0, LEVELS[1].worth - sel.netWorth(st)))}.`]) : null,
      !locked && !open.length ? h('p.empty', 'Derzeit ist kein Termin angesetzt. In der Krise wird öfter versteigert.') : null,
      open.map((a) => auctionCard(app, a)),
      done.length ? section('Zuletzt zugeschlagen', h('div.l-list', done.map((a) => { const p = st.properties[a.propertyId], est = eur(a.appraisal); return houseRow(app, p, h('span.l-head', sign(p.address, true)), h('b.l-price', a.result?.winner ? eur(a.result.price) : 'kein Gebot'), h('span.l-sub', a.result?.winner === 'player' ? 'Ersteigert von dir' : a.result?.winner ? `Ersteigert von ${a.result.by ?? a.result.winner}` : 'Nicht verkauft'), h('span.l-sub.end', `Schätzwert ${est}`)); }))) : null,
    ];
  });
  return followSelection(app, run);
}
function auctionCard(app, a) {
  const st = app.state, p = st.properties[a.propertyId], est = sel.estimate(st, p), wait = a.month - st.month, live = a.status !== 'announced', max = sel.auctionMaxBid(st, a), hurdle = auctionHurdle(st, a);
  return h('section.l-card',
    houseRow(app, p, h('span.l-head', sign(p.address, true), a.registered && !live ? tag('angemeldet', 'good', 'check') : null), h('b.l-price', live ? 'Jetzt' : dateLabel(a.month)), h('span.l-sub', `${TYPES[p.type].short}, ${sizeLabel(p)}, ${DISTRICTS[p.district].name}`), h('span.l-sub.end', live ? 'Du wirst erwartet' : wait <= 1 ? 'nächsten Monat' : `in ${monthsDative(wait)}`)),
    rows([['Geringstes Gebot', eur(a.minBid)], ['Schätzwert des Gerichts', eur(a.appraisal)], ['Deine Schätzung', `${eurShort(est.low)} bis ${eurShort(est.high)}`], ['Du kannst bieten bis', eur(max), { tone: max < a.minBid ? 'bad' : '', tip: 'Aus Kontostand und möglichem Kredit, Nebenkosten schon abgezogen.' }]]),
    live ? button('In den Gerichtssaal gehen', () => app.openScene('auction', { auctionId: a.id }), { icon: 'gavel', wide: true })
      : a.registered ? h('p.muted', `${eur(a.vadium)} Vadium sind hinterlegt. Ohne Zuschlag bekommst du alles zurück.`)
        : [button(`Anmelden, ${eur(a.vadium)} Vadium hinterlegen`, () => app.act('registerAuction', { auctionId: a.id }), { icon: 'gavel', wide: true, reason: hurdle }), hurdle ? h('p.k-reason', hurdle) : null]);
}

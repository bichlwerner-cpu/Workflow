/** Fenster links rund um Stadt und Leute: Team, Stadt, Konkurrenz, Zeitung, Ziele. */
import { h, s, icon } from './dom.js';
import { sign, button, rows, meter, tag, note, lineChart, sparkline, segmented } from './components.js';
import { sel } from '../sim/game.js';
import { TEAM, DISTRICTS, PHASES, RIVALS, LEVELS, SELL_FEE, TAX_RATE } from '../sim/constants.js';
import { GOALS } from '../sim/goals.js';
import { clamp, hash01 } from '../sim/rng.js';
import { num, dateLabel, monthsDative, monthsLabel } from '../sim/format.js';
import { eur, eurShort, pct, pctSigned, rentM2, tabs, avatar, section, plural, about, demandWord, goalsNow, IN_DISTRICT } from './panels-kit.js';
import { painter, houseRow } from './panels-trade.js';

// ── Team ────────────────────────────────────────────────────────────────────

/** Was bringt die Person bei deinem heutigen Betrieb? Zahlen statt Versprechen. */
function benefit(st, role) {
  const pl = st.player, year = sel.teamCost(st, role) * 12, last = pl.years.at(-1)?.flows ?? {}, own = sel.playerProperties(st), units = own.reduce((a, p) => a + (p.type === 'plot' ? 0 : p.units), 0);
  if (role === 'manager') return units ? `Kümmert sich um ${plural(units, 'Einheit', 'Einheiten')}. Leere Häuser füllen sich um ein Fünftel schneller, die Stimmung steigt um 8 Punkte.` : 'Lohnt sich erst, wenn du etwas vermietest.';
  if (role === 'builder') { const spent = -(Math.min(pl.year.works ?? 0, last.works ?? 0)); return `Rechnet sich ab rund ${about(year / 0.1)} Bauvolumen im Jahr.${spent > 1 ? ` Zuletzt hast du ${about(spent)} verbaut, das wären ${about(spent * 0.1)} Ersparnis.` : ''}`; }
  if (role === 'broker') return `Spart beim Kauf 3,6 % Provision und beim Verkauf ${pct(SELL_FEE - 0.008)}. Rechnet sich ab rund ${about(year / SELL_FEE)} Umsatz im Jahr. Dazu kommen drei Inserate mehr am Markt.`;
  if (role === 'tax') { const due = sel.taxDue(st); return `Rechnet sich ab rund ${about(year / (TAX_RATE * 0.2))} Gewinn im Jahr. ${due ? `Stand heute zahlst du heuer ${eur(due)} Steuer.` : 'Stand heute fällt für heuer keine an.'}`; }
  if (role === 'lawyer') return 'Nimmt vielen Ereignissen die Spitze: Mietstreit, Bescheide und Verträge enden billiger.';
  return 'Zeigt im Fenster „Stadt“ die nächste Marktphase, die Zinsrichtung und die Chancen der Stadtprojekte.';
}
export function renderTeam(body, app) {
  const st = app.state, hired = Object.keys(st.player.team), cost = hired.reduce((a, k) => a + sel.teamCost(st, k), 0);
  painter(body, () => [
    h('p.k-line', hired.length ? `${plural(hired.length, 'Person arbeitet', 'Leute arbeiten')} für dich` : 'Noch machst du alles selbst', h('span', hired.length ? `${eur(cost)} im Monat` : '')),
    Object.entries(TEAM).sort((a, b) => a[1].level - b[1].level).map(([role, t]) => {
      const on = st.player.team[role], price = sel.teamCost(st, role), locked = st.player.level < t.level, off = on ? sel.severance(st, role) : null;
      const fire = async () => { if (await app.confirm({ title: `Von ${t.person} trennen?`, text: `Die Abfertigung kostet ${off.months} Monatsgehälter, also ${eur(off.cost)}. Danach sparst du ${eur(price)} im Monat.`, ok: 'Trennen', tone: 'danger' })) app.act('fire', { role }); };
      return h(`section.l-card.l-hire${on ? '.on' : ''}`,
        h('div.k-person', avatar(t.person, 68), h('div.grow', h('div.row.between', h('b', t.name), on ? tag('im Team', 'good', 'check') : null), h('small', t.person), h('p', t.text))),
        h('p.muted', benefit(st, role)),
        h('div.row.between', h('span', h('b', eur(price)), h('small', ` im Monat${on ? `, seit ${dateLabel(on.since)}` : locked ? `, ab Stufe ${t.level} (${LEVELS[t.level - 1].name})` : ''}`)),
          on ? button('Trennen', fire, { small: true, kind: 'quiet', reason: off.blocked }) : button('Einstellen', () => app.act('hire', { role }), { small: true, icon: locked ? 'lock' : null, reason: locked ? `Ab Stufe ${t.level} (${LEVELS[t.level - 1].name}). Du bist auf Stufe ${st.player.level}.` : null })));
    }),
  ]);
}

// ── Stadt ───────────────────────────────────────────────────────────────────

const city = { tab: 'districts', open: null };
const yearChange = (hist) => { const a = hist.at(-13) ?? hist[0]; return hist.at(-1) / a - 1; };
/** Zeitraum dazu, höchstens ein Jahr. */
const yearSpan = (hist) => (hist.length > 12 ? 'in einem Jahr' : `in ${monthsDative(hist.length - 1)}`);
export function renderCity(body, app, params) {
  if (params?.district && city.seen !== params) Object.assign(city, { seen: params, tab: 'districts', open: params.district });
  painter(body, (redraw) => [
    tabs([['districts', 'Bezirke'], ['projects', 'Stadtprojekte'], ['market', 'Marktlage']], city.tab, (t) => { city.tab = t; redraw(); }, 'Bereiche'),
    ({ districts, projects, market })[city.tab](app, redraw),
  ]);
}
function districts(app, redraw) {
  const st = app.state, all = Object.values(st.properties);
  return h('div.l-list', { style: { marginTop: '10px' } }, Object.entries(DISTRICTS).map(([key, d]) => {
    const m = st.market.districts[key], change = yearChange(m.history), young = m.history.length < 2, on = city.open === key, price = d.price * m.index, homes = all.filter((p) => p.district === key && p.type !== 'plot'), units = homes.reduce((a, p) => a + p.units, 0), empty = homes.reduce((a, p) => a + p.units - p.occupied, 0);
    const offers = st.listings.filter((l) => !l.closed && st.properties[l.propertyId].district === key).length, own = homes.filter((p) => p.owner === 'player').length, pr = sel.projects(st).filter((x) => (x.district === key || x.side[key]) && ['rumor', 'building'].includes(x.stage));
    return h(`section.l-district${on ? '.open' : ''}`,
      h('button.l-row', { type: 'button', 'aria-expanded': String(on), onclick: () => { city.open = on ? null : key; if (!on) app.world?.focusDistrict(key); redraw(); } },
        h('span.l-head', h('i.l-swatch', { style: { background: d.color } }), h('b', d.name)), h('b.l-price', `${eur(price)}`, h('small', ' pro m²')),
        h('span.l-sub', demandWord(m.demand).replace(/^./, (c) => c.toUpperCase())), young ? null : h('span.l-est', sparkline(m.history, { width: 70, height: 20 }), h(`span${change > 0.005 ? '.good' : change < -0.005 ? '.bad' : ''}`, pctSigned(change), h('small', ` ${yearSpan(m.history)}`)))),
      on ? h('div.l-open', h('p', d.text),
        young ? null : h('div.l-chart', lineChart({ series: [{ name: d.name, color: '#1f4fa3', values: m.history.map((x) => x * d.price) }], labels: m.history.map((_, i) => dateLabel(st.month - m.history.length + 1 + i)), height: 150, format: (v) => eur(v) })),
        rows([['Übliche Miete in gutem Zustand', `${rentM2(d.rent * m.rent)} pro m²`], ['Obergrenze im Altbau', `${rentM2(d.regCap * st.market.capIndex)} pro m²`, { tip: 'Gesetzlicher Richtwert samt Lagezuschlag, für Häuser von vor 1945 in gutem Zustand.' }], ['Leerstand', pct(empty / Math.max(1, units), 0)], young ? null : [`Preise ${yearSpan(m.history)}`, signedPct(change)], own ? ['Deine Objekte hier', num(own)] : null]),
        pr.length ? note(pr.map((x) => `${x.name}: ${x.stage === 'rumor' ? 'wird gerade beraten' : `im Bau, ${pct(x.progress, 0)} fertig`}.`).join(' ')) : null,
        h('div.row.wrap', button(offers ? `${plural(offers, 'Angebot', 'Angebote')} ansehen` : 'Kein Angebot', () => app.openPanel('market', { district: key }), { small: true, kind: 'quiet', icon: 'market', reason: offers ? null : 'Hier steht gerade nichts zum Verkauf.' }), button('Zeigen', () => app.world?.focusDistrict(key), { small: true, kind: 'quiet', icon: 'pPin' }))) : null);
  }));
}
const signedPct = (x) => h(`span.${x >= 0 ? 'good' : 'bad'}`, pctSigned(x));

/** Aussicht einer Abstimmung in Worten; die genaue Zahl kennt nur die Analystin. */
const oddsWord = (x) => (x < 0.2 ? 'sehr unwahrscheinlich' : x < 0.4 ? 'eher unwahrscheinlich' : x < 0.6 ? 'offen' : x < 0.8 ? 'eher wahrscheinlich' : 'so gut wie beschlossen');
const LOBBY = 0.15;
const STAGE = { rumor: ['wird beraten', 'sun'], building: ['im Bau', ''], done: ['fertig', 'good'], rejected: ['abgelehnt', 'bad'] };
function projects(app) {
  const st = app.state, list = sel.projects(st).sort((a, b) => Object.keys(STAGE).indexOf(a.stage) - Object.keys(STAGE).indexOf(b.stage)), analyst = !!st.player.team.analyst, cost = 60_000 * st.market.cpi;
  if (!list.length) return [h('p.empty', 'Im Gemeinderat ist es ruhig. Sobald ein Projekt im Gespräch ist, steht es hier und in der Zeitung.')];
  return list.map((x) => {
    const good = x.boost > 0, where = DISTRICTS[x.district].name, side = Object.keys(x.side).map((k) => DISTRICTS[k].name);
    const lobby = (against) => app.act('lobby', { projectId: x.id, against }), odds = (shift = 0) => clamp(x.chance + x.support + shift, 0.05, 0.97), say = (o) => (analyst ? pct(o, 0) : oddsWord(o));
    const effect = (against) => { const a = odds(), b = odds(against ? -LOBBY : LOBBY); return `Aussicht danach: ${say(b)}${say(a) === say(b) ? ', nur etwas ' + (against ? 'schlechter' : 'besser') : ''}`; };
    const reason = st.player.level < 5 ? 'Einfluss im Gemeinderat hast du ab Stufe 5.' : st.player.cash < cost ? 'Dafür fehlt dir das Geld.' : null;
    /** Die Grenze gilt je Richtung: Wer sich umentscheidet, darf zurück. */
    const maxed = (against) => (Math.abs(x.support + (against ? -LOBBY : LOBBY)) > 0.31 ? 'Mehr Einfluss geht nicht.' : null);
    return h('section.l-card',
      h('div.row.between', h('h4', x.name), tag(STAGE[x.stage][0], x.stage === 'rejected' && !good ? 'good' : STAGE[x.stage][1])),
      h('p', x.stage === 'rejected' ? (good ? `${where} muss ohne auskommen.` : `${where} bleibt davon verschont. Den Preisen dort tut das gut.`) : `${good ? 'Hebt' : 'Drückt'} die Preise ${IN_DISTRICT[x.district]}${side.length ? `, etwas auch in: ${side.join(', ')}` : ''}.${analyst && x.stage !== 'done' ? ` Jonas Riedl rechnet mit ${pctSigned(x.boost, 0)} bis zur Fertigstellung.` : ''}`),
      x.stage === 'building' ? [meter(x.progress), h('p.k-line', `${pct(x.progress, 0)} fertig`, h('span', `noch rund ${monthsLabel(Math.max(1, Math.round((1 - x.progress) * x.months)))}`))] : null,
      x.stage === 'rumor' ? [
        h('p.k-line', 'Entscheidung', h('span', analyst ? dateLabel(x.decide) : 'in den nächsten Monaten')),
        h('p.k-line', 'Aussicht auf ein Ja', h('span', { tip: analyst ? null : 'Eine Marktanalyse nennt dir die Chance auf den Prozentpunkt genau.' }, `${analyst ? `${pct(odds(), 0)}, ` : ''}${oddsWord(odds())}`)),
        x.support ? h('p.k-line', 'Dein Einfluss', h('span', `${x.support > 0 ? '+' : '−'}${Math.round(Math.abs(x.support) * 100)} Prozentpunkte`)) : null,
        h('div.l-lobby', [['Dafür werben', false], ['Dagegen werben', true]].map(([label, against]) => [button(label, () => lobby(against), { small: true, kind: 'quiet', reason: reason ?? maxed(against), tip: `Kostet ${eur(cost)} und ${against ? 'senkt' : 'hebt'} die Chance um 15 Prozentpunkte.` }), h('small', maxed(against) ?? effect(against))])),
        h('small', reason ?? `Jede Kampagne kostet ${eur(cost)} und verschiebt die Chance um 15 Prozentpunkte.`)] : null);
  });
}

const PHASE_TEXT = {
  stable: 'Preise steigen im Takt der Einkommen. Gute Zeit, um in Ruhe zu kaufen und zu sanieren.', boom: 'Alles wird teurer, auch die Zinsen und die Handwerker. Verkaufen fällt leicht, günstig kaufen kaum.',
  cooling: 'Käufer zögern, die Zinsen bleiben hoch. Verkäufer lassen eher mit sich reden. Halte Reserven bereit.', crisis: 'Preise fallen, Banken geben weniger. Wer jetzt Geld hat, kauft günstig, vor allem bei Versteigerungen.', recovery: 'Die Zinsen sind niedrig und die Preise noch auch. Oft der beste Moment für Kredite.',
};
function market(app) {
  const st = app.state, m = st.market, h0 = m.history, analyst = !!st.player.team.analyst, f = analyst ? sel.forecast(st) : null, labels = h0.map((x) => dateLabel(x.m));
  return [
    section(PHASES[m.phase].name, h('p', PHASE_TEXT[m.phase])),
    f ? h('div.k-person', avatar(TEAM.analyst.person, 56), h('div.grow', h('b', `${TEAM.analyst.person} erwartet`), h('p', `${PHASES[f.next].name} in rund ${monthsLabel(f.months)}. Der Leitzins steuert auf ${pct(f.rateTarget)} zu.`)))
      : note([st.player.level < TEAM.analyst.level ? `Ab Stufe ${TEAM.analyst.level} kann dir eine Marktanalyse sagen, was als Nächstes kommt.` : ['Eine Marktanalyse sagt dir, was als Nächstes kommt. ', h('button.link', { type: 'button', onclick: () => app.openPanel('team') }, 'Zum Team')]]),
    section('Leitzins', h('div.l-chart', lineChart({ series: [{ name: 'Leitzins', color: '#1f4fa3', values: h0.map((x) => x.rate) }], labels, height: 140, format: (v) => pct(v, 2) })), h('p.muted', 'Deine variablen Kredite folgen dem Leitzins, samt Aufschlag der Bank.')),
    section('Preise in ganz Marienbruck', h('div.l-chart', lineChart({ series: [{ name: 'Index', color: '#1f4fa3', values: h0.map((x) => x.index * 100) }], labels, height: 140, format: (v) => num(v) })), h('p.muted', 'Spielbeginn = 100.')),
    section('Sonst noch', rows([['Leitzins', pct(m.rate)], ['Inflation', pct(m.inflation), { tip: 'Bestehende Mieten steigen einmal im Jahr mit der Inflation. Über 3 % zählt nur die Hälfte.' }], ['Baupreise seit Beginn', signedPct(m.buildCost - 1)], ['Nachfrage nach Büros und Lokalen', demandWord(m.commercial)]])),
  ];
}

// ── Konkurrenz ──────────────────────────────────────────────────────────────

const stressWord = (x) => (x > 0.75 ? ['kämpft ums Überleben', 'bad'] : x > 0.6 ? ['steht unter Druck', 'bad'] : x > 0.35 ? ['ist angespannt', 'sun'] : ['steht stabil da', 'good']);
let rivalOpen = null;
export function renderRivals(body, app) {
  const st = app.state, rank = sel.ranking(st), top = Math.max(1, ...rank.map((r) => r.worth)), len = Math.max(...rank.map((r) => r.history.length));
  painter(body, (redraw) => [
    h('div.l-chart', lineChart({ series: rank.map((r) => ({ name: r.id === 'player' ? 'Du' : r.name.split(' ')[0], color: r.color, values: r.history.slice(-120), width: r.id === 'player' ? 4 : 2.5 })), labels: Array.from({ length: Math.min(120, len) }, (_, i, n = Math.min(120, len)) => dateLabel(st.month - n + 1 + i)), height: 180, zero: true })),
    h('p.muted', 'Eigenkapital der vier Hausbesitzer im Vergleich.'),
    rank.map((r, i) => {
      const me = r.id === 'player', on = rivalOpen === r.id, d = RIVALS[r.id], [word, tone] = me ? [] : stressWord(r.stress);
      return h(`section.l-rival${me ? '.me' : ''}${r.bankrupt ? '.gone' : ''}`, { style: { '--who': r.color } },
        h('button.l-rival-top', { type: 'button', 'aria-expanded': me ? null : String(on), 'aria-label': r.name, onclick: () => { if (me) return app.openPanel('objects'); rivalOpen = on ? null : r.id; redraw(); } },
          h('b.place', `${i + 1}.`), me ? h('span.k-avatar.me', icon('home')) : avatar(r.person, 48, { mood: r.bankrupt ? 10 : 80 - r.stress * 70 }),
          h('span.grow', h('b', r.name), h('small', r.bankrupt ? (st.rivals.find((x) => x.id === r.id).taken ? 'gehört dir' : 'insolvent') : me ? `Du, ${plural(r.count, 'Objekt', 'Objekte')}` : `${r.person}, ${plural(r.count, 'Objekt', 'Objekte')}`), h('span.bar', h('i', { style: { width: `${Math.max(1, (Math.max(0, r.worth) / top) * 100)}%` } }))), h('b.l-price', r.bankrupt ? '' : eurShort(r.worth))),
        on && !r.bankrupt ? rivalDetail(app, r, d, word, tone) : null);
    }),
  ]);
}
function rivalDetail(app, r, d, word, tone) {
  const st = app.state, q = sel.takeoverQuote(st, r.id), plans = sel.rivalPlans(st, st.rivals.find((x) => x.id === r.id)), list = sel.rivalProperties(st, r).map((p) => ({ p, est: sel.estimate(st, p) })).sort((a, b) => b.est.mid - a.est.mid);
  const reason = st.player.level < 6 ? 'Konkurrenten übernehmen kannst du ab Stufe 6.' : st.player.cash < q.need ? `Dafür fehlen dir ${eurShort(q.need - st.player.cash)}.` : null;
  const take = async () => { if (await app.confirm({ title: `${r.name} übernehmen?`, text: `Du zahlst ${eur(q.price)} und bekommst ${plural(q.count, 'Objekt', 'Objekte')} im Wert von ${eurShort(q.assets)}, ${q.cash < 0 ? `ein Minus von ${eurShort(-q.cash)}, das du sofort ausgleichst,` : `${eurShort(q.cash)} aus der Kassa`} und ${eurShort(q.debt)} Schulden.`, ok: 'Firma kaufen' })) app.act('takeover', { rivalId: r.id }, { sound: 'cash' }); };
  return h('div.l-open', h('p', d.text), h('div.row.wrap', tag(`Die Firma ${word}`, tone), plans.relation === 'neutral' ? null : h('span', { tip: 'Wer ihnen Häuser wegschnappt, macht sich unbeliebt. Das ändert die Chancen, wenn du bei ihnen anfragst.' }, tag(`Dir gegenüber ${plans.relation}`, plans.relation === 'verschnupft' ? 'bad' : 'good'))),
    h('p', plans.text, plans.sites ? ` ${plural(plans.sites, 'Baustelle läuft', 'Baustellen laufen')}.` : ''),
    r.stress > 0.6 ? h('p.muted', 'Unter Druck wird verkauft. Eine Anfrage bei einem ihrer Häuser hat jetzt gute Chancen.') : null,
    h('p.muted', `Kauft am liebsten: ${d.likes.map((k) => DISTRICTS[k].name).join(', ')}.`), rows([['Immobilien', eurShort(q.assets)], ['Kassa', eurShort(q.cash)], ['Schulden', `−${eurShort(q.debt)}`], ['Übernahme kostet', eurShort(q.price), { sum: true, tip: 'Eigenkapital der Firma mit Aufschlag. Schulden und Kassa gehen mit über.' }]]),
    h('div.l-list', list.slice(0, 5).map(({ p, est }) => houseRow(app, p, h('span.l-head', sign(p.address, true)), h('b.l-price', `rund ${eurShort(est.mid)}`), h('span.l-sub', `${sel.typeName(p)}, ${DISTRICTS[p.district].name}`)))), list.length > 5 ? h('p.muted', `und ${list.length - 5} weitere`) : null,
    button('Firma übernehmen', take, { small: true, reason }), reason ? h('small', reason) : null);
}

// ── Zeitung ─────────────────────────────────────────────────────────────────

let newsTab = 'paper';
export function renderNews(body, app) {
  const st = app.state;
  painter(body, (redraw) => [
    h('div.l-tools', segmented([['paper', 'Zeitung'], ['notices', 'Hausmeldungen']], newsTab, (v) => { newsTab = v; redraw(); }, 'Ansicht')),
    newsTab === 'paper' ? paper(app) : st.notices.length ? h('ul.l-notices', st.notices.slice(0, 40).map((n) => h('li', h('button', { type: 'button', disabled: !n.propertyId, onclick: () => app.select(n.propertyId, { focus: true }) }, icon(n.tone === 'good' ? 'check' : n.tone === 'bad' ? 'warn' : 'info'), h('span', n.text, h('small', dateLabel(n.month))))))) : h('p.empty', 'Noch keine Meldungen aus deinen Häusern.'),
  ]);
}
function paper(app) {
  const st = app.state, [lead, ...rest] = st.news, go = (n) => (n.district ? { onclick: () => app.world?.focusDistrict(n.district), tip: `${DISTRICTS[n.district].name} zeigen` } : {});
  const byMonth = []; for (const n of rest.slice(0, 24)) { const g = byMonth.at(-1); g?.month === n.month ? g.list.push(n) : byMonth.push({ month: n.month, list: [n] }); }
  return h('article.paper',
    h('header', h('h3', 'Marienbrucker Bote'), h('p', h('span', dateLabel(st.month)), h('span', `Nr. ${st.month + 1}`), h('span', `Leitzins ${pct(st.market.rate)}`))),
    lead ? h(`${lead.district ? 'button' : 'div'}.lead`, go(lead), engraving(lead), h('h4', lead.headline), h('p', lead.body), lead.month < st.month ? h('small', dateLabel(lead.month)) : null) : h('p.empty', 'Heute keine Ausgabe.'),
    byMonth.map((g) => [h('h5', dateLabel(g.month)), h(`div${g.list.length > 1 ? '.cols' : ''}`, g.list.map((n) => h(`${n.district ? 'button' : 'div'}.item`, go(n), h('b', n.headline), h('p', n.body))))]));
}
/** Aufmacherbild: Holzstich einer Häuserzeile. Aufschwung mit Kran und Sonne, Abschwung mit Regen. */
function engraving(n) {
  const W = 360, H = 118, base = H - 10, r = (i) => hash01(n.id, i), svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'cut', 'aria-hidden': 'true' }), id = `cut${n.id}`;
  const add = (tag, a, ...k) => svg.append(s(tag, a, ...k)), line = (d, w = 1.2) => add('path', { d, fill: 'none', stroke: '#1d2433', 'stroke-width': w, 'stroke-linejoin': 'round' });
  add('defs', {}, s('pattern', { id, width: 4, height: 4, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(38)' }, s('path', { d: 'M0 2h4', stroke: '#1d2433', 'stroke-width': 1.1 })));
  for (let y = 8; y < 62; y += 5) line(`M0 ${y}h${W}`, n.tone === 'down' ? 0.9 : 0.35);
  if (n.tone === 'up') { add('circle', { cx: 62, cy: 32, r: 15, fill: '#f6f1e4', stroke: '#1d2433', 'stroke-width': 1.4 }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; line(`M${(62 + Math.cos(a) * 19).toFixed(1)} ${(32 + Math.sin(a) * 19).toFixed(1)}L${(62 + Math.cos(a) * 26).toFixed(1)} ${(32 + Math.sin(a) * 26).toFixed(1)}`); } }
  for (let x = -6, i = 0; x < W; i++) {
    const w = 34 + r(i) * 22, tall = 34 + r(i + 30) * 32, top = base - tall, dark = i % 2, roof = r(i + 60);
    add('path', { d: roof > 0.5 ? `M${x} ${base}V${top}l5 -11h${w - 10}l5 11V${base}z` : `M${x} ${base}V${top}l${w / 2} -13l${w / 2} 13V${base}z`, fill: '#f6f1e4', stroke: '#1d2433', 'stroke-width': 1.5 });
    if (dark) add('path', { d: `M${x} ${base}V${top}h${w}V${base}z`, fill: `url(#${id})` });
    for (let yy = top + 7; yy < base - 12; yy += 12) for (let xx = x + 6; xx < x + w - 8; xx += 11) add('rect', { x: xx, y: yy, width: 5, height: 7, fill: r(xx + yy) > 0.4 ? '#1d2433' : '#f6f1e4', stroke: '#1d2433', 'stroke-width': 1 });
    x += w;
  }
  if (n.tone === 'up') { line(`M286 ${base}V14M226 20h92M286 8l-52 12M286 8l24 12M246 20v24`, 2.2); add('rect', { x: 239, y: 44, width: 14, height: 9, fill: '#1d2433' }); }
  if (n.tone === 'down') for (let i = 0; i < 46; i++) { const x = r(i + 90) * W, y = r(i + 190) * (H - 30); line(`M${x.toFixed(1)} ${y.toFixed(1)}l-5 14`, 1.1); }
  line(`M0 ${base}h${W}`, 2.4);
  return svg;
}

// ── Ziele ───────────────────────────────────────────────────────────────────

const money = (g, x) => (g.value[1] >= 1000 ? eurShort(x) : num(x));
export function renderGoals(body, app) {
  const st = app.state, done = st.goals.done, worth = sel.netWorth(st), level = st.player.level, next = sel.nextLevel(st), prize = st.scenario === 'sandbox' ? () => null : (g) => h('small', g.reward ? `Prämie ${eur(g.reward)}` : '');
  const guide = GOALS.filter((g) => g.kind === 'guide'), now = goalsNow(st)[0], current = guide.find((g) => g.id === now?.id), milestones = GOALS.filter((g) => g.kind === 'milestone').map((g) => ({ ...g, value: g.progress(st) })).sort((a, b) => (done[a.id] === undefined ? 0 : 1) - (done[b.id] === undefined ? 0 : 1) || b.value[0] / b.value[1] - a.value[0] / a.value[1]);
  /** Schon erfüllt, aber noch nicht gutgeschrieben: gleiche Auskunft wie auf der Zielkarte. */
  const met = (g) => done[g.id] === undefined && !!sel.goalDone?.(st, g.id), settled = () => h('p', h('span.good', h('b', 'Erledigt.'), ' Abgerechnet wird zum Monatswechsel.'));
  painter(body, () => [
    h('div.l-level', h('b.sign-no', level), h('div.grow', h('h3', LEVELS[level - 1].name), next ? [meter(Math.max(0, worth - LEVELS[level - 1].worth) / (next.worth - LEVELS[level - 1].worth), 'sun'), h('p.k-line', `${eurShort(worth)} Eigenkapital`, h('span', `${next.name} ab ${eurShort(next.worth)}`))] : h('p', 'Du hast alles erreicht, was Marienbruck zu bieten hat.'))),
    current ? section('Erste Schritte', h('ol.l-goals', guide.map((g) => { const ok = done[g.id] !== undefined, [a, b] = g.progress(st); return h(`li${ok ? '.done' : g === current ? '.now' : ''}`, icon(ok || met(g) ? 'check' : g === current ? 'right' : 'pOpen'), h('div.grow', h('b', g.title), met(g) ? settled() : g === current ? [h('p', g.text), b > 1 ? [meter(a / b), h('small', `${eur(a)} von ${eur(b)}`)] : null] : null), ok ? null : prize(g)); }))) : null,
    section('Meilensteine', h('ol.l-goals', milestones.map((g) => { const ok = done[g.id] !== undefined, [a, b] = g.value; return h(`li${ok ? '.done' : ''}`, icon(ok || met(g) ? 'check' : 'goals'), h('div.grow', h('b', g.title), ok ? h('small', `Geschafft im ${dateLabel(done[g.id])}`) : met(g) ? settled() : [h('p', g.text), b > 1 ? [meter(a / b), h('small', `${money(g, Math.min(a, b))} von ${money(g, b)}`)] : null]), ok ? null : prize(g)); }))),
    section('Stufen', h('ol.l-ladder', LEVELS.map((l) => h(`li${l.n < level ? '.done' : l.n === level ? '.now' : ''}`, h('b.sign-no', l.n), h('div.grow', h('b', l.name), h('small', l.unlock)), h('span', l.worth ? eurShort(l.worth) : 'Start'))))),
  ]);
}

/** Objektfenster rechts: ein Haus und alles, was man damit tun kann. Der Aufbau richtet sich nach der Lage (fremd, am Markt, vor dem Notar, in der Versteigerung, eigen). */
import { h, icon } from './dom.js';
import { sign, button, iconButton, rows, meter, tag, note, slider, segmented, signed } from './components.js';
import { registerInspector } from './app.js';
import { sel } from '../sim/game.js';
import { TYPES, MOTIVES, RIVALS, WORKS, BANKS, ZONING } from '../sim/constants.js';
import { num, dateLabel, monthsDative, monthsLabel } from '../sim/format.js';
import { eur, eurShort, pct, eurSigned, rentM2, section, fact, facts, tabs, toggle, fold, avatar, keepFocus, facade, priceScale, askInfo, purchasePlan, potentials, letting, nextStep, stepBanner, rentIn, rentCut, contender, sizeLabel, auctionHurdle, about, heatWord, moodWord, moodTone, outsideWord, plural, callsOf, callText, IN_DISTRICT } from './panels-kit.js';

const { fee: APPROACH_FEE, pause: APPROACH_PAUSE } = sel.approach;
const TIPS = {
  estimate: 'Was das Objekt nach deinem Wissen wert ist. Nach einer Besichtigung wird die Spanne enger, mit Gutachten sehr eng.',
  regulated: 'Haus von vor 1945: Hier gilt das Altbau-Mietrecht. Der Richtwert deckelt die Miete, ein besserer Zustand hebt die Obergrenze.',
  protected: 'Das Haus steht unter Denkmalschutz. Dämmung, Photovoltaik und Abriss sind tabu, die Fassade kostet um die Hälfte mehr.',
  energy: 'Energieklasse A ist sparsam, G verheizt Geld. Jede Klasse besser hebt Miete und Wert.',
  vadium: 'Sicherheitsleistung für das Gericht. Bekommst du den Zuschlag nicht, wird sie zurückgezahlt. Trittst du nach dem Zuschlag zurück, ist sie weg.',
  credit: 'Bonität: wie sehr dir die Banken vertrauen, von 0 bis 100.',
};
const COST_TIPS = { grest: 'Grunderwerbsteuer: 3,5 % vom Kaufpreis gehen ans Finanzamt.', grundbuch: '1,1 % für die Eintragung als Eigentümer im Grundbuch.', vertrag: 'Vertrag und Treuhandkonto beim Notar.', makler: 'Fällt nur bei inserierten Objekten an. Mit eigenem Hausmakler sparst du sie.' };
let tab = 'overview', shown = null;

export function registerPropertyViews() {
  registerInspector((body, header, app, p) => {
    if (shown !== p.id) { shown = p.id; tab = 'overview'; }
    keepFocus(body);
    const st = app.state, own = p.owner === 'player', watched = st.watch.includes(p.id);
    header.append(
      h('div.k-head', sign(p.address), h('p', `${sel.typeName(p)} ${IN_DISTRICT[p.district]}`)),
      h('div.k-head-btns', own ? null : h('button.iconbtn', { type: 'button', 'aria-label': 'Beobachten', 'aria-pressed': String(watched), tip: watched ? 'Nicht mehr beobachten' : 'Beobachten: Du erfährst, wenn dir jemand das Objekt wegschnappt.', onclick: () => app.act('watch', { propertyId: p.id }) }, icon('star')),
        iconButton('pPin', 'In der Stadt zeigen', () => app.world?.focus(p.id)), iconButton('close', 'Schließen', () => app.select(null))));
    const redraw = () => { keepFocus(body); body.replaceChildren(); draw(); };
    const draw = () => {
      const listing = sel.listingFor(st, p.id), auction = sel.auctionFor(st, p.id), deal = sel.dealFor(st, p.id);
      body.append(profile(st, p, !!(listing || auction || deal)));
      if (own) owned(body, app, p, redraw);
      else if (deal) pending(body, app, p, deal);
      else if (auction) atAuction(body, app, p, auction);
      else if (listing) listed(body, app, p, listing);
      else closed(body, app, p);
    };
    draw();
  });
}

// ── Steckbrief ──────────────────────────────────────────────────────────────

/** Was man über das Haus weiß. offered: Unterlagen liegen auf (Inserat, Edikt), also Energieausweis und Mietvertrag bekannt. */
function profile(st, p, offered) {
  const own = p.owner === 'player', plot = p.type === 'plot', level = own ? 2 : p.inspected, open = offered || level > 0, single = TYPES[p.type].single;
  const state = level === 0 ? `von außen ${outsideWord(p.condition)}` : sel.conditionWord(p.condition), tone = p.condition < 35 ? 'bad' : '';
  return h('div.k-profile',
    h('dl', [
      plot ? null : ['Baujahr', String(p.year)],
      ['Größe', sizeLabel(p)],
      p.type === 'condo' ? ['Lage', p.floor === 0 ? 'Erdgeschoß' : `${p.floor}. Stock von ${p.floors}`] : p.construction ? ['Geplant', `${p.construction.floors} Stockwerke`] : plot ? ['Bauklasse', `bis ${ZONING[p.district]} Stockwerke`] : single ? null : open ? ['Vermietet', `${p.occupied} von ${p.units}`] : ['Einheiten', num(p.units)],
      plot ? null : ['Zustand', h('span', { tip: level === 0 ? 'Mehr weißt du erst nach einer Besichtigung.' : level === 1 ? 'Dein Eindruck vom Rundgang. Versteckte Mängel findet nur ein Gutachten.' : `${num(p.condition)} von 100 Punkten. Der Zustand bestimmt Miete, Wert und Stimmung.` }, level === 2 ? `${state} (${num(p.condition)})` : state, level ? meter(p.condition / 100, tone) : null)],
      plot ? null : ['Energie', open ? h('span.k-energy', { tip: TIPS.energy }, h('i', sel.energyLabel(p)), p.energy < 1.5 ? 'sparsam' : p.energy < 3.5 ? 'mittel' : 'schlecht') : h('span.muted', 'unbekannt')],
    ].filter(Boolean).map(([k, v]) => h('div', h('dt', k), h('dd', v)))),
    h('figure', h('figcaption', sel.styleName(p)), facade(p, { showUse: open || own })),
    p.protected || p.regulated ? h('div.k-badges', p.regulated ? h('span', { tip: TIPS.regulated }, tag('Altbau-Mietrecht', '', 'pLaw')) : null, p.protected ? h('span', { tip: TIPS.protected }, tag('Denkmalschutz', '', 'pShield')) : null) : null);
}
const estimateBlock = (st, p, ask, askLabel) => { const est = sel.estimate(st, p); return h('div.k-est', { tip: TIPS.estimate }, h('p.k-line', 'Deine Schätzung', h('span', `rund ${eurShort(est.mid)}`)), priceScale(est, ask, { askLabel })); };

/** Besichtigen und Gutachten: der Weg zu besserem Wissen. */
const surveyButton = (app, p, tip) => { const st = app.state, cost = sel.inspectionCost(st, p); return button(`Gutachten um ${eur(cost)}`, () => { if (app.act('survey', { propertyId: p.id }).ok) showFindings(); }, { small: true, kind: 'quiet', icon: 'doc', reason: st.player.cash < cost ? `Dafür fehlen dir ${eur(cost - st.player.cash)}.` : null, tip }); };
/** Holt das Ergebnis von Rundgang oder Gutachten ins Bild und hebt es kurz hervor; sonst stünde es unbemerkt weiter unten. */
function showFindings() {
  const box = document.querySelector('.panel.right .k-findings'), body = box?.closest('.body'); if (!body) return;
  body.scrollTop += box.getBoundingClientRect().top - body.getBoundingClientRect().top - 6; box.classList.add('new');
}
const findings = (...kids) => { const el = section('Was dahintersteckt', ...kids); el.classList.add('k-findings'); return el; };
function knowledge(app, p) {
  if (p.type === 'plot') return null;
  const st = app.state, hints = p.inspected === 1 ? sel.clues(p) : [], known = p.defects.filter((d) => d.known), survey = surveyButton(app, p, 'Findet jeden Mangel samt Kosten. Damit lässt sich gut verhandeln.');
  if (p.inspected === 0) return findings(h('p.muted', 'Du kennst das Haus nur von außen. Eine Besichtigung ist gratis und macht deine Schätzung genauer. Ein Gutachten findet auch versteckte Mängel.'), h('div.row.wrap', survey));
  return findings(
    p.inspected === 1 ? [hints.length ? h('ul.k-quotes', hints.map((t) => h('li', t))) : h('p.muted', `${p.condition < 35 ? 'Abgewohnt, aber keine Anzeichen für versteckte Mängel.' : 'Beim Rundgang ist nichts aufgefallen.'} Sicher weißt du es erst mit einem Gutachten.`), known.length ? defectRows(st, known) : null, h('div.row.wrap', survey)]
      : known.length ? [defectRows(st, known), h('p.muted', 'Das Gutachten liegt vor. Die Mängel sind ein gutes Argument in der Verhandlung.')] : note('Das Gutachten liegt vor: keine versteckten Mängel.', 'good'));
}
/** Besichtigen steht unten in der Fußleiste, solange man das Haus nur von außen kennt. */
const visitButton = (app, p) => (p.inspected || p.type === 'plot' ? null : button('Besichtigen', () => { if (app.act('visit', { propertyId: p.id }, { silent: true, sound: 'open' }).ok) showFindings(); }, { kind: 'quiet', icon: 'eye', tip: 'Gratis. Zeigt Zustand und erste Hinweise auf Mängel.' }));
const defectRows = (st, list) => rows([...list.map((d) => [sel.defectName(d), eur(d.cost * st.market.buildCost)]), list.length > 1 ? ['Behebung zusammen', eur(list.reduce((a, d) => a + d.cost, 0) * st.market.buildCost), { sum: true, tone: 'bad' }] : null]);

/** Schneller Blick auf lohnende Arbeiten (erst nach einem Rundgang). */
function potentialRows(st, p, title) {
  if (p.type === 'plot') return null;
  const list = potentials(st, p).slice(0, 3); if (!list.length) return null;
  return section(title, h('div.k-potential', list.map((q) => h('div', icon(WORKS[q.kind].icon), h('div.grow', h('b', q.name), h('small', q.blocked.length ? 'Geht erst, wenn das Objekt leer ist' : `${monthsLabel(q.months)} Bauzeit${q.subsidy ? ', gefördert' : ''}`)), h('dl', h('dt', 'kostet'), h('dd', eurShort(q.net)), h('dt', 'Wert'), h('dd.good', `+${eurShort(q.up)}`), q.more > 1 ? [h('dt', 'Miete'), h('dd.good', `+${eur(q.more)}`)] : null)))));
}

// ── Kaufen ──────────────────────────────────────────────────────────────────

/** Kaufrechnung: was kostet es jetzt, was bleibt pro Monat. */
function purchaseMath(st, p, price, source) {
  const q = purchasePlan(st, p, price, source), plot = p.type === 'plot';
  return section('Wenn du zu diesem Preis kaufst',
    rows([
      ['Kaufpreis', eur(price)],
      ...q.costs.map((c) => [c.name, eur(c.amount), { tip: COST_TIPS[c.key] }]),
      q.loan ? ['Gebühr für den Kredit', eur(q.loanFee)] : null,
      q.loan ? [`Kredit (${BANKS[q.offer.bankId].short})`, `−${eur(q.loan)}`, { tip: `Bis zu ${pct(q.offer.ltv, 0)} Beleihung, derzeit ${pct(q.offer.rateVar)} Zinsen variabel.` }] : null,
      ['Eigengeld nötig', eur(q.equity), { sum: true, tone: q.short > 0 ? 'bad' : '' }],
    ]),
    q.short > 0 ? h('p.bad', `Dafür fehlen dir ${eur(q.short)}. Am Konto liegen ${eur(st.player.cash)}.`) : null,
    plot ? h('p.muted', `Unbebaut kostet der Grund ${eur(q.runningCosts)} im Monat und bringt nichts ein.`) : rows([
      [p.occupied ? 'Miete derzeit' : 'Miete, sobald vermietet', eur(q.rent)],
      ['Laufende Kosten', `−${eur(q.runningCosts)}`],
      q.loan ? ['Kreditrate', `−${eur(q.payment)}`] : null,
      ['Bleibt pro Monat', signed(q.monthly), { sum: true }],
      ['Rendite nach Kosten', `${pct(q.netYield)} im Jahr`, { tip: 'Jahresmiete minus laufende Kosten, geteilt durch Kaufpreis samt Nebenkosten. Der Kredit ist hier nicht eingerechnet.' }],
    ]));
}

function listed(body, app, p, l) {
  const st = app.state, est = sel.estimate(st, p), ask = l.talk?.ask ?? l.ask, info = askInfo(ask, est), months = st.month - l.since, m = MOTIVES[l.motive], limit = sel.affordablePrice(st, p, l.private ? 'direct' : 'listing'), cut = l.firstAsk - l.ask, foe = contender(st, l);
  body.append(
    h('div.k-price', h('div', h('b', eur(ask)), h('span', h(`strong${info.tone ? '.' + info.tone : ''}`, info.text), `${eur(ask / Math.max(1, p.area))} pro m²`))),
    estimateBlock(st, p, ask),
    h('p.k-limit', icon('coin'), h('span', limit >= ask ? ['Leistbar. Samt Nebenkosten kannst du bis ', h('b', eur(limit)), ' gehen.'] : limit > 0 ? ['Derzeit kannst du samt Nebenkosten nur bis ', h('b', eur(limit)), ' gehen.'] : 'Derzeit kannst du hier nicht mithalten.')),
    h('div.k-person', avatar(l.portrait, 56, { role: 'seller', name: l.seller }), h('div.grow', h('b', l.seller), h('small', `${m.name}. ${m.text}`), h('small', [l.private ? 'Auf deine Anfrage gesprächsbereit' : months ? `Seit ${monthsDative(months)} am Markt` : 'Neu am Markt', cut > 0 ? `, Preis schon um ${eur(cut)} gesenkt` : '', '. ', l.private ? '' : [h('b', { tip: 'Je mehr Anfragen, desto eher kauft jemand vor dir.' }, heatWord(l.heat).replace(/^./, (c) => c.toUpperCase())), '.']]))),
    ...[foe ? note([h('b', `${foe.name} bietet mit. `), 'Nächsten Monat kann das Objekt weg sein.'], 'sun') : null, knowledge(app, p), purchaseMath(st, p, ask, l.private ? 'direct' : 'listing'), p.inspected ? potentialRows(st, p, 'Was würde daraus?') : null].filter(Boolean),
    h('div.k-foot', visitButton(app, p), button(l.talk?.offers.length ? 'Weiter verhandeln' : 'Verhandeln', () => app.openScene('negotiate', { listingId: l.id }), { wide: true, icon: 'people', tip: 'Du legst dich erst fest, wenn ihr euch einig seid.' })));
}

function pending(body, app, p, d) {
  const st = app.state, last = d.until <= st.month;
  body.append(
    h('div.k-price', h('div', h('b', eur(d.price)), h('span', 'vereinbart')), h('p', `Verkauf durch ${d.seller}.`)),
    estimateBlock(st, p, d.price, 'vereinbart'),
    note([h('b', last ? 'Letzter Monat. ' : `Frist bis Ende ${dateLabel(d.until)}. `), `Ohne Finanzierung platzt der Kauf${d.vadium ? `, und das Vadium von ${eur(d.vadium)} ist weg` : ' und deine Bonität sinkt'}.`, d.cashOnly ? ' Du hast Barzahlung zugesagt, ein Kredit ist hier nicht möglich.' : ''], last ? 'bad' : 'sun'),
    d.cashOnly ? h('div') : purchaseMath(st, p, d.price, d.source),
    h('div.k-foot', button('Zurücktreten', async () => { if (await app.confirm({ title: 'Vom Kauf zurücktreten?', text: d.vadium ? `Das Vadium von ${eur(d.vadium)} verfällt, und deine Bonität sinkt um 12 Punkte.` : 'Das Objekt ist weg, und deine Bonität sinkt um 4 Punkte.', ok: 'Zurücktreten', cancel: 'Kauf behalten', tone: 'danger' })) app.act('cancelDeal', { dealId: d.id }); }, { kind: 'quiet' }), button('Finanzierung klären', () => app.openScene('finance', { dealId: d.id }), { icon: 'bank' })));
}

function atAuction(body, app, p, a) {
  const st = app.state, max = sel.auctionMaxBid(st, a), wait = a.month - st.month, live = a.status === 'ready' || a.status === 'live', hurdle = auctionHurdle(st, a);
  body.append(
    h('div.k-price', h('div', h('b', 'Zwangsversteigerung')), h('p', `${a.reason}. ${live ? 'Der Termin ist jetzt.' : `Termin im ${dateLabel(a.month)}, ${wait <= 1 ? 'also nächsten Monat' : `in ${monthsDative(wait)}`}.`}`)),
    a.registered && !live ? note(`Du bist angemeldet, ${eur(a.vadium)} Vadium sind hinterlegt. Zum Termin wirst du in den Gerichtssaal gerufen.`, 'good') : '',
    hurdle && !a.registered && !live ? note(hurdle, 'sun') : '',
    rows([['Schätzwert des Gerichts', eur(a.appraisal)], ['Geringstes Gebot', eur(a.minBid), { tip: 'Hier beginnt die Versteigerung: beim halben Schätzwert.' }], ['Vadium', eur(a.vadium), { tip: TIPS.vadium }], ['Du kannst bieten bis', eur(max), { tone: max < a.minBid ? 'bad' : '', tip: 'Aus Kontostand und möglichem Kredit, Nebenkosten schon abgezogen. Maklerprovision fällt keine an.' }]]),
    estimateBlock(st, p, a.minBid, 'geringstes Gebot'),
    ...[knowledge(app, p), p.inspected ? potentialRows(st, p, 'Was würde daraus?') : null].filter(Boolean),
    a.registered && !live && p.inspected ? '' : h('div.k-foot', visitButton(app, p), live ? button('In den Gerichtssaal', () => app.openScene('auction', { auctionId: a.id }), { wide: true, icon: 'gavel' })
      : a.registered ? null : button(`Anmelden, ${eur(a.vadium)} Vadium hinterlegen`, () => app.act('registerAuction', { auctionId: a.id }), { wide: true, icon: 'gavel', reason: hurdle, tip: TIPS.vadium })));
}

/** Weder deins noch am Markt: Eigentümer und die Möglichkeit, anzufragen. */
function closed(body, app, p) {
  const st = app.state, r = st.rivals.find((x) => x.id === p.owner), wait = p.approachedAt + APPROACH_PAUSE - st.month, stressed = r?.stress > 0.6, rent = sel.potentialRent(st, p);
  const reason = st.player.level < 2 ? 'Fremde Eigentümer reden mit dir ab Stufe 2.' : p.works || p.construction ? 'Hier wird gerade gebaut. Frag nach der Fertigstellung.' : wait > 0 ? `Hier hast du erst angefragt. Wieder möglich ab ${dateLabel(p.approachedAt + APPROACH_PAUSE)}.` : null;
  body.append(
    r ? h('div.k-person', { style: { '--who': r.color } }, avatar(r.person), h('div.grow', h('b', r.name), h('small', `${r.person}. ${RIVALS[r.id].text}`), h('small', stressed ? 'Steht unter Druck und verkauft gerade eher.' : `Besitzt ${plural(sel.rivalProperties(st, r).length, 'Objekt', 'Objekte')} in der Stadt.`)))
      : h('p.k-line', 'Eigentümer', h('span', 'privat, nicht am Markt')),
    estimateBlock(st, p),
    ...[p.type === 'plot' ? null : rows([['Übliche Miete, voll vermietet', `rund ${about(rent)}`]]), knowledge(app, p),
      section('Eigentümer anfragen', reason ? h('p', reason) : null, wait > 0 && reason ? null : h('p.muted', r ? (stressed ? 'Die Chancen stehen gut: Dort wird gerade Geld gebraucht.' : 'Konkurrenten sagen meist ab. Wenn nicht, wird es teuer.') : 'Etwa jeder Zweite lässt mit sich reden. Wer nicht verkaufen wollte, verlangt aber meist 20 bis 45 % mehr als üblich. Dafür entfällt die Maklerprovision.', ` Die Anfrage kostet ${eur(APPROACH_FEE)}.`))].filter(Boolean),
    h('div.k-foot', visitButton(app, p), button('Eigentümer anfragen', () => app.act('approach', { propertyId: p.id }), { wide: true, icon: 'phone', reason, tip: `Kostet ${eur(APPROACH_FEE)} für Grundbuchauszug und Schreiben. Danach ist hier ein Jahr Ruhe.` })));
}

// ── Eigene Objekte ──────────────────────────────────────────────────────────

const service = (st, p) => sel.loanOf(st, p.id).reduce((a, l) => a + l.payment, 0), debtOf = (st, p) => sel.loanOf(st, p.id).reduce((a, l) => a + l.balance, 0);

function owned(body, app, p, redraw) {
  const st = app.state, value = sel.valueOf(st, p), rent = rentIn(st, p), costs = sel.monthlyCosts(st, p), rate = service(st, p), net = rent - costs - rate, gain = value + (p.works?.paid ?? 0) - p.basis, go = (t) => { tab = t; redraw(); };
  const waiting = p.applicants.length, offers = p.sale?.offers.length ?? 0;
  if (p.type === 'plot' && tab === 'tenants') tab = 'overview';
  body.append(
    facts(fact(signed(net), 'bleibt pro Monat', { tip: 'Miete minus laufende Kosten und Kreditraten. Baukosten sind nicht enthalten.' }), fact(eurShort(value), 'ist es wert', { tip: 'Verkehrswert heute. Beim Verkauf gehen davon Gebühren und offene Kredite ab.' }), fact(signed(Math.round(gain / 100) * 100), 'seit dem Kauf', { tip: 'Wert minus alles, was du hineingesteckt hast: Kaufpreis, Nebenkosten und Bauarbeiten. Laufende Sanierungen zählen zu ihren Kosten.' })),
    stepBanner(nextStep(app, p), go),
    tabs([['overview', 'Überblick'], p.type === 'plot' ? null : ['tenants', waiting ? `Mieter (${waiting})` : 'Mieter'], ['works', 'Bauen'], ['money', offers ? `Verkauf (${offers})` : 'Kredit & Verkauf']].filter(Boolean), tab, go, 'Bereiche'),
    h('div.k-tab', ({ overview, tenants, works, money })[tab](app, p, redraw)));
}

function overview(app, p) {
  const st = app.state, value = sel.valueOf(st, p), full = sel.monthlyRent(st, p), rent = rentIn(st, p), costs = sel.monthlyCosts(st, p), rate = service(st, p), debt = debtOf(st, p), pot = sel.potentialRent(st, p), plot = p.type === 'plot';
  return [
    section('Monat für Monat', rows([
      plot ? null : ['Miete', eur(full), { tip: pot > full + 5 ? `Voll vermietet zur üblichen Miete wären es ${eur(pot)}.` : null }],
      rentCut(p) ? ['Mietminderung wegen der Bauarbeiten', `−${eur(full - rent)}`] : null,
      ['Laufende Kosten', `−${eur(costs)}`, { tip: 'Instandhaltung, Verwaltung und Betriebskosten für leere Flächen.' }],
      rate ? ['Kreditrate', `−${eur(rate)}`] : null,
      ['Bleibt', signed(rent - costs - rate), { sum: true }],
    ])),
    section('Was drinsteckt', rows([
      ['Wert heute', eur(value)], debt ? ['Kredit offen', `−${eur(debt)}`] : null, debt ? ['Davon gehört dir', eur(value - debt), { sum: true, tone: value < debt ? 'bad' : '' }] : null,
      ['Gesamtkosten', eur(p.basis), { tip: 'Kaufpreis samt Nebenkosten, dazu alles, was du verbaut hast. Was davon die Bank bezahlt hat, steckt hier mit drin.' }],
      debt && p.basis > debt ? ['Davon aus eigener Tasche', eur(p.basis - debt), { tip: 'Gesamtkosten minus offener Kredit. Mit jeder Rate wird dein Anteil größer.' }] : null,
      plot ? null : ['Rendite auf die Gesamtkosten', `${pct(((rent - costs) * 12) / Math.max(1, p.basis))} im Jahr`, { tip: 'Miete minus laufende Kosten im Jahr, geteilt durch die Gesamtkosten. Kreditraten sind nicht abgezogen.' }],
      p.purchase ? ['Gekauft', sel.played(st, p.purchase.month) || p.purchase.costs ? dateLabel(p.purchase.month) : 'von Anfang an deins'] : null,
    ])),
    p.regulated ? note([h('b', 'Altbau-Mietrecht. '), `Mehr als ${rentM2(sel.rentCap(st, p))} pro m² darfst du hier nicht verlangen. `, p.condition < 60 ? `Ab Zustand ${p.condition < 40 ? 40 : 60} steigt die Obergrenze.` : 'Das ist bereits die beste Kategorie.']) : null,
    p.protected ? note([h('b', 'Denkmalschutz. '), 'Dämmung, Photovoltaik und Abriss sind nicht erlaubt. Die Fassade kostet um die Hälfte mehr.']) : null,
  ];
}

// ── Mieter ──

function tenants(app, p) {
  const st = app.state, single = TYPES[p.type].single, busy = p.construction || (p.works && single);
  if (p.construction) return h('p.empty', 'Hier wird gebaut. Mieter kommen nach der Fertigstellung.');
  return [
    single ? (p.tenant && p.occupied ? tenantCard(app, p) : emptyCard(app, p, busy)) : occupancy(app, p),
    rentControl(app, p), upkeepControl(app, p), p.occupied ? leaving(app, p) : null,
  ];
}

function tenantCard(app, p) {
  const st = app.state, t = p.tenant, info = sel.traitInfo(t.trait), left = t.until - st.month, usual = sel.askingRent(st, { ...p, rentLevel: 1 });
  return section('Dein Mieter',
    h('div.k-person', avatar(t.portrait, 64, { mood: p.mood, name: t.name, trait: t.trait }), h('div.grow', h('b', t.name), h('small', `${info.name}${t.job && t.job !== 'gewerblich' && t.job.toLowerCase() !== info.name.toLowerCase() ? `, ${t.job}` : ''}`), h('div.k-mood', { tip: 'Zustand, Miete, Instandhaltung und offene Mängel bestimmen die Stimmung.' }, meter(p.mood / 100, moodTone(p.mood)), h('span', moodWord(p.mood))))),
    rows([
      ['Miete', `${eur(p.rent * p.area)} (${rentM2(p.rent)} pro m²)`],
      ['Übliche Miete', `${eur(usual * p.area)} (${rentM2(usual)} pro m²)`, { tone: usual > p.rent * 1.12 ? 'good' : '', tip: 'Bestehende Verträge steigen nur einmal im Jahr mit der Inflation. Mehr ist erst bei einer Verlängerung oder Neuvermietung drin.' }],
      ['Vertrag bis', `${dateLabel(t.until)}${left <= 6 ? `, noch ${monthsLabel(Math.max(1, left))}` : ''}`],
      t.arrears ? ['Rückstand', `${plural(t.arrears, 'Monatsmiete', 'Monatsmieten')}, ${eur(t.arrears * p.rent * p.area)}`, { tone: 'bad' }] : null,
    ]));
}

function emptyCard(app, p, busy) {
  const st = app.state, n = p.applicants.length, l = letting(st, p);
  return section('Steht leer',
    h('p.muted', n ? `${plural(n, 'Person bewirbt', 'Leute bewerben')} sich. Bewerbungen gelten zwei Monate, dann suchen sie woanders.` : busy ? 'Vermieten kannst du, sobald die Handwerker fertig sind.' : p.advertised ? `Das Inserat läuft. Zu dieser Miete melden sich im Schnitt ${l.applicants < 0.8 ? 'weniger als einer' : `rund ${num(l.applicants)}`} im Monat.` : `Leerstand kostet dich ${eur(sel.monthlyCosts(st, p))} im Monat. Ein Inserat ist gratis.`),
    h('div.row.wrap', n ? button('Bewerbungen ansehen', () => app.openScene('applicants', { propertyId: p.id }), { icon: 'people' }) : null,
      p.advertised ? button('Inserat entfernen', () => app.act('advertise', { propertyId: p.id, on: false }), { kind: 'quiet', small: !!n }) : button('Mieter suchen', () => app.act('advertise', { propertyId: p.id }), { icon: 'key', reason: busy ? 'Zuerst müssen die Handwerker fertig sein.' : null })));
}

function occupancy(app, p) {
  const free = p.units - p.occupied, out = p.rent * (p.area / p.units);
  return section(`${p.occupied} von ${p.units} Einheiten vermietet`,
    h('div.k-units', { role: 'img', 'aria-label': `${p.occupied} vermietet, ${free} frei` }, p.units <= 60 ? Array.from({ length: p.units }, (_, i) => h(i < p.occupied ? 'i.on' : 'i')) : meter(p.occupied / p.units)),
    !p.occupied ? null : h('div.k-mood', { tip: 'Schlechte Stimmung vertreibt Mieter und drückt deinen Ruf.' }, meter(p.mood / 100, moodTone(p.mood)), h('span', `Stimmung: ${moodWord(p.mood)}`)),
    rows([['Durchschnittliche Miete', p.occupied ? `${rentM2(p.rent)} pro m²` : 'keine'], free ? ['Leerstand kostet', `${eur(free * (p.occupied ? out : sel.askingRent(app.state, p) * (p.area / p.units)))} Miete im Monat`, { tone: 'bad' }] : null]),
    h('p.muted', !free ? 'Alles vergeben.' : p.dontRenew ? 'Neue Mieter nimmst du derzeit nicht auf. Freie Einheiten bleiben frei.' : 'Freie Einheiten werden laufend vergeben, sobald sich jemand Passender meldet.'));
}

const chanceWord = (x) => (x < 0.25 ? 'unwahrscheinlich' : x < 0.45 ? 'möglich' : x < 0.65 ? 'wahrscheinlich' : 'fast sicher');
/** Mietniveau mit Folgen, die sich beim Ziehen sofort ändern. */
function rentControl(app, p) {
  const st = app.state, single = TYPES[p.type].single, market = sel.marketRent(st, p), cap = sel.rentCap(st, p), out = h('div');
  const show = (level) => {
    const wish = market * level, ask = Math.min(wish, cap), gap = ask / market - 1, l = letting(st, p, level), size = single ? p.area : p.area / p.units;
    out.replaceChildren(rows([
      ['Forderung', `${rentM2(ask)} pro m², ${eur(ask * size)} ${single ? 'im Monat' : 'je Einheit'}`],
      ['Gegenüber dem Markt', Math.abs(gap) < 0.005 ? 'wie üblich' : `${pct(Math.abs(gap), 0)} ${gap > 0 ? 'darüber' : 'darunter'}`],
      single ? ['Bewerbungen im Monat', l.applicants < 0.5 ? 'kaum eine' : `rund ${num(Math.max(1, l.applicants))}`, { tone: l.applicants < 0.8 ? 'bad' : '' }] : ['Eine freie Einheit steht leer', `rund ${monthsLabel(Math.round(l.months))}`, { tone: l.months > 7 ? 'bad' : '' }],
      single ? (p.occupied ? ['Mieter zieht zum Vertragsende aus', chanceWord(l.leave), { tone: l.leave > 0.55 ? 'bad' : '' }] : null) : ['Leerstand auf Dauer', `etwa ${pct(l.vacancy, 0)}`],
    ]), wish > cap * 1.005 ? h('p.k-cap', icon('pLaw'), h('span', `Der Richtwert deckelt auf ${rentM2(cap)} pro m². Weiter rechts am Regler ändert sich nichts mehr.${cap < market * 0.95 ? ' Dafür ist das Objekt für diesen Preis begehrt.' : ''}`)) : '');
  };
  const title = p.occupied && single ? 'Miete beim nächsten Vertrag' : 'Miete für neue Verträge';
  if (cap <= market * 0.8) return section(title, rows([['Forderung', `${rentM2(cap)} pro m², ${eur(cap * (single ? p.area : p.area / p.units))} ${single ? 'im Monat' : 'je Einheit'}`], ['Am freien Markt wären es', `${rentM2(market)} pro m²`]]), h('p.k-cap', icon('pLaw'), h('span', `Du verlangst immer das erlaubte Maximum, denn der Richtwert liegt weit unter dem Markt.${p.condition < 60 ? ` Mehr wird erst ab Zustand ${p.condition < 40 ? 40 : 60} erlaubt.` : ''}`)));
  const el = slider({ min: 0.8, max: 1.3, step: 0.01, value: p.rentLevel, label: 'Mietniveau', oninput: show });
  // Mit der Maus losgelassen: Fokus abgeben, sonst bliebe das Fenster beim Monatswechsel stehen. Mit der Tastatur bleibt er.
  let mouse = false;
  el.addEventListener('pointerdown', () => { mouse = true; }); el.addEventListener('keydown', () => { mouse = false; });
  el.addEventListener('change', () => { if (mouse) el.blur(); app.act('setRentLevel', { propertyId: p.id, level: Number(el.value) }); });
  show(p.rentLevel);
  return section(title, h('div.k-range', h('span', 'günstig'), el, h('span', 'teuer')), out);
}

function upkeepControl(app, p) {
  const st = app.state, cost = (u) => sel.monthlyCosts(st, { ...p, upkeep: u }), facts = { low: ['Zustand verfällt schnell, die Stimmung sinkt', 3.6], normal: ['Zustand sinkt langsam', 1.6], high: ['Hält das Haus fast in Schuss, freut die Mieter', 0.4] }[p.upkeep];
  return section('Instandhaltung', segmented([['low', 'Sparsam'], ['normal', 'Normal'], ['high', 'Sorgfältig']], p.upkeep, (upkeep) => app.act('setUpkeep', { propertyId: p.id, upkeep }), 'Instandhaltung'),
    rows([['Laufende Kosten damit', `${eur(cost(p.upkeep))} im Monat`], ...['low', 'normal', 'high'].filter((u) => u !== p.upkeep).map((u) => [{ low: 'Sparsam wären es', normal: 'Normal wären es', high: 'Sorgfältig wären es' }[u], `${eur(cost(u))} (${eurSigned(cost(u) - cost(p.upkeep))})`])]),
    h('p.muted', `${facts[0]}: rund ${String(facts[1]).replace('.', ',')} Punkte im Jahr.`));
}

/** Mieter loswerden: auslaufen lassen oder ablösen, mit ehrlicher Rechnung. */
function leaving(app, p) {
  const st = app.state, single = TYPES[p.type].single, q = sel.buyoutQuote(st, p, 1), empty = sel.valueOf(st, { ...p, occupied: 0, tenant: null }) - sel.valueOf(st, p), lost = sel.monthlyRent(st, p);
  const ask = async () => {
    const ok = await app.confirm({ title: single ? 'Ablöse anbieten?' : 'Allen Mietern Ablöse anbieten?', text: `Du zahlst ${eur(q.cost)}, dafür ${single ? 'zieht der Mieter' : `ziehen ${plural(q.units, 'Partei', 'Parteien')}`} sofort aus. Bis zur Neuvermietung fehlen dir ${eur(lost)} Miete im Monat. Dein Ruf leidet${single ? ' ein wenig' : ' deutlich'}.`, ok: 'Ablöse zahlen', tone: 'danger' });
    if (ok) app.act('buyout', { propertyId: p.id, share: 1 });
  };
  return fold(`leave-${p.id}`, single ? 'Wieder frei bekommen' : 'Haus leer bekommen', null, () => [
    toggle(single ? 'Vertrag nicht verlängern' : 'Keine neuen Mieter aufnehmen', p.dontRenew, (on) => app.act('setDontRenew', { propertyId: p.id, on }), single ? `Kostet nichts. ${p.tenant ? `Leer ab ${dateLabel(p.tenant.until)}.` : ''}` : 'Wer auszieht, wird nicht ersetzt. Dauert, kostet aber nur die Miete. Nach einer Ablöse bleibt das Haus leer, bis du das wieder ausschaltest.'),
    h('p', `Schneller geht es mit einer Ablöse: ${eur(q.cost)} für ${plural(q.units, 'Partei', 'Parteien')}.`),
    rows([['Kostet jetzt', eur(q.cost), { tone: 'bad' }], ['Miete fällt weg', `−${eur(lost)} im Monat`, { tone: 'bad' }], ['Wert in leerem Zustand', signed(empty)]]),
    p.regulated ? h('p.muted', 'Im Altbau ist die Ablöse höher, weil die Mieter mehr Rechte haben.') : null,
    button('Ablöse anbieten', ask, { small: true, kind: 'danger', reason: st.player.cash < q.cost ? `Dafür fehlen dir ${eur(q.cost - st.player.cash)}.` : null }),
  ]);
}

// ── Bauen ──

function works(app, p) {
  const st = app.state, job = p.works ?? p.construction, known = p.defects.filter((d) => d.known), out = [];
  if (job) {
    const left = Math.max(1, job.monthsTotal - job.monthsDone), rest = job.cost - job.paid;
    out.push(section(`Baustelle: ${job.name}`, meter(job.monthsDone / job.monthsTotal), h('p.k-line', `Monat ${job.monthsDone} von ${job.monthsTotal}`, h('span', job.delayed ? `${plural(job.delayed, 'Monat', 'Monate')} Verzug` : 'im Zeitplan')),
      rows([['Bezahlt', eur(job.paid)], ['Kommt noch', eur(rest)], ['Rate im Monat', eur(rest / left), { sum: true }]]), h('p.muted', 'Die Raten werden automatisch abgebucht. Achte darauf, dass genug am Konto liegt.')));
  }
  if (p.type === 'plot') {
    if (!p.construction) out.push(section('Baugrund', h('p.muted', `${num(p.footprint)} m² warten auf ein Haus. Was möglich ist, hängt von der Bauklasse des Bezirks und deiner Stufe ab.`), button('Neubau planen', () => app.openScene('build', { propertyId: p.id }), { icon: 'crane', reason: st.player.level < 4 ? 'Bauen darfst du ab Stufe 4 (Bauträger).' : p.sale ? 'Das Grundstück steht zum Verkauf.' : null })));
    return out;
  }
  if (known.length) out.push(section('Offene Mängel', defectRows(st, known), job ? null : button('Mängel beheben', () => app.openScene('works', { propertyId: p.id, kind: 'defects' }), { small: true, icon: 'wrench', reason: p.sale ? 'Das Objekt steht zum Verkauf.' : null })));
  if (p.inspected < 2) out.push(section('Versteckte Mängel', h('p.muted', 'Für dieses Haus gibt es kein Gutachten. Was darin schlummert, zeigt sich sonst von selbst, meist im falschen Moment.'), surveyButton(app, p, 'Findet jeden Mangel samt Kosten, solange die Behebung noch billig ist.')));
  if (!job) {
    const empty = !potentials(st, p).length;
    out.push(potentialRows(st, p, 'Was sich hier am ehesten lohnt'), empty ? h('p.muted', 'Derzeit bringt keine Arbeit mehr, als sie kostet.') : null, button('Sanierung planen', () => app.openScene('works', { propertyId: p.id }), { icon: 'hammer', wide: true, reason: p.sale ? 'Das Objekt steht zum Verkauf. Nimm zuerst das Inserat zurück.' : null }));
  }
  if (!['condo', 'shop'].includes(p.type)) {
    const have = [p.features.lift && 'Lift', p.features.solar && 'Photovoltaik', p.atticArea && `Dachgeschoß mit ${num(p.atticArea)} m²`].filter(Boolean), d = sel.demolishQuote(st, p);
    out.push(rows([['Schon vorhanden', have.length ? have.join(', ') : 'weder Lift noch Photovoltaik']]), fold(`demolish-${p.id}`, 'Abreißen und neu bauen', null, () => [
      rows([['Abriss kostet', eur(d.cost), { tone: 'bad' }], ['Haus ist wert', eur(sel.valueOf(st, p))], ['Grund danach wert', eur(d.plotValue)]]), h('p.muted', 'Dein Ruf sinkt um 6 Punkte. Zurück gibt es keines mehr.'),
      button('Haus abreißen', async () => { if (await app.confirm({ title: 'Wirklich abreißen?', text: `${p.address} verschwindet für immer. Kosten: ${eur(d.cost)}. Übrig bleibt Baugrund um ${eur(d.plotValue)}.`, ok: 'Abreißen', tone: 'danger' })) app.act('demolish', { propertyId: p.id }); }, { small: true, kind: 'danger', reason: d.blocked[0] ?? (st.player.cash < d.cost ? 'Für den Abriss fehlt dir das Geld.' : null) }),
      d.blocked.length ? h('p.k-reason', `Geht nicht: ${d.blocked.join(', ')}.`) : null,
    ]));
  }
  return out;
}

// ── Kredit und Verkauf ──

function money(app, p) {
  const st = app.state, loans = sel.loanOf(st, p.id), value = sel.valueOf(st, p), debt = debtOf(st, p), job = p.works ?? p.construction, q = sel.saleQuote(st, p, Math.round(value / 1000) * 1000), quick = sel.quickSalePrice(st, p), calls = callsOf(st).filter((c) => c.propertyId === p.id), sell = () => app.openScene('sell', { propertyId: p.id });
  const noSale = job ? 'Während der Bauarbeiten geht das nicht.' : null;
  return [
    calls.map((c) => note([h('b', 'Nachschuss. '), callText(c), st.player.cash < c.amount ? ` Dir fehlen ${eur(c.amount - st.player.cash)}.` : ' Das Geld liegt am Konto.'], 'bad')),
    p.sale ? section('Zum Verkauf',
      h('p.k-line', `Inseriert um ${eur(p.sale.ask)}`, h('span', `seit ${dateLabel(p.sale.since)}`)),
      p.sale.offers.length ? h('div.k-offers', [...p.sale.offers].sort((a, b) => b.price - a.price).map((o) => h('div', avatar(o.buyer, 44), h('div.grow', h('b', o.buyer), h('small', `${eur(o.price)}, ${askInfo(o.price, { mid: value, low: value * 0.98, high: value * 1.02 }).text.replace('deiner Schätzung', 'dem Wert')}`)), button('Annehmen', async () => { const r = sel.saleQuote(st, p, o.price); if (await app.confirm({ title: `Um ${eur(o.price)} verkaufen?`, text: `Nach Gebühr und Kredit bleiben dir ${eur(r.payout)}. ${r.gain >= 0 ? `Das sind ${eur(r.gain)} Gewinn` : `Das sind ${eur(-r.gain)} Verlust`} gegenüber den Gesamtkosten.`, ok: 'Verkaufen' })) app.act('acceptBuyer', { propertyId: p.id, offerId: o.id }, { sound: 'cash' }); }, { small: true })))) : h('p.muted', 'Noch kein Angebot. Je näher am Wert, desto schneller meldet sich jemand.'),
      h('div.row.wrap', button('Preis ändern', sell, { small: true, kind: 'quiet' }), button('Inserat zurücknehmen', () => app.act('unlist', { propertyId: p.id }), { small: true, kind: 'quiet' })))
      : section('Wenn du heute verkaufst', rows([
        ['Verkauf zum Wert', eur(q.price)], ['Verkaufsgebühr', `−${eur(q.fee)}`], q.debt ? ['Kredit zurückzahlen', `−${eur(q.debt)}`] : null, q.penalty ? ['Vorfälligkeit', `−${eur(q.penalty)}`, { tip: 'Wer einen Fixzinskredit früher zurückzahlt, zahlt der Bank 1 %.' }] : null,
        ['Bleibt am Konto', eur(q.payout), { sum: true, tone: q.payout < 0 ? 'bad' : '' }], ['Gewinn nach Gesamtkosten', signed(q.gain), { tip: q.taxGain > 0 ? `Am Jahresende kommt der Gewinn in die Steuer, samt bisheriger Abschreibung: ${eur(q.taxGain)}.` : 'Ein Verlust mindert am Jahresende die Steuer.' }],
      ]), h('p.muted', `Wenn es sofort sein muss, bekommst du rund ${eur(quick)}.`), button('Verkauf vorbereiten', sell, { icon: 'coin', reason: noSale })),
    section(loans.length ? 'Kredit auf diesem Objekt' : 'Kein Kredit auf diesem Objekt',
      loans.map((l) => rows([
        [BANKS[l.bankId].short, eur(l.balance), { tip: `Aufgenommen: ${eur(l.amount)} im ${dateLabel(l.start)}` }],
        ['Zinsen', `${pct(sel.loanRate(st, l))} ${l.kind === 'fix' && st.month < l.fixUntil ? `fix bis ${dateLabel(l.fixUntil)}` : 'variabel'}`],
        ['Rate', `${eur(l.payment)} im Monat${l.type === 'bullet' ? ', nur Zinsen' : ''}`], ['Restlaufzeit', monthsLabel(l.left)],
      ])),
      debt ? h('p.k-line', 'Beliehen', h('span', pct(debt / value, 0) + ' vom Wert')) : h('p.muted', 'Du kannst das Objekt beleihen und mit dem Geld das nächste kaufen.'),
      button(debt ? 'Tilgen oder aufstocken' : 'Objekt beleihen', () => app.openScene('loan', { propertyId: p.id }), { kind: 'quiet', icon: 'bank', reason: p.construction ? 'Während des Neubaus läuft die Finanzierung über den Bauplan.' : null })),
  ];
}

/** Neubau auf Baugrund: Haustyp und Höhe wählen, Ansicht zeichnen, Rechnung und Baukredit, Spatenstich. */
import { h, s, icon } from './dom.js';
import { button, note, slider } from './components.js';
import { BANKS, BUILDINGS, DISTRICTS, LOAN_FEE, ZONING } from '../sim/constants.js';
import { eur, eurShort, eurSigned, num, pct } from '../sim/format.js';
import { bankCase, clampYears, facts, field, figure, firstChoice, gone, head, keyed, lines, liveButton, loanPicker, loanTerms, redraw, sitesDue } from './scenes-deals-common.js';

let withLoan = true;

export const build = {
  width: 1160,
  render(root, app, { propertyId }, close) {
    const { state, sel } = app, p = state.properties[propertyId];
    if (p?.owner !== 'player') return gone(root, close, 'Nicht dein Grund', 'Bauen kannst du nur auf Grund, der dir gehört.');
    if (p.type !== 'plot' || p.construction) return gone(root, close, 'Hier ist kein Platz', p.construction ? 'Auf diesem Grund wird schon gebaut.' : 'Hier steht schon ein Haus. Erst nach einem Abriss kannst du neu bauen.');
    root.classList.add('deal', 'deal-build');
    const all = Object.keys(BUILDINGS), quote = (k, f) => sel.buildQuote(state, p, k, f);
    // Der Grund kostet nichts mehr, sobald gebaut wird; andere Baustellen laufen weiter
    const flow = sel.cashflow(state).total + sel.monthlyCosts(state, p);
    /** Kontoverlauf einer Bauplanung: heute nach der Anzahlung und am Tag der Eröffnung. */
    const course = (x, loan, payment) => { const deposit = Math.round(x.cost * 0.12), rate = Math.ceil((x.cost - deposit) / x.months), today = state.player.cash + loan - Math.round(loan * LOAN_FEE) - deposit; return { deposit, rate, today, end: today - (x.cost - deposit) + x.months * (flow - payment) - sitesDue(sel, state, x.months) }; };
    /** Womit sich das Projekt am ehesten ausgeht: eigenes Geld oder die Bank, die am weitesten trägt. room = was am engsten Punkt übrig bleibt, 3 % Reserve für Verzug abgezogen. */
    function funding(x) {
      const plan = (o) => { const loan = o ? o.max : 0, c = course(x, loan, o ? loanTerms(o, { amount: loan, rateKind: 'variable', years: clampYears(o, 25) }).payment : 0); return { bankId: o?.bankId ?? null, room: Math.min(c.today, c.end - x.cost * 0.03) }; };
      const offers = sel.loanOffers(state, { propertyId, purpose: 'build', price: x.cost }).filter((o) => o.approved), best = (list) => list.map(plan).reduce((a, b) => (b.room > a.room ? b : a), plan(null));
      const sane = best(offers.filter((o) => o.bankId !== 'blitz'));
      return sane.room >= 0 ? sane : { ...sane, blitz: best(offers).room >= 0 };
    }
    /** Je Typ das höchste Haus, das sich ausgeht. Geht sich keines aus, das niedrigste. */
    const plans = Object.fromEntries(all.map((k) => {
      const full = quote(k); if (full.blocked.length) return [k, { q: full, blocked: full.blocked[0] }];
      let low = null;
      for (let f = full.maxFloors; f >= Math.min(full.minFloors, full.maxFloors); f--) { const x = f === full.floors ? full : quote(k, f); low = { q: x, ...funding(x) }; if (low.room >= 0) return [k, { ...low, ok: true }]; }
      return [k, low];
    }));
    const open = all.filter((k) => !plans[k].blocked), able = open.filter((k) => plans[k].ok), worth = (min) => able.filter((k) => margin(plans[k].q) >= plans[k].q.cost * min), cost = (k) => plans[k].q.cost;
    // Vorgewählt ist das größte leistbare Projekt mit gesunder Marge, sonst das größte mit Gewinn, sonst das größte, sonst das billigste
    let key = [worth(0.12), worth(0), able].find((l) => l.length)?.sort((a, b) => cost(b) - cost(a))[0] ?? open.sort((a, b) => cost(a) - cost(b))[0] ?? 'housing', floors = plans[key].q.floors, picker = null, q = quote(key, floors), end = 0;
    /** Hat der Spieler am Kredit gedreht, bleibt seine Wahl. Sonst schlägt jede Variante ihre passende Bank vor. */
    let own = false;
    const types = h('div.deal-types', { role: 'radiogroup', 'aria-label': 'Gebäudetyp' }), view = h('div.deal-elevation'), slot = h('div'), sums = h('section'), loanBox = h('section.deal-build-loan'), feet = h('div.deal-sums'), go = liveButton(() => start(), { icon: 'crane', autofocus: true });

    function drawTypes() {
      redraw(types, all.map((k) => {
        const x = plans[k], b = BUILDINGS[k], why = x.blocked, short = !why && !x.ok, fit = why ? null : x.ok ? `Leistbar bis ${x.q.floors} Stockwerke` : x.blitz ? 'Nur mit Blitzkredit' : `Es fehlen rund ${eurShort(-x.room)}`;
        return keyed(h(`button.deal-type${short ? '.short' : ''}`, { type: 'button', role: 'radio', 'aria-checked': String(k === key), 'aria-disabled': why ? 'true' : null, tip: why ? b.text : short ? `Schon mit ${x.q.floors} Stockwerken um ${eurShort(x.q.cost)} reichen dein Konto und der höchste Baukredit einer ${x.blitz ? 'seriösen ' : ''}Bank nicht bis zur Eröffnung.` : `${x.q.floors} Stockwerke um ${eurShort(x.q.cost)}. Konto und Baukredit reichen bis zur Eröffnung, mit etwas Reserve für Verzug.`, onclick: () => { if (why) return; key = k; floors = x.q.floors; update(); } },
          h('b', b.name), h('small', why ? [icon('lock'), why] : b.text), why ? null : h(`small.deal-type-fit.${x.ok ? 'good' : 'bad'}`, icon(x.ok ? 'check' : 'warn'), fit)), k);
      }));
    }
    function drawSlider() {
      const out = h('b', `${q.floors} Stockwerke`), lowest = Math.min(q.minFloors, q.maxFloors);
      const fixed = q.maxFloors <= lowest;
      redraw(slot, field('Höhe', out, fixed ? h('small', 'Hier geht nur diese Höhe.') : h('div', keyed(slider({ min: lowest, max: q.maxFloors, step: 1, value: q.floors, label: 'Stockwerke', oninput: (v) => { floors = v; out.textContent = `${v} Stockwerke`; q = quote(key, floors); drawLoan(); drawNumbers(); } }), 'floors'), plans[key].ok && plans[key].q.floors < q.maxFloors ? h('small', `Mit Konto und Baukredit gehen sich ${plans[key].q.floors} Stockwerke aus.`) : null), `Die Bauklasse erlaubt ${DISTRICTS[p.district].in} höchstens ${ZONING[p.district]} Stockwerke.`));
    }
    function drawLoan() {
      const offers = sel.loanOffers(state, { propertyId, purpose: 'build', price: q.cost }), before = own && picker ? { ...picker.choice } : null, choice = before ?? (withLoan ? suggested(offers) : { bankId: null, amount: 0, rateKind: 'variable', years: 25 });
      const o = offers.find((x) => x.bankId === choice.bankId && x.approved);
      if (!o) choice.bankId = null; else choice.amount = Math.min(o.max, choice.wish ?? o.max);
      picker = { choice, ...loanPicker({ offers, choice, onchange: () => { own = true; withLoan = !!choice.bankId; drawNumbers(); }, cash: { label: 'Ohne Baukredit', text: 'Alles aus eigener Tasche.' }, columns: ['Bank', 'Leiht höchstens', 'Zinsen', 'Rate dafür'] }) };
      redraw(loanBox, h('h3', 'Baukredit'), picker.list, picker.controls);
    }
    /** Die günstigste Bank, außer nur eine andere trägt das Projekt bis zum Schluss. */
    function suggested(offers) {
      const c = firstChoice(offers), o = offers.find((x) => x.bankId === funding(q).bankId); if (!c.bankId || !o || o.bankId === c.bankId) return c;
      const x = course(q, c.amount, loanTerms(offers.find((y) => y.bankId === c.bankId), c).payment);
      return x.today >= 0 && x.end >= q.cost * 0.03 ? c : { ...c, bankId: o.bankId, amount: o.max, years: clampYears(o, 25) };
    }
    function drawNumbers() {
      const loan = picker.choice.bankId ? picker.choice.amount : 0, t = picker.terms(), fee = Math.round(loan * LOAN_FEE), { deposit, rate, today: start0, end: last } = course(q, loan, t.payment);
      const cash = state.player.cash, gain = margin(q), net = q.rentAfter - q.costsAfter;
      end = last;
      view.replaceChildren(elevation(p, key, q.floors, ZONING[p.district]));
      redraw(sums, h('h3', 'Rechnung'), lines([
        ['Nutzfläche', `${num(q.area)} m²`], ['Baukosten', eur(q.cost)], ['Bauzeit', `${q.months} Monate`], ['Grund heute wert', eurShort(q.valueNow)],
        ['Wert, wenn es fertig ist', eur(q.valueAfter), { tip: 'Bei heutigen Preisen, frisch gebaut und noch leer. In der Bauzeit kann sich der Markt drehen.' }],
        ['Gewinn auf dem Papier', eurSigned(gain), { sum: true, tone: gain >= 0 ? 'good' : 'bad', tip: 'Wert danach minus Baukosten minus heutiger Wert des Grundes.' }],
        ['Marge auf die Baukosten', pct(gain / q.cost), { tone: gain >= 0 ? 'good' : 'bad' }], ['Miete voll vermietet', `${eur(q.rentAfter)} im Monat`], ['Baukredit', [loan ? `${BANKS[picker.choice.bankId].short}, ${eurShort(loan)} ` : 'keiner ', keyed(button('Ändern', showLoan, { kind: 'quiet', small: true }), 'loan')]], [t.payment ? 'Bleibt nach Kosten und Rate' : 'Bleibt nach Kosten', `${eurSigned(net - t.payment)} im Monat`, { tone: net - t.payment >= 0 ? 'good' : 'bad' }],
      ]), gain / q.cost < 0.12 ? note(gain < 0 ? 'So gebaut ist das Haus weniger wert als Grund und Baukosten.' : 'Dünne Marge. Ein paar Monate Verzug oder ein Preisrutsch fressen sie auf.', 'bad') : note('Rechne mit Verzug: Jeder Zwischenfall kostet einen Monat und bis zu 3,5 % der Bausumme.'));
      feet.replaceChildren(figure('Heute fällig', eur(deposit), loan ? `davor kommen ${eurShort(loan - fee)} vom Kredit` : `Am Konto sind ${eur(cash)}`, { big: true, tone: start0 < 0 ? 'bad' : null }), figure(`Danach ${q.months} Monate lang`, eur(rate), t.payment ? `plus ${eur(t.payment)} Kreditrate` : 'im Monat an die Baufirma'),
        figure('Konto zur Eröffnung', eurShort(end), end < 0 ? 'Das Geld geht vorher aus' : 'nach heutigem Stand', { tone: end < 0 ? 'bad' : null, tip: 'Heutiger Kontostand, Kredit, laufende Einnahmen und Ausgaben minus Bauraten, auch für andere Baustellen. Verzug ist nicht eingerechnet.' }));
      go.set({ label: `${q.name} bauen`, reason: q.blocked[0] ?? (start0 < 0 ? `Für den Baubeginn fehlen dir ${eur(-start0)}.` : null), tip: end < 0 ? 'Vorsicht: Nach heutigem Stand reicht das Geld nicht bis zur Eröffnung.' : null });
    }
    function showLoan() { loanBox.scrollIntoView({ block: 'start', behavior: 'smooth' }); loanBox.querySelector('[aria-checked=true]')?.focus({ preventScroll: true }); }
    function update() { q = quote(key, floors); drawTypes(); drawSlider(); drawLoan(); drawNumbers(); }
    async function start() {
      const c = picker.choice, name = BUILDINGS[key].name, deposit = Math.round(q.cost * 0.12);
      if (!await app.confirm({ title: `${name} mit ${q.floors} Stockwerken bauen?`, text: `Heute gehen ${eur(deposit)} an die Baufirma, danach ${q.months} Monate lang ${eur(Math.ceil((q.cost - deposit) / q.months))}. ${c.bankId ? `Dafür nimmst du ${eur(c.amount)} Kredit ${bankCase(c.bankId, 'at', true)} auf.` : 'Du zahlst alles aus eigener Tasche.'}${end < 0 ? ' Nach heutigem Stand geht dir vor der Eröffnung das Geld aus.' : ''}`, ok: 'Bau beauftragen', cancel: 'Noch nicht' })) return;
      if (c.bankId && !app.act('buildLoan', { propertyId, bankId: c.bankId, amount: c.amount, rateKind: c.rateKind, years: c.years, cost: q.cost }, { silent: true }).ok) { app.toast('bad', 'Die Bank hat den Baukredit abgelehnt.'); update(); return; }
      if (app.act('build', { propertyId, building: key, floors: q.floors }, { sound: 'build' }).ok) close({ started: key });
    }
    root.append(head('Neu bauen', p, () => close(null), h('span.muted', `${facts(p)}, ${DISTRICTS[p.district].name}`)), types,
      h('div.body.deal-build-grid', h('div.deal-col', slot, view), sums, loanBox), h('footer.deal-foot', feet, h('div.deal-foot-go', go)));
    update();
  },
};
const margin = (q) => q.valueAfter - q.cost - q.valueNow;

/** Straßenansicht des geplanten Hauses mit Maßlatte und Bauklassen-Linie. */
function elevation(p, key, floors, zoning) {
  const W = 420, H = 278, ground = 262, top = Math.max(floors, Math.min(zoning, floors + 6)) + 1.6, fh = Math.min(30, (ground - 26) / top);
  const front = Math.sqrt(p.footprint), width = Math.min(250, Math.max(70, front * (fh / 3.1) * (key === 'tower' ? 0.72 : key === 'rowhouses' ? 1.25 : 1))), x = 190 - width / 2, y = ground - floors * fh;
  const r = (a, b, w, hh, fill, more = {}) => s('rect', { x: a.toFixed(1), y: b.toFixed(1), width: Math.max(0, w).toFixed(1), height: Math.max(0, hh).toFixed(1), fill, ...more });
  const g = s('g'), look = { rowhouses: ['#e9d7b8', '#c9a878'], housing: ['#f1ece1', '#c4b79c'], office: ['#9fb9cc', '#54718a'], hotel: ['#d9a88c', '#8f5a42'], tower: ['#dfe6ec', '#5d7389'] }[key];
  g.append(r(x, y, width, floors * fh, look[0]), r(x + width * 0.72, y, width * 0.28, floors * fh, look[1], { opacity: 0.28 }));
  const cols = Math.max(3, Math.round(width / Math.max(13, fh * 0.86))), cw = width / cols;
  for (let f = 0; f < floors; f++) {
    const fy = ground - (f + 1) * fh;
    if (key === 'office') { g.append(r(x + 2, fy + fh * 0.2, width - 4, fh * 0.6, '#d5e8f3'), r(x + 2 + ((f * 37) % 60) / 100 * width, fy + fh * 0.2, width * 0.12, fh * 0.6, '#f7dd94')); continue; }
    if (f === 0) { g.append(r(x, fy, width, fh, look[1]), ...Array.from({ length: cols }, (_, c) => r(x + c * cw + cw * 0.14, fy + fh * 0.22, cw * 0.72, fh * 0.62, key === 'hotel' || key === 'housing' ? '#f7dd94' : '#b9d3e2'))); continue; }
    for (let c = 0; c < cols; c++) {
      const lit = (f * 7 + c * 5) % 9 === 0, wx = x + c * cw + cw * 0.2;
      g.append(r(wx, fy + fh * 0.2, cw * 0.6, fh * (key === 'tower' ? 0.66 : 0.58), lit ? '#f7dd94' : '#a9c7d9'));
      if ((key === 'housing' || key === 'tower') && (c + f) % 2 === 0) g.append(r(wx - cw * 0.1, fy + fh * 0.74, cw * 0.8, fh * 0.13, look[1]));
    }
  }
  g.append(r(x - 3, y - 4, width + 6, 5, look[1]), key === 'rowhouses' ? s('path', { d: `M${x - 5} ${y - 3}L${x + width / 2} ${y - fh * 0.9}L${x + width + 5} ${y - 3}Z`, fill: '#a5523a' }) : r(x + width * 0.4, y - fh * 0.55, width * 0.2, fh * 0.5, look[1]));
  const limitY = ground - zoning * fh, shows = limitY > 12;
  const tree = (tx, k) => s('g', {}, r(tx - 2, ground - 22 * k, 4, 22 * k, '#7b5a3c'), s('circle', { cx: tx, cy: ground - 32 * k, r: 15 * k, fill: '#7fa65f' }), s('circle', { cx: tx - 5 * k, cy: ground - 37 * k, r: 9 * k, fill: '#93b872' }));
  // Himmel, Skyline und Straße laufen seitlich weiter, damit bei niedrigem Bild nichts abgeschnitten wird
  const px = x - 20, over = 120;
  return s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': `Ansicht: ${BUILDINGS[key].name} mit ${floors} Stockwerken` }, r(-over, 0, W + over * 2, ground, '#dcebf4'), s('path', { d: `M${-over} ${ground - 44}h${over}l30-10 22 8v-26l26-14 24 14v20l40-8 34 12v-22l30-6 28 10v14l44-12 36 10v-18l34-8 40 12h${over}V${ground}H${-over}z`, fill: '#c6d9e6' }), r(-over, ground, W + over * 2, H - ground, '#c9ccd0'), r(-over, ground, W + over * 2, 5, '#a9adb3'),
    tree(x + width + 30, 1), tree(Math.max(18, px - 34), 0.8), g,
    s('path', { d: `M${px} ${ground - 9}v9M${px} ${ground - 9}l-3 9M${px - 3} ${ground - 8}h6`, stroke: '#14203a', 'stroke-width': 2.4, 'stroke-linecap': 'round', fill: 'none' }), s('circle', { cx: px, cy: ground - 13, r: 2.6, fill: '#14203a' }),
    shows ? s('path', { d: `M10 ${limitY.toFixed(1)}H${W - 10}`, stroke: '#1f4fa3', 'stroke-width': 1.6, 'stroke-dasharray': '7 5' }) : '', s('text', { x: W - 12, y: shows ? limitY - 6 : 20, 'text-anchor': 'end', fill: '#163a7b', 'font-size': 14, class: 'deal-court-text' }, shows ? `Bauklasse: höchstens ${zoning}` : `Bauklasse erlaubt ${zoning} Stockwerke`),
    s('path', { d: `M${x + width + 58} ${y.toFixed(1)}h8m-4 0V${ground}m-4 0h8`, stroke: '#4a5876', 'stroke-width': 1.5, fill: 'none' }), s('text', { x: x + width + 72, y: (y + ground) / 2 + 5, fill: '#14203a', 'font-size': 14, class: 'deal-court-text' }, `${num(floors * 3.1)} m`));
}

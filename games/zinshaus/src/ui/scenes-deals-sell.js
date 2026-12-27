/** Verkauf (Inserat, Kaufangebote, Sofortverkauf) und Kredit am eigenen Objekt (aufstocken, tilgen). */
import { h } from './dom.js';
import { button, meter, note, segmented, slider, tag } from './components.js';
import { BANKS, LOAN_FEE, TAX_RATE } from '../sim/constants.js';
import { annuity } from '../sim/bank.js';
import { eur, eurShort, eurSigned, monthsLabel, pct, pctSigned } from '../sim/format.js';
import { LOAN_YEARS, TERMS, clampYears, facts, field, figure, firstChoice, gone, head, keyed, lines, liveButton, loanPicker, moneyField, monthsDative, niceStep, redraw, snap, stamp, until } from './scenes-deals-common.js';

/** Marktwert, wie ihn Käufer sehen: ohne Mängel, von denen noch niemand weiß. */
const marketValue = (app, p) => app.sel.valueOf(app.state, p, { known: false });

const chanceWord = (c) => (c > 0.6 ? ['sehr gut', 'good'] : c > 0.4 ? ['gut', 'good'] : c > 0.22 ? ['mittel', null] : c > 0.09 ? ['gering', 'bad'] : ['fast keine', 'bad']);
const waitWord = (c) => { const n = 1 / c; return n < 1.6 ? 'meist im ersten Monat' : n < 2.6 ? 'in etwa zwei Monaten' : n < 12 ? `in etwa ${Math.round(n)} Monaten` : 'in über einem Jahr, wenn überhaupt'; };

export const sell = {
  width: 1060,
  render(root, app, { propertyId }, close) {
    const { state, sel } = app, p = state.properties[propertyId];
    if (p?.owner !== 'player') return gone(root, close, 'Nicht mehr dein Objekt', 'Dieses Objekt gehört dir nicht oder nicht mehr.');
    if (p.works || p.construction) return gone(root, close, 'Erst fertig bauen', 'Während der Bauarbeiten kauft das niemand. Sobald die Handwerker weg sind, kannst du verkaufen.');
    root.classList.add('deal', 'deal-sell');
    // Was Käufer bieten: Marktwert, bei frisch sanierten leeren Wohnungen samt Erstbezug
    const worth = sel.saleValue(state, p), value = marketValue(app, p), step = niceStep(value), lo = snap(value * 0.8, step), hi = snap(value * 1.35, step), quick = sel.quickSalePrice(state, p), q0 = sel.saleQuote(state, p, quick);
    let ask = p.sale?.ask ?? snap(value * 1.03, step);
    const offers = h('div.deal-offers'), left = h('section'), right = h('section.deal-quick'), feel = h('div.deal-sell-feel'), go = liveButton(() => list(), { icon: 'market', autofocus: !p.sale });
    const range = slider({ min: Math.min(lo, ask), max: Math.max(hi, ask), step: 500, value: ask, label: 'Angebotspreis', oninput: (v) => setAsk(v) }), money = moneyField({ value: ask, min: 1000, max: value * 4, step, label: 'Angebotspreis in Euro', big: true, oninput: (v) => setAsk(v), onenter: () => list() });
    function setAsk(v) { ask = v; range.setValue(v); money.set(v); draw(); }
    /** Ergebniszeilen: unter null heißt drauflegen, nicht bekommen. */
    const payoutLine = (q) => [q.payout < 0 ? 'Musst du drauflegen' : 'Kommt aufs Konto', eur(Math.abs(q.payout)), { sum: true, tone: q.payout < 0 ? 'bad' : null }];
    const gainLine = (q, tip) => [q.gain < 0 ? 'Verlust gegenüber deinen Kosten' : 'Gewinn gegenüber deinen Kosten', eur(Math.abs(q.gain)), { tone: q.gain >= 0 ? 'good' : 'bad', tip }];
    const debtGap = (q) => (state.player.cash + q.payout < 0 ? 'Der Erlös deckt den Kredit nicht. Zahl zuerst einen Teil zurück.' : null);
    const taxOf = (q) => (q.taxGain ?? q.gain) * TAX_RATE, taxLine = (q) => (taxOf(q) > 0 ? ['Steuer auf den Gewinn', `bis zu ${eur(taxOf(q))}`, { tip: `${TERMS.tax} Fällig mit dem Jahresabschluss im Jänner.` }] : ['Steuer', taxOf(q) < 0 ? 'Verlust senkt sie' : 'keine', { tip: TERMS.tax }]);

    function draw() {
      const q = sel.saleQuote(state, p, ask), c = sel.saleChance(state, p, ask, worth), [word, tone] = chanceWord(c);
      redraw(feel, figure('Aussicht auf Käufer', word, `Erstes Angebot ${waitWord(c)}`, { tone, tip: 'Hängt vom Preis, von der Nachfrage im Bezirk und von der Marktlage ab. Ein eigener Hausmakler hilft.' }), figure('Gegen den Marktwert', pctSigned(ask / value - 1), `Marktwert rund ${eurShort(value)}`),
        figure('Realistische Angebote', eurShort(Math.min(ask, worth * 0.93)), ask > worth * 0.93 ? `bis ${eurShort(Math.min(ask, worth * 1.07))}` : 'mehr verlangst du nicht', { tip: `Käufer rechnen selbst. Sie bieten rund um den Marktwert, selten mehr als deinen Preis.${worth > value * 1.01 ? ' Für den Erstbezug legen sie rund 7 % drauf.' : ''}` }));
      redraw(left, h('h3', `Wenn du ${eur(ask)} bekommst`), lines([
        ['Verkaufspreis', eur(ask)], ['Makler', eur(-q.fee), { tip: TERMS.sellFee }], q.debt ? ['Kredit wird abgelöst', eur(-q.debt)] : null, q.penalty ? ['Vorzeitige Tilgung', eur(-q.penalty), { tip: 'Bei fixen Zinsen verlangt die Bank 1 % der Restschuld.' }] : null,
        payoutLine(q), gainLine(q, `Bisher hast du ${eur(p.basis)} hineingesteckt: Kaufpreis, Nebenkosten und Sanierungen.`), taxLine(q),
      ]));
      const same = p.sale && p.sale.ask === Math.round(ask);
      go.set({ label: p.sale ? `Preis auf ${eur(ask)} ändern` : `Um ${eur(ask)} inserieren`, reason: same ? 'So steht es schon im Inserat.' : null, tip: p.sale ? null : 'Solange das Inserat läuft, kannst du nicht sanieren. Zurückziehen kostet nichts.' });
    }
    function drawOffers() {
      const o = p.sale?.offers ?? [];
      redraw(offers, !p.sale ? null : o.length ? [h('h3', o.length === 1 ? 'Ein Kaufangebot' : `${o.length} Kaufangebote`), ...[...o].sort((a, b) => b.price - a.price).map((x) => { const q = sel.saleQuote(state, p, x.price); return h('div.deal-offer', h('span', h('b', x.buyer), h('small', `gilt bis ${until(x.until)}`)), h('span.deal-offer-price', h('b', eur(x.price)), h('small', x.price === p.sale.ask ? 'genau dein Preis' : `${pct(Math.abs(x.price / p.sale.ask - 1))} ${x.price < p.sale.ask ? 'unter' : 'über'} deinem Preis`)), h('span', h(`b${q.payout < 0 ? '.bad' : ''}`, eur(Math.abs(q.payout))), h('small', q.payout < 0 ? 'musst du drauflegen' : 'kommt aufs Konto')), keyed(button('Verkaufen', () => finish('acceptBuyer', { offerId: x.id }, x.price, x.buyer), { small: true, reason: debtGap(q) }), x.id)); })]
        : note(`${state.month > p.sale.since ? `Seit ${monthsDative(state.month - p.sale.since)}` : 'Seit heute'} um ${eur(p.sale.ask)} inseriert. ${state.month > p.sale.since ? 'Derzeit liegt kein Angebot am Tisch. ' : ''}Neue Angebote siehst du am Monatsanfang.`));
    }
    function drawQuick() {
      redraw(right, h('h3', 'Sofort an einen Investor'), h('p', `Zahlt ${eur(quick)}, das sind ${pct(1 - quick / value, 0)} unter dem Marktwert. Dafür ohne Warten und ohne Risiko.`), lines([['Makler', eur(-q0.fee), { tip: TERMS.sellFee }], q0.debt ? ['Kredit wird abgelöst', eur(-q0.debt)] : null, payoutLine(q0), gainLine(q0)]),
        keyed(button(`Um ${eur(quick)} sofort verkaufen`, sellNow, { kind: 'quiet', wide: true, reason: debtGap(q0) }), 'quick'));
    }
    function list() { if (app.act('listForSale', { propertyId, ask }).ok) { foot(); drawOffers(); draw(); } }
    async function sellNow() {
      if (await app.confirm({ title: `Um ${eur(quick)} verkaufen?`, text: `${p.address} gehört dir dann nicht mehr. ${q0.payout < 0 ? `Du musst ${eur(-q0.payout)} drauflegen` : `Aufs Konto kommen ${eur(q0.payout)}`}.`, ok: 'Verkaufen', cancel: 'Behalten' })) finish('quickSale', {}, quick, 'ein Investor');
    }
    function finish(name, params, price, buyer) {
      const q = sel.saleQuote(state, p, price), debt = q.debt, held = p.purchase ? state.month - p.purchase.month : 0, r = app.act(name, { propertyId, ...params }, { silent: true });
      if (!r.ok) { app.toast('bad', r.error); drawOffers(); return; }
      app.audio.play(q.gain >= 0 ? 'win' : 'cash');
      const done = () => { close({ sold: true }); app.world.burst?.(p.id, 'sell'); };
      root.classList.add('deal-sold'); root.style.setProperty('--scene-w', '640px');
      redraw(root, head('Verkauft', p, null), h('p', `${buyer[0].toUpperCase()}${buyer.slice(1)} zahlt ${eur(price)}.${debt ? ` Der Kredit über ${eur(debt)} ist abgelöst.` : ''}`),
        h('div.deal-sums', figure(q.payout < 0 ? 'Vom Konto' : 'Aufs Konto', eur(Math.abs(q.payout)), `Neuer Stand ${eur(state.player.cash)}`, { big: true }), figure(q.gain >= 0 ? 'Gewinn' : 'Verlust', eur(Math.abs(q.gain)), held ? `nach ${monthsDative(held)}` : 'noch im selben Monat', { tone: q.gain >= 0 ? 'good' : 'bad' }), stamp('Verkauft', q.gain >= 0 ? 'good' : '')),
        taxOf(q) > 0 ? h('p.muted', `Leg etwas zur Seite: Im Jänner können darauf bis zu ${eur(taxOf(q))} Steuer anfallen.`) : null, h('footer', keyed(button('Zurück zur Stadt', done), 'go')));
      root.querySelector('[data-k=go]').focus({ preventScroll: true }); app.shield();
    }
    const footer = h('footer');
    function foot() { redraw(footer, p.sale ? keyed(button('Inserat zurückziehen', () => { if (app.act('unlist', { propertyId }).ok) { foot(); drawOffers(); draw(); } }, { kind: 'quiet' }), 'unlist') : null, go); }
    root.append(head('Verkaufen', p, () => close(null), [h('span.muted', facts(p)), p.occupied && p.type === 'condo' ? tag('vermietet, das drückt den Preis', 'sun') : null]),
      h('div.body.stack', offers, h('div.deal-sell-ask', h('div.deal-sell-price', field('Dein Preis', money, range)), feel), h('div.deal-sell-cols', left, right)), footer);
    foot(); drawOffers(); drawQuick(); draw(); money.input.toggleAttribute('autofocus', !!p.sale);
  },
};

// ── Kredit am eigenen Objekt ────────────────────────────────────────────────

/** Größte Tilgung in ganzen Euro, die samt Entschädigung vom Konto geht. */
function affordable(cash, balance, fee) {
  let x = Math.floor(Math.min(cash, balance));
  if (x + fee(x) > cash) x = Math.floor(cash / 1.01) + 1;
  while (x > 0 && x + fee(x) > cash) x--;
  return Math.max(0, x);
}

let tab = 'topup';
export const loan = {
  width: 980,
  render(root, app, { propertyId, mode }, close) {
    const { state, sel } = app, p = state.properties[propertyId];
    if (p?.owner !== 'player') return gone(root, close, 'Nicht dein Objekt', 'Kredite gibt es nur auf Objekte, die dir gehören.');
    root.classList.add('deal', 'deal-loans');
    if (mode) tab = mode;
    if (tab === 'repay' && !sel.loanOf(state, p.id).length) tab = 'topup';
    const body = h('div.body.stack'), foot = h('footer.deal-foot'), top = h('div');
    const value = () => marketValue(app, p), debt = () => sel.loanOf(state, p.id).reduce((a, l) => a + l.balance, 0);
    /** Beleihung vorher und nachher als Balken. */
    const ltvBar = (after) => { const now = debt() / value(), next = after / value(); return h('div.deal-ltv', h('div.deal-pair', h('span.deal-term', { tip: TERMS.ltv }, 'Beleihung'), h('b', Math.abs(next - now) > 0.004 ? `${pct(now, 0)} → ${pct(next, 0)}` : pct(now, 0))), meter(next, next > 0.8 ? 'bad' : next < 0.6 ? 'good' : ''), h('small', `Schulden ${eur(after)} auf einen Wert von rund ${eurShort(value())}`)); };
    const seg = () => { const el = segmented([['topup', 'Kredit aufstocken'], ['repay', 'Kredit tilgen']], tab, (v) => { tab = v; draw(); }, 'Was möchtest du tun?'); [...el.children].forEach((b, i) => keyed(b, `tab-${i}`)); return el; };

    function draw() {
      const own = sel.loanOf(state, p.id);
      redraw(top, h('div.row.between.wrap', seg(), h('small', own.length ? `${own.length === 1 ? 'Ein Kredit' : `${own.length} Kredite`} auf diesem Objekt, zusammen ${eur(own.reduce((a, l) => a + l.payment, 0))} im Monat` : 'Dieses Objekt ist lastenfrei')));
      tab === 'topup' ? topup() : repay(own);
    }
    function topup() {
      const offers = sel.loanOffers(state, { propertyId, purpose: 'topup' }), choice = firstChoice(offers, { share: 0.5 }), go = liveButton(() => take(), { icon: 'bank', autofocus: true }), bar = h('div'), sums = h('div.deal-sums'), service = sel.monthlyDebtService(state), net = sel.netRent(state, p) - sel.loanOf(state, p.id).reduce((a, l) => a + l.payment, 0);
      if (!choice.bankId) { const o = offers.find((x) => x.approved); if (o) Object.assign(choice, { bankId: o.bankId, amount: snap(o.max / 2, 1000), years: clampYears(o, LOAN_YEARS) }); }
      const picker = loanPicker({ offers, choice, onchange: numbers, columns: ['Bank', 'Leiht noch', 'Zinsen', 'Rate dafür'] });
      function numbers() {
        const amount = choice.bankId ? choice.amount : 0, t = picker.terms();
        bar.replaceChildren(ltvBar(debt() + amount), t.bullet ? note(`${TERMS.bullet} Hier wären das ${eur(amount)} in ${choice.years} Jahren.`, 'sun') : '');
        sums.replaceChildren(figure('Kommt aufs Konto', eur(amount * (1 - LOAN_FEE)), `nach ${eur(amount * LOAN_FEE)} Gebühren`, { big: true, tip: TERMS.loanFee }), figure('Raten insgesamt', `${eur(service)} → ${eur(service + t.payment)}`, 'im Monat, für alle Kredite'), figure('Dieses Objekt bringt dann', eurSigned(net - t.payment), 'im Monat', { tone: net - t.payment >= 0 ? 'good' : 'bad' }));
        go.set({ label: amount ? `${eur(amount)} aufnehmen` : 'Kredit aufnehmen', reason: amount ? null : 'Keine Bank gibt dir auf dieses Objekt mehr Geld.' });
      }
      function take() { if (app.act('topUp', { propertyId, bankId: choice.bankId, amount: choice.amount, rateKind: choice.rateKind, years: choice.years }, { sound: 'cash' }).ok) close({ toppedUp: true }); }
      body.replaceChildren(top, picker.list, picker.controls, bar); foot.replaceChildren(sums, h('div.deal-foot-go', go)); numbers();
    }
    let chosen = null;
    function repay(own) {
      if (!own.some((l) => l.id === chosen)) chosen = own[0]?.id;
      const l = own.find((x) => x.id === chosen);
      if (!l) { body.replaceChildren(top, note('Auf diesem Objekt liegt kein Kredit. Es gibt nichts zu tilgen.', 'good')); foot.replaceChildren(h('div.grow'), button('Schließen', () => close(null))); return; }
      const fixed = l.kind === 'fix' && state.month < l.fixUntil, fee = (x) => (fixed ? Math.round(x * 0.01) : 0), cash = Math.max(0, state.player.cash), max = affordable(cash, l.balance, fee), whole = max >= Math.floor(l.balance), go = liveButton(() => pay(), { icon: 'check', autofocus: true }), bar = h('div'), sums = h('div.deal-sums'), step = niceStep(l.balance), rate = sel.loanRate(state, l);
      let amount = Math.min(max, snap(l.balance * 0.25, 500));
      const range = slider({ min: 0, max: Math.max(1, max), step: 100, value: amount, label: 'Tilgung', oninput: (v) => set(v >= max - 99 ? max : v) }), money = moneyField({ value: amount, max, step, label: 'Tilgung in Euro', oninput: (v) => set(v), onenter: () => pay() });
      function set(v) { amount = Math.min(max, v); range.setValue(amount); money.set(amount); numbers(); }
      function numbers() {
        const rest = l.balance - amount, payment = rest < 1 ? 0 : l.type === 'annuity' ? annuity(rest, rate, Math.max(1, l.left)) : (rest * rate) / 12, penalty = fee(amount), left = cash - amount - penalty, service = sel.monthlyDebtService(state) - l.payment + payment;
        bar.replaceChildren(ltvBar(debt() - amount), fixed ? note(`Bis ${until(l.fixUntil)} sind die Zinsen fix. Wer früher zahlt, zahlt 1 % Entschädigung${penalty ? `: ${eur(penalty)} zusätzlich, zusammen ${eur(amount + penalty)}` : ''}.${whole ? '' : ` Samt Entschädigung reicht dein Konto für höchstens ${eur(max)}.`}`, 'sun') : whole ? '' : note(`Dein Konto reicht für höchstens ${eur(max)}, offen sind ${eur(l.balance)}.`));
        sums.replaceChildren(figure('Rate dieses Kredits', rest < 1 ? 'fällt weg' : `${eur(l.payment)} → ${eur(payment)}`, `${eur(l.payment - payment)} weniger im Monat`, { big: true, tone: amount ? 'good' : null }), figure('Gesparte Zinsen', eur(amount * rate), 'im ersten Jahr'), figure('Danach am Konto', eur(left), left < service * 3 ? 'weniger als drei Monatsraten' : 'als Polster', { tone: left < service * 3 ? 'bad' : null }));
        go.set({ label: rest < 1 ? 'Kredit ganz zurückzahlen' : `${eur(amount)} tilgen`, reason: max < 100 ? 'Dafür ist kein Geld am Konto.' : amount < 1 ? 'Wähl zuerst einen Betrag.' : null });
      }
      function pay() { if (go.hasAttribute('aria-disabled')) return; if (app.act('repay', { loanId: l.id, amount }, { sound: 'cash' }).ok) { const rest = sel.loanOf(state, p.id); if (!rest.length) close({ repaid: true }); else draw(); } }
      body.replaceChildren(...[top, h('div.deal-loan-list', { role: 'radiogroup', 'aria-label': 'Kredit wählen' }, own.map((x) => keyed(h('button.deal-bank', { type: 'button', role: 'radio', 'aria-checked': String(x.id === chosen), onclick: () => { chosen = x.id; draw(); } }, h('i.deal-radio'), h('span.deal-bank-name', h('b', BANKS[x.bankId].short), h('small', `${x.type === 'bullet' ? 'endfällig' : x.kind === 'fix' && state.month < x.fixUntil ? 'fix' : 'variabel'}, noch ${monthsLabel(x.left)}`)), h('span.deal-bank-cell', eur(x.balance)), h('span.deal-bank-cell', pct(sel.loanRate(state, x), 2)), h('span.deal-bank-cell', eur(x.payment))), x.id))),
        h('div.deal-loan', field('Zurückzahlen', money, range), h('div.deal-steps', [[0.25, 'Ein Viertel'], [0.5, 'Die Hälfte'], [1, whole ? 'Alles' : 'So viel wie möglich']].map(([f, t]) => button(t, () => set(Math.min(max, f === 1 ? max : snap(l.balance * f, 100))), { kind: 'quiet', small: true, reason: max < 100 ? 'Dafür ist kein Geld am Konto.' : f < 1 && l.balance * f > max + 1 ? `So viel liegt ${fixed ? 'samt Entschädigung ' : ''}nicht am Konto.` : null })))), bar]);
      foot.replaceChildren(sums, h('div.deal-foot-go', go)); numbers();
    }
    root.append(head('Kredit', p, () => close(null), h('span.muted', facts(p))), body, foot);
    draw();
  },
};

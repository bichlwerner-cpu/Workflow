/** Kauf finanzieren: Banken vergleichen, Folgen pro Monat sehen, abschließen. Danach der Grundbuchsauszug. */
import { h } from './dom.js';
import { button, meter, note } from './components.js';
import { hash01 } from '../sim/rng.js';
import { eur, eurSigned, pct, dateLabel, monthsLabel } from '../sim/format.js';
import { TERMS, bankCase, facts, figure, firstChoice, gone, head, keyed, lines, liveButton, loanPicker, redraw, stamp, until } from './scenes-deals-common.js';

const COST_TIP = { grest: TERMS.grest, grundbuch: TERMS.grundbuch, vertrag: TERMS.vertrag, makler: TERMS.makler };

export const finance = {
  width: 1160,
  render(root, app, { dealId }, close) {
    const { state, sel } = app, deal = state.deals.find((d) => d.id === dealId);
    if (!deal) return gone(root, close, 'Dieser Kauf ist nicht mehr offen', 'Die Frist ist abgelaufen oder der Kauf wurde schon abgeschlossen.');
    const p = state.properties[deal.propertyId], base = sel.dealQuote(state, deal), offers = base.offers;
    const choice = firstChoice(offers, { enough: (o) => sel.dealQuote(state, deal, o.max).equity <= state.player.cash });
    root.classList.add('deal', 'deal-finance');
    const picker = loanPicker({ offers, choice, onchange: draw, cash: { label: 'Bar bezahlen', text: deal.cashOnly ? 'So hast du es im Gespräch zugesagt.' : 'Ohne Bank und ohne Zinsen.' }, columns: ['Bank', 'Leiht höchstens', 'Zinsen', 'Rate dafür'] });
    const month = h('section'), cost = h('section'), sums = h('div.deal-sums'), shock = h('div');
    const sign = liveButton(() => buy(), { icon: 'doc', autofocus: true });

    function numbers() {
      const loan = choice.bankId ? choice.amount : 0, q = sel.dealQuote(state, deal, loan), t = picker?.terms() ?? { payment: 0 };
      const rent = sel.monthlyRent(state, p), costs = sel.monthlyCosts(state, p), full = p.type === 'plot' ? null : sel.potentialRent(state, p) - sel.monthlyCosts(state, { ...p, occupied: p.units });
      const after = state.player.cash - q.equity, fixed = sel.monthlyDebtService(state) + t.payment + costs;
      return { loan, q, t, rent, costs, full, after, fixed, buffer: after > 0 && fixed > 0 ? after / fixed : 0, result: rent - costs - t.payment };
    }
    function draw() {
      const n = numbers(), { q, t } = n, tone = (x) => (x >= 0 ? 'good' : 'bad');
      const rentLabel = p.type === 'plot' ? null : p.occupied ? (p.units > 1 ? `Miete, ${p.occupied} von ${p.units} vermietet` : 'Miete, derzeit vermietet') : 'Miete, steht derzeit leer';
      redraw(month, h('h3', 'Jeden Monat'), lines([
        rentLabel && [rentLabel, eurSigned(n.rent)], ['Laufende Kosten', eur(-n.costs), { tip: 'Instandhaltung, Verwaltung und bei Leerstand auch die Betriebskosten.' }],
        n.loan ? [t.bullet ? 'Zinsen (endfällig)' : 'Kreditrate', eur(-t.payment), { tip: t.bullet ? TERMS.bullet : `Davon anfangs ${eur(t.interest)} Zinsen, der Rest tilgt den Kredit.` }] : null,
        ['Bleibt dir', eurSigned(n.result), { sum: true, tone: tone(n.result) }],
        n.full != null && (!p.occupied || p.occupied < p.units || n.rent < n.full * 0.9) ? ['Voll vermietet zur üblichen Miete', eurSigned(n.full - t.payment), { tone: tone(n.full - t.payment), tip: p.regulated ? TERMS.richtwert : 'Bei heutigem Zustand und heutigem Markt.' }] : null,
      ]));
      const o = picker?.offer();
      shock.replaceChildren(!n.loan ? '' : choice.rateKind === 'fix'
        ? note(`Zinsbindung: Die Rate bleibt ${Math.min(10, choice.years)} Jahre bei ${eur(t.payment)}. ${choice.years > 10 ? 'Danach gilt der Marktzins.' : ''}`)
        : (() => { const s2 = picker.terms(0.02), r2 = n.rent - n.costs - s2.payment, f2 = n.full == null ? null : n.full - s2.payment; return h(`p.note${(f2 ?? r2) < 0 ? '.bad' : ''}`, h('b', 'Wenn die Zinsen um 2 Prozentpunkte steigen: '), `Die Rate steigt auf ${eur(s2.payment)}. `, (() => { const full = f2 != null && f2 !== r2 && !p.occupied, x = full ? f2 : r2; return `${full ? 'Voll vermietet' : 'Dann'} ${x < 0 ? `zahlst du ${eur(-x)} im Monat drauf` : `bleiben dir ${eur(x)} im Monat`}.`; })()); })(),
        t.bullet && n.loan ? note(`In ${choice.years} Jahren sind ${eur(n.loan)} auf einmal fällig. Bis dahin musst du verkauft oder umgeschuldet haben.`, 'sun') : '');
      redraw(cost, h('h3', 'Was der Kauf kostet'), lines([
        ['Kaufpreis', eur(deal.price)], ...q.costs.map((c) => [`${c.name} (${pct(c.rate)})`, eur(c.amount), { tip: COST_TIP[c.key] }]),
        n.loan ? ['Kreditgebühren', eur(q.loanFee), { tip: TERMS.loanFee }] : null, ['Zusammen', eur(q.total), { sum: true }],
        n.loan ? [`Kredit ${bankCase(o.bankId, 'from')}`, eur(-n.loan)] : null, q.vadium ? ['Vadium, schon hinterlegt', eur(-q.vadium), { tip: TERMS.vadium }] : null,
        ['Zahlst du selbst', eur(q.equity), { sum: true }],
      ]));
      const months = Math.floor(n.buffer), thin = n.after >= 0 && n.buffer < 3;
      sums.replaceChildren(
        figure('Von deinem Konto', eur(q.equity), `Du hast ${eur(state.player.cash)}`, { big: true, tone: n.after < 0 ? 'bad' : null }),
        h('div.deal-figure', h('span.deal-term', { tip: 'So lange könntest du alle Raten und die Kosten dieses Objekts zahlen, wenn sonst nichts hereinkommt.' }, 'Danach am Konto'), h(`b${n.after < 0 || thin ? '.bad' : ''}`, eur(n.after)), meter(n.buffer / 6, n.after < 0 || thin ? 'bad' : 'good'), h('small', n.after < 0 ? 'Das geht sich nicht aus' : n.buffer >= 24 ? 'Polster für über zwei Jahre' : months >= 1 ? `Polster für ${monthsLabel(months)}${thin ? ', das ist knapp' : ''}` : 'Kein ganzer Monat Polster')),
        figure('Bleibt pro Monat', eurSigned(n.result), p.type !== 'plot' && !p.occupied ? `vermietet ${eurSigned(n.full - t.payment)}` : n.loan ? `Rate ${eur(t.payment)}` : 'ohne Kredit', { tone: tone(n.result) }));
      sign.set({ label: n.loan ? 'Kredit aufnehmen und kaufen' : 'Bar bezahlen und kaufen', reason: n.after < 0 ? `Dir fehlen ${eur(-n.after)}. ${offers.some((x) => x.approved) && !deal.cashOnly ? 'Nimm mehr Kredit oder wähl eine andere Bank.' : 'Verkauf etwas oder tritt zurück.'}` : null });
    }

    function buy() {
      const n = numbers(), loan = n.loan ? { bankId: choice.bankId, amount: choice.amount, rateKind: choice.rateKind, years: choice.years } : null;
      const r = app.act('closeDeal', { dealId, financing: loan }, { silent: true });
      if (!r.ok) { app.toast('bad', r.error); if (!state.deals.includes(deal)) close(null); return; }
      app.audio.play('win');
      deed(root, app, p, deal, loan, close);
    }
    async function withdraw() {
      const drop = deal.vadium ? 12 : 4;
      const yes = await app.confirm({ title: 'Vom Kauf zurücktreten?', text: `${deal.vadium ? `Dein Vadium von ${eur(deal.vadium)} ist dann verloren. ` : ''}Deine Bonität sinkt um ${drop} Punkte auf ${Math.max(0, Math.round(state.player.credit - drop))}, und das Objekt ist weg.`, ok: 'Zurücktreten', cancel: 'Weiter überlegen', tone: 'danger' });
      if (yes && app.act('cancelDeal', { dealId }).ok) close({ cancelled: true });
    }

    root.append(
      head('Kauf finanzieren', p, () => close(null), h('span.muted', `${facts(p)}. Frist: ${until(deal.until)}`)),
      h('div.body.deal-cols', h('div.deal-col', deal.cashOnly ? note('Du hast Barzahlung zugesagt. Banken sind bei diesem Kauf nicht dabei.', 'sun') : null, picker.list, picker.controls, shock), h('div.deal-col', month, cost)),
      h('footer.deal-foot', sums, h('div.deal-foot-go', sign, h('div.row', keyed(button('Später entscheiden', () => close(null), { kind: 'quiet', small: true, tip: `Der Kauf bleibt bis ${until(deal.until)} reserviert.` }), 'later'), keyed(button('Vom Kauf zurücktreten', withdraw, { kind: 'quiet', small: true }), 'withdraw')))));
    draw();
  },
};

/** Der Moment, für den man das macht: Dein Name steht im Grundbuch. */
function deed(root, app, p, deal, loan, close) {
  const { state } = app, ez = 100 + Math.floor(hash01(p.id, 3) * 1900), kg = { altstadt: '01', josefigrund: '02', bahnhof: '03', neustift: '04', donaulaende: '05', suedfeld: '06', gewerbepark: '07' }[p.district];
  const done = () => { close({ propertyId: p.id, bought: true }); if (app.panel?.name === 'market') app.closePanel(); /* sonst verdeckt der Markt Ziel und Tipp */ app.select(p.id, { focus: true }); setTimeout(() => app.world.burst?.(p.id, 'buy'), 500); };
  root.className = 'scene plate deal deal-deed'; root.style.setProperty('--scene-w', '680px');
  root.replaceChildren(
    h('div.deal-deed-paper',
      h('div.deal-deed-top', h('div', h('p', 'Bezirksgericht Marienbruck'), h('h2', 'Grundbuchsauszug')), h('p.deal-deed-ez', `Katastralgemeinde 010${kg}`, h('br'), `Einlagezahl ${ez}`)),
      h('dl.deal-deed-list',
        h('div', h('dt', 'A'), h('dd', h('b', p.address), h('span', facts(p)))),
        h('div', h('dt', 'B'), h('dd', h('span', 'Eigentum'), h('b.deal-deed-name', state.player.companyName), h('span', `Kaufvertrag ${dateLabel(state.month)}, ${eur(deal.price)}`))),
        h('div', h('dt', 'C'), h('dd', loan ? h('b', `Pfandrecht ${eur(loan.amount)}`) : h('b', 'Lastenfrei'), h('span', loan ? `für ${bankCase(loan.bankId, 'acc', true)}` : 'Keine Bank hat hier etwas mitzureden.')))),
      stamp('Eingetragen', 'good')),
    h('p.deal-deed-next', nextStep(p)),
    h('footer', keyed(button('Objekt ansehen', done, { icon: 'key' }), 'go')));
  root.querySelector('[data-k=go]').focus({ preventScroll: true }); app.shield();
}
const nextStep = (p) => (p.type === 'plot' ? 'Baugrund kostet Geld, solange nichts darauf steht. Plane als Nächstes den Neubau.' : p.occupied ? 'Die Mieterschaft bleibt, die Miete kommt ab nächstem Monat auf dein Konto.' : p.units > 1 ? 'Freie Wohnungen werden laufend vergeben. Ein besserer Zustand füllt sie schneller.' : 'Das Objekt steht leer und kostet jeden Monat. Such gleich Mieter oder saniere vorher.');

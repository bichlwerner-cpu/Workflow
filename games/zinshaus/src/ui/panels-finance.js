/** Fenster links rund ums Geld: Bank (Bonität, Kredite, Banken, Steuer) und Zahlen (Verläufe, Jahre, Rekorde). */
import { h, icon } from './dom.js';
import { sign, button, rows, meter, note, lineChart, segmented, signed } from './components.js';
import { sel } from '../sim/game.js';
import { BANKS, OVERDRAFT_RATE, TAX_RATE } from '../sim/constants.js';
import { num, dateLabel, monthsLabel } from '../sim/format.js';
import { eur, eurShort, pct, eurSigned, fact, facts, tabs, avatar, section, plural, about, callsOf, FLOWS, surplus } from './panels-kit.js';
import { painter, houseRow } from './panels-trade.js';

// ── Bank ────────────────────────────────────────────────────────────────────

let bankTab = 'credit';
export function renderBank(body, app, params) {
  if (params?.tab) { bankTab = params.tab; delete params.tab; }
  const st = app.state, n = st.player.loans.length;
  painter(body, (redraw) => [
    facts(fact(eur(st.player.cash), 'am Konto', { tone: st.player.cash < 0 ? 'bad' : '' }), fact(eurShort(sel.totalDebt(st)), 'Schulden'), fact(eur(sel.monthlyDebtService(st)), 'Raten pro Monat')),
    tabs([['credit', 'Bonität'], ['loans', n ? `Kredite (${n})` : 'Kredite'], ['banks', 'Banken'], ['tax', 'Steuer']], bankTab, (t) => { bankTab = t; redraw(); }, 'Bereiche'),
    h('div.k-tab', ({ credit, loans, banks, tax })[bankTab](app)),
  ]);
}
const creditWord = (c) => (c >= 80 ? 'ausgezeichnet' : c >= 65 ? 'sehr gut' : c >= 50 ? 'ordentlich' : c >= 35 ? 'mäßig' : 'schlecht');

function credit(app) {
  const st = app.state, pl = st.player, c = pl.credit, ltv = sel.ltv(st), service = sel.monthlyDebtService(st), limit = sel.overdraftLimit(st);
  const mark = (good, title, text) => h(`li${good === true ? '.good' : good === false ? '.bad' : ''}`, icon(good === true ? 'up' : good === false ? 'down' : 'info'), h('span', h('b', title), h('small', text)));
  return [
    section(`Bonität: ${creditWord(c)}`,
      h('div.l-credit', h('div', meter(c / 100, c < 35 ? 'bad' : c >= 65 ? 'good' : ''), h('i', { style: { left: `${BANKS.hypo.minCredit}%` } }), h('i', { style: { left: `${BANKS.adler.minCredit}%` } })), h('b', num(c)),
        h('div.marks', h('span', { style: { right: `${100 - BANKS.hypo.minCredit}%` } }, `Donau-Hypo ab ${BANKS.hypo.minCredit}`), h('span', { style: { left: `${BANKS.adler.minCredit}%` } }, `Adler ab ${BANKS.adler.minCredit}`))),
      h('p.muted', 'So sehr vertrauen dir die Banken, von 0 bis 100. Mehr Bonität heißt höhere Kredite und etwas bessere Zinsen. Sie bewegt sich jeden Monat ein Stück.')),
    section('Was sie gerade bewegt', h('ul.l-marks',
      pl.loans.length ? mark(ltv < 0.5 ? true : ltv > 0.7 ? false : null, `Beliehen zu ${pct(ltv, 0)}`, ltv < 0.5 ? 'Unter der Hälfte des Werts, das gefällt.' : ltv > 0.8 ? 'Über 80 % sind den Banken viel zu viel.' : ltv > 0.7 ? 'Ab 70 % werden die Banken vorsichtig.' : 'Unter 50 % würde sie steigen.')
        : mark(null, 'Noch kein Kredit', 'Ohne Kreditgeschichte ist bei 58 Schluss.'),
      pl.cash < 0 ? mark(false, 'Konto im Minus', 'Das kostet am meisten Vertrauen.') : service ? mark(pl.cash > service * 6 ? true : pl.cash < service ? false : null, `Polster für ${pl.cash / service > 24 ? 'über 24' : num(Math.floor(pl.cash / service))} Raten`, pl.cash > service * 6 ? 'Mehr als sechs Monatsraten auf der Seite.' : 'Ab sechs Monatsraten am Konto steigt sie.') : null,
      mark(pl.level > 1 ? true : null, `Stufe ${pl.level}`, 'Jede Stufe bringt dauerhaft mehr Vertrauen.'),
      pl.missed ? mark(false, 'Kontorahmen überschritten', `Noch ${plural(3 - pl.missed, 'Monat', 'Monate')}, dann verkauft die Bank Objekte.`) : null)),
    section('Kontorahmen', h('p.muted', `Ins Minus darfst du bis ${eur(limit)}. Das kostet ${pct(OVERDRAFT_RATE)} Zinsen, also nur für Notfälle. Wer drei Monate darüber liegt, verliert Objekte.`),
      pl.cash < 0 ? [meter(-pl.cash / limit, 'bad'), h('p.k-line', `${eur(-pl.cash)} ausgeschöpft`, h('span', `noch ${eur(Math.max(0, limit + pl.cash))}`))] : null),
  ];
}

function loans(app) {
  const st = app.state, list = [...st.player.loans].sort((a, b) => b.balance - a.balance);
  if (!list.length) return h('p.empty', 'Keine Kredite. Schulden machst du beim Kauf oder indem du ein eigenes Objekt beleihst.');
  const calls = callsOf(st), called = calls.reduce((a, c) => a + c.amount, 0), homes = new Set(calls.map((c) => c.propertyId)).size;
  const interest = sel.monthlyInterest(st), variable = list.filter((l) => !(l.kind === 'fix' && st.month < l.fixUntil)).reduce((a, l) => a + l.balance, 0);
  return [
    calls.length ? note([h('b', `Nachschuss ${eur(called)} bis Ende ${dateLabel(calls[0].month - 1)}. `), `${homes === 1 ? 'Ein Haus ist' : `${homes} Häuser sind`} weniger wert als der Kredit darauf. ${st.player.cash < called ? `Am Konto fehlen dafür ${eur(called - st.player.cash)}. Was fehlt, geht ins Minus.` : 'Das Geld liegt am Konto und wird von selbst abgebucht.'}`], 'bad') : null,
    variable ? note(`${eurShort(variable)} hängen am variablen Zins. Steigt er um einen Prozentpunkt, zahlst du rund ${about(variable * 0.01 / 12)} mehr im Monat.`) : note('Alle Zinsen sind fix. Steigende Leitzinsen treffen dich derzeit nicht.', 'good'),
    h('p.k-line', { style: { marginTop: '12px' } }, 'Davon reine Zinsen', h('span', `${eur(interest)} im Monat`)),
    list.map((l) => {
      const p = st.properties[l.propertyId], fixed = l.kind === 'fix' && st.month < l.fixUntil, penalty = fixed ? Math.round(l.balance * 0.01) : 0, need = l.balance + penalty - st.player.cash, call = calls.find((c) => c.loanId === l.id);
      return h('section.l-card',
        houseRow(app, p, h('span.l-head', sign(p.address, true)), h('b.l-price', eur(l.balance)), h('span.l-sub', BANKS[l.bankId].name), h('span.l-sub.end', `von ${eurShort(l.amount)}, noch ${monthsLabel(l.left)}`)),
        call ? h('div.l-call', icon('warn'), h('p', h('b', `Nachschuss ${eur(call.amount)}`), ` wird mit dem Monatswechsel auf ${dateLabel(call.month)} abgebucht.`), button('Jetzt tilgen', () => app.act('repay', { loanId: l.id, amount: call.amount }, { sound: 'cash' }), { small: true, kind: 'danger', reason: st.player.cash < call.amount + (fixed ? Math.round(call.amount * 0.01) : 0) ? `Dafür fehlen dir ${eur(Math.max(1, call.amount + (fixed ? Math.round(call.amount * 0.01) : 0) - st.player.cash))}.` : null, tip: fixed ? 'Bei Fixzins kostet freiwilliges Tilgen 1 % extra. Die Abbuchung durch die Bank nicht.' : 'Senkt auch gleich die Rate.' })) : null,
        h('div', { tip: `${pct(1 - l.balance / l.amount, 0)} schon getilgt` }, meter(1 - l.balance / l.amount, 'good')),
        rows([
          ['Rate', `${eur(l.payment)} im Monat${l.type === 'bullet' ? ', nur Zinsen' : ''}`],
          ['Zinssatz', `${pct(sel.loanRate(st, l))} ${fixed ? `fix bis ${dateLabel(l.fixUntil)}` : 'variabel'}`],
          l.type === 'bullet' ? ['Am Ende fällig', eur(l.balance), { tone: 'bad', tip: 'Endfällig: Bis dahin zahlst du nur Zinsen, dann die ganze Summe auf einmal.' }] : null,
        ]),
        h('div.row.wrap', button('Tilgen oder aufstocken', () => app.openScene('loan', { propertyId: p.id }), { small: true, kind: 'quiet' }),
          button('Ganz zurückzahlen', async () => { if (await app.confirm({ title: 'Kredit ganz zurückzahlen?', text: `${eur(l.balance)} gehen vom Konto${penalty ? `, dazu ${eur(penalty)} Vorfälligkeit (1 % beim Fixzins)` : ''}. Danach sparst du ${eur(l.payment)} Rate im Monat.`, ok: 'Zurückzahlen' })) app.act('repay', { loanId: l.id, amount: l.balance }, { sound: 'cash' }); }, { small: true, kind: 'quiet', reason: need > 0 ? `Dafür fehlen dir ${eur(need)}.` : null })));
    }),
  ];
}

/** Wofür die Banken gerade Geld geben: das gewählte Inserat, sonst die beste Aufstockung im Bestand. */
function lending(app) {
  const st = app.state, p = st.properties[app.selected], l = p && sel.listingFor(st, p.id), d = p && sel.dealFor(st, p.id);
  if (p && p.owner !== 'player' && (l || d)) { const price = d?.price ?? l.talk?.ask ?? l.ask; return { text: ['Für ', h('b', p.address), ` um ${eur(price)}:`], offers: sel.loanOffers(st, { propertyId: p.id, price }), what: 'würde bis zu' }; }
  const free = (q) => sel.valueOf(st, q) - sel.loanOf(st, q.id).reduce((a, x) => a + x.balance, 0), own = sel.playerProperties(st).filter((q) => !q.construction).sort((a, b) => free(b) - free(a)).slice(0, 8);
  if (!own.length) return { text: ['Ohne eigenes Objekt gibt es keine Sicherheit. Wähle ein Inserat in der Stadt, dann rechnen die Banken es durch.'], offers: sel.loanOffers(st, { propertyId: Object.keys(st.properties)[0], purpose: 'topup' }).map((o) => ({ ...o, unknown: true })) };
  const sets = own.map((q) => ({ q, offers: sel.loanOffers(st, { propertyId: q.id, purpose: 'topup' }) }));
  const offers = sets[0].offers.map((o, i) => sets.map((x) => ({ ...x.offers[i], address: x.q.address, id: x.q.id })).sort((a, b) => b.max - a.max)[0]);
  return { text: ['Als Aufstockung auf dein jeweils bestes Objekt. Für einen Kauf wähle ein Inserat in der Stadt.'], offers };
}
function banks(app) {
  const st = app.state, { text, offers } = lending(app);
  return [
    h('p.k-line', { style: { marginTop: '16px' } }, 'Leitzins derzeit', h('span', pct(st.market.rate))),
    h('p.muted', { style: { marginTop: '8px' } }, text),
    offers.map((o) => {
      const b = BANKS[o.bankId];
      return h('section.l-card',
        h('div.k-person', avatar(b.person, 60), h('div.grow', h('b', b.name), h('small', `${b.person}. ${b.text}`))),
        o.approved && !o.unknown ? h('p.l-lend', h('span', 'Gibt dir bis zu'), h('b', eur(o.max)), o.address ? h('small', `auf ${o.address}`) : null) : h('p.l-lend.no', icon(o.reasons.length ? 'lock' : 'info'), h('span', o.reasons[0] ?? 'Braucht ein Objekt als Sicherheit')),
        rows([
          ['Zinsen', `${pct(o.rateVar)} variabel, ${pct(o.rateFix)} fix`],
          ['Beleiht bis', `${pct(o.ltv, 0)} vom Wert`, { tip: 'So viel vom Wert finanziert die Bank. Den Rest und die Nebenkosten bringst du selbst auf.' }],
          ['Laufzeit', `${b.years[0]} bis ${b.years[1]} Jahre${b.kind === 'bullet' ? ', endfällig' : ''}`],
        ]),
        o.approved && o.id ? button('Objekt beleihen', () => app.openScene('loan', { propertyId: o.id }), { small: true, kind: 'quiet' }) : null);
    }),
  ];
}

function tax(app) {
  const st = app.state, y = st.player.year, profit = sel.taxableProfit(st), due = sel.taxDue(st), loss = st.player.lossCarry, team = !!st.player.team.tax, line = (name, v) => (Math.abs(v ?? 0) > 0.5 ? [name, signed(v)] : null), named = (y.rent ?? 0) + (y.costs ?? 0) + (y.interest ?? 0) + (y.team ?? 0) + st.player.yearGain;
  return [
    section('Steuer für heuer', h('div.l-big', h('b', eur(due)), h('span', due ? 'Stand heute. Abgebucht wird im Jänner.' : 'Stand heute fällt nichts an.')),
      rows([line('Mieten', y.rent), line('Laufende Kosten', y.costs), line('Kreditzinsen', y.interest), line('Team', y.team), line('Gewinn aus Verkäufen', st.player.yearGain), line('Abschreibung und Sonstiges', profit - named), ['Gewinn heuer', signed(profit), { sum: true }], loss ? ['Verlust aus Vorjahren', `−${eur(loss)}`, { tip: 'Wird mit künftigen Gewinnen verrechnet, bevor Steuer anfällt.' }] : null])),
    h('p.muted', { style: { marginTop: '12px' } }, `Steuer: ${pct(TAX_RATE, 0)} vom Gewinn deiner Firma. Zinsen, laufende Kosten und die Abschreibung der Gebäude mindern ihn, Tilgung und Umbauten nicht.`),
    team ? note('Deine Steuerberatung drückt die Last um ein Fünftel.', 'good') : due > 13_200 * st.market.cpi / 0.2 ? note([`Eine Steuerberatung würde dir heuer rund ${about(due * 0.2)} sparen. `, h('button.link', { type: 'button', onclick: () => app.openPanel('team') }, 'Zum Team')], 'sun') : null,
  ];
}

// ── Zahlen ──────────────────────────────────────────────────────────────────

const stats = { metric: 'netWorth', span: 60 };
const METRICS = { netWorth: ['Eigenkapital', '#1f4fa3', 'Konto plus Immobilien minus Schulden.'], cash: ['Konto', '#1f7d66', 'Kontostand am Monatsende.'], debt: ['Schulden', '#b93a2b', 'Alle offenen Kredite zusammen.'], rent: ['Mieten', '#1f4fa3', 'Eingegangene Mieten pro Monat.'] };
/** Letzter Monat: oben, was jeden Monat kommt (der Überschuss), darunter alles Einmalige samt dem, was der Spieler selbst gebucht hat. */
function monthFlows(st) {
  const { lastFlow: f, lastActions: a } = st.player, lump = -(f.principal ?? 0) > 2 * (sel.monthlyDebtService(st) + 500), steady = ['rent', 'salary', 'costs', 'interest', 'team', ...(lump ? [] : ['principal'])], once = new Map(); // lump: ein Kredit ist auf einmal fällig geworden
  const add = (name, x = 0) => once.set(name, (once.get(name) ?? 0) + x);
  for (const [k, x] of Object.entries(f)) if (!steady.includes(k)) add(k === 'principal' ? 'Kredite zurückgezahlt' : FLOWS[k], x);
  for (const [k, x] of Object.entries(a)) add({ principal: 'Kredite zurückgezahlt', team: 'Abfertigung' }[k] ?? FLOWS[k], x);
  const tidy = (list) => list.filter(([, x]) => Math.abs(x) >= 1).sort((x, y) => y[1] - x[1]), total = (list) => list.reduce((s, [, x]) => s + x, 0);
  const regular = tidy(steady.map((k) => [FLOWS[k], f[k] ?? 0])), extra = tidy([...once]);
  return { regular, extra, surplus: total(regular), sum: total(regular) + total(extra), top: Math.max(1, ...[...regular, ...extra].map(([, x]) => Math.abs(x))) };
}

export function renderStats(body, app) {
  const st = app.state, pl = st.player;
  painter(body, (redraw) => {
    const hist = pl.history.slice(-stats.span - 1), [name, color, text] = METRICS[stats.metric], first = hist[0], last = hist.at(-1), change = last[stats.metric] - first[stats.metric];
    const flows = monthFlows(st), s = pl.stats, now = surplus(st), bar = ([label, v]) => h('div', h('span', label), h('i', h(`em${v < 0 ? '.neg' : ''}`, { style: { width: `${Math.max(1.5, (Math.abs(v) / flows.top) * 100)}%` } })), h('b', signed(v))), total = (label, v) => h('div.sum', h('span', label), h('i'), h('b', signed(v)));
    return [
      facts(fact(eurShort(sel.netWorth(st)), 'Eigenkapital'), fact(eurShort(sel.totalDebt(st)), 'Schulden'), fact(signed(Math.round(now.total)), 'Überschuss pro Monat', { tip: `${now.lines.slice(0, -1).map(([name, x]) => `${name} ${x}`).join(', ')}. ${now.text}`, sub: now.sites >= 0.5 ? `dazu Baustellen −${eurShort(now.sites)}` : null })),
      h('div.l-tools', { style: { marginTop: '16px' } }, segmented(Object.entries(METRICS).map(([k, m]) => [k, m[0]]), stats.metric, (v) => { stats.metric = v; redraw(); }, 'Kennzahl')),
      h('div.l-chart', lineChart({ series: [{ name, color, values: hist.map((x) => x[stats.metric]) }], labels: hist.map((x) => dateLabel(x.m)), height: 190, zero: stats.metric !== 'netWorth' })),
      h('div.k-line', { style: { alignItems: 'center' } }, segmented([[12, '1 Jahr'], [60, '5 Jahre'], [600, 'Alles']], stats.span, (v) => { stats.span = v; redraw(); }, 'Zeitraum'), hist.length > 1 ? h('span', eurSigned(change)) : null),
      h('p.muted', { style: { marginTop: '6px' } }, text),
      section(st.month ? `Monatsabschluss ${dateLabel(st.month)}` : 'Monatsabschluss', flows.regular.length + flows.extra.length ? h('div.l-flows', flows.regular.map(bar), total('Überschuss', flows.surplus), flows.extra.map(bar), flows.extra.length ? total('Veränderung am Konto', flows.sum) : null) : h('p.muted', 'Nach dem ersten Monat siehst du hier, woher das Geld kommt und wohin es geht.')),
      pl.years.length ? section('Jahr für Jahr', h('div.l-years', h('div.head', ['Jahr', 'Gewinn', 'Steuer', 'Eigenkapital', 'Zuwachs'].map((x) => h('span', x))), [...pl.years].reverse().slice(0, 12).map((y) => h('div', h('b', y.year), h('span', eurShort(y.profit)), h('span', eurShort(y.tax)), h('span', eurShort(y.netWorth)), h(`span.${y.growth >= 0 ? 'good' : 'bad'}`, eurShort(y.growth)))))) : null,
      section('Bisher geschafft', rows([
        ['Gekauft und verkauft', `${s.bought} und ${s.sold}`], ['Mietverträge', num(s.leases)], ['Sanierungen und Neubauten', `${s.works} und ${s.built}`], ['In Umbauten gesteckt', eur(s.invested)],
        s.bestDeal > 0 ? ['Bester Kauf', `${eur(s.bestDeal)} unter Wert`] : null, s.bestFlip > 0 ? ['Bester Verkauf', signed(s.bestFlip)] : null, s.sold ? ['Verkaufsgewinne gesamt', signed(s.saleGain)] : null, s.auctions ? ['Ersteigert', num(s.auctions)] : null, ['Ruf bei Mietern', `${num(pl.reputation)} von 100`, { tip: 'Folgt der Stimmung deiner Mieter. Guter Ruf bringt mehr Bewerbungen und offenere Eigentümer.' }],
      ])),
    ];
  });
}

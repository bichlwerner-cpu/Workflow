/** Bank: Buchungen, Kreditangebote, Raten, Überziehung, Steuer. */
import { BANKS, BUILDINGS, LOAN_FEE, DIFFICULTY, OVERDRAFT_RATE, BUY_COSTS, TAX_RATE, AFA_RATE, ZONING } from './constants.js';
import { clamp } from './rng.js';
import { valueOf, siteValue, netRent, potentialRent, monthlyCosts, monthlyRent, buildableArea, fitOut } from './property.js';
import { notify } from './news.js';
import { eur } from './format.js';

/** Bucht auf das Firmenkonto. Einziger Weg, auf dem sich player.cash ändert. Kategorien: rent, salary, costs, interest, principal, team, works, purchase, sale, loan, tax, event, fee, overdraft.
 *  Im Jahresfeld wandern Nebenkosten von Kauf und Verkauf aus fee nach acquire: Sie gehören zum Objekt, nicht zum laufenden Aufwand. */
export function book(state, category, amount, propertyId = null) {
  const pl = state.player;
  pl.cash += amount;
  pl.flow[category] = (pl.flow[category] ?? 0) + amount;
  pl.year[category] = (pl.year[category] ?? 0) + amount;
  if (propertyId) { const p = state.properties[propertyId]; if (p && (category === 'rent' || category === 'costs' || category === 'works')) p.total = (p.total ?? 0) + amount; }
}

/** Nebenkosten eines Kaufs oder Verkaufs (schon über fee gebucht) im Jahr als Anschaffung ausweisen. */
export function capitalize(state, amount) { const y = state.player.year; y.fee = (y.fee ?? 0) + amount; y.acquire = (y.acquire ?? 0) - amount; }

export const playerProperties = (state) => Object.values(state.properties).filter((p) => p.owner === 'player');
export const loanOf = (state, propertyId) => state.player.loans.filter((l) => l.propertyId === propertyId);
export const debtOn = (state, propertyId) => loanOf(state, propertyId).reduce((a, l) => a + l.balance, 0);
export const totalDebt = (state) => state.player.loans.reduce((a, l) => a + l.balance, 0);
/** Wert des Bestands nach heutigem Wissensstand (unentdeckte Mängel zählen nicht mit). */
export const assetValue = (state) => playerProperties(state).reduce((a, p) => a + valueOf(state, p, { known: false }), 0);
/** Eigenkapital. Laufende Sanierungen stehen zu Kosten in der Bilanz, hinterlegte Vadien bleiben dein Geld. */
export const netWorth = (state) => state.player.cash + assetValue(state) - totalDebt(state)
  + playerProperties(state).reduce((a, p) => a + (p.works?.paid ?? 0), 0)
  + state.deals.reduce((a, d) => a + (d.vadium ?? 0), 0) + state.auctions.reduce((a, x) => a + (x.registered && x.status !== 'done' ? x.vadium : 0), 0);
/** Kontorahmen. Wer länger als ein halbes Jahr durchgehend im Minus steht, dem kürzt ihn die Bank (player.cut, siehe checkSolvency). */
export const overdraftLimit = (state) => Math.round((15_000 + assetValue(state) * 0.035) * (state.player.cut ? 0.4 : 1) / 1000) * 1000;

export const annuity = (amount, rate, months) => (rate <= 0 ? amount / months : (amount * (rate / 12)) / (1 - Math.pow(1 + rate / 12, -months)));
export const loanRate = (state, l) => (l.kind === 'fix' && state.month < l.fixUntil ? l.rate : Math.max(0.005, state.market.rate + l.margin));
export const monthlyInterest = (state) => state.player.loans.reduce((a, l) => a + (l.balance * loanRate(state, l)) / 12, 0);
export const monthlyDebtService = (state) => state.player.loans.reduce((a, l) => a + l.payment, 0);
export const portfolioNetRent = (state) => playerProperties(state).reduce((a, p) => a + netRent(state, p), 0);

/** Kaufnebenkosten als Liste. source: listing | auction | direct */
export function buyingCosts(state, price, source = 'listing') {
  return BUY_COSTS.filter((c) => c.key !== 'makler' || (source === 'listing' && !state.player.team.broker)).map((c) => ({ ...c, amount: Math.round(price * c.rate) }));
}
export const buyingCostRate = (state, source) => buyingCosts(state, 1e6, source).reduce((a, c) => a + c.amount, 0) / 1e6;

/** Erwarteter Nettoertrag eines Objekts aus Bankensicht. */
function bankableRent(state, p) {
  if (p.type === 'plot' || p.construction) return -monthlyCosts(state, p);
  const filled = monthlyRent(state, p), pot = potentialRent(state, p);
  return Math.max(filled, pot * 0.8) - monthlyCosts(state, { ...p, occupied: p.units });
}

/** Baukosten, die eine Bank auf diesem Grund höchstens anerkennt: das größte erlaubte Projekt samt Reserve. */
function plausibleBuildCost(state, p) {
  if (p.construction) return p.construction.cost;
  if (p.type !== 'plot') return 0;
  return Math.max(0, ...Object.values(BUILDINGS).filter((b) => state.player.level >= b.level && ZONING[p.district] >= b.floors[0])
    .map((b) => buildableArea(p, Math.min(b.floors[1], ZONING[p.district])) * b.cost * fitOut(state, p.district) * state.market.buildCost * 1.2));
}

/** Beleihungsgrad einer Bank: Blitzkredit24 fragt nichts, alle anderen schauen auf Konjunktur und Bonität. */
const ltvOf = (state, bankId) => clamp(BANKS[bankId].ltv + (bankId === 'blitz' ? 0 : (state.market.phase === 'crisis' ? -0.06 : state.market.phase === 'boom' ? 0.02 : 0) + (state.player.credit - 60) * 0.0012), 0.4, 0.95);
/** Was die Bank bei einem Baukredit belehnt: die Baukosten und den halben Grund. */
const buildBase = (cost, ground) => cost * 0.95 + ground * 0.5;
/** Um wie viel die offenen Baukredite größer sind, als es dieses Projekt rechtfertigt. Ein paar Prozent Spielraum für Preise, die sich seit der Zusage bewegt haben. */
export function excessBuildLoan(state, p, cost) {
  const loans = loanOf(state, p.id).filter((l) => l.purpose === 'build');
  if (!loans.length) return 0;
  const ltv = Math.max(...loans.map((l) => Math.min(0.95, Math.max(ltvOf(state, l.bankId), BANKS[l.bankId].ltv) + 0.02)));
  const over = debtOn(state, p.id) - buildBase(cost * 1.05, valueOf(state, p, { known: false })) * ltv;
  return over < 1000 ? 0 : Math.ceil(Math.min(over, loans.reduce((a, l) => a + l.balance, 0)));
}

/**
 * Angebote aller Banken für ein Objekt.
 * purpose: 'purchase' (price nötig) | 'topup' (Nachbeleihung eines eigenen Objekts) | 'build' (Neubau: price = Baukosten)
 */
export function loanOffers(state, { propertyId, price = 0, purpose = 'purchase' }) {
  const p = state.properties[propertyId], pl = state.player, diff = DIFFICULTY[state.difficulty], build = purpose === 'build';
  const appraisal = valueOf(state, p, { known: false }) - (build && p.construction ? siteValue(p.construction) : 0);
  const own = purpose === 'purchase' ? 0 : debtOn(state, propertyId);
  if (build) price = Math.min(price, plausibleBuildCost(state, p));
  const existing = playerProperties(state).filter((q) => q.id !== propertyId).reduce((a, q) => a + Math.max(0, bankableRent(state, q)), 0);
  const income = existing + Math.max(0, bankableRent(state, p)) + pl.salary * 0.55 + Math.max(0, pl.cash) * 0.0012;
  const interestNow = pl.loans.reduce((a, l) => a + (l.balance * loanRate(state, l)) / 12, 0);
  return Object.entries(BANKS).map(([bankId, b]) => {
    const reasons = [], blitz = bankId === 'blitz';
    const ltv = ltvOf(state, bankId);
    const margin = b.margin + diff.rateAdd - (blitz ? 0 : (pl.credit - 50) * 0.00005);
    const rateVar = Math.max(0.008, state.market.rate + margin);
    const rateFix = Math.max(0.012, state.market.rate * 0.55 + 0.026 * 0.45 + margin + b.fixAdd);
    if (pl.level < b.minLevel) reasons.push(`Ab Stufe ${b.minLevel}`);
    if (pl.credit < b.minCredit) reasons.push(`Bonität mindestens ${b.minCredit} (du: ${Math.round(pl.credit)})`);
    if (pl.missed > 1 && !blitz) reasons.push('Offene Ratenrückstände');
    if (build && b.kind === 'bullet') reasons.push('Finanziert keine Baustellen');
    const base = purpose === 'purchase' ? Math.min(price, appraisal * 1.02) : build ? buildBase(price, appraisal) : appraisal;
    const byValue = base * ltv - own;
    const service = build ? Infinity : ((income / b.icr - interestNow) * 12) / Math.max(0.03, rateVar);
    let max = Math.floor(Math.max(0, Math.min(byValue, service)) / 1000) * 1000;
    if (max < Math.max(5000, b.minLoan) && !reasons.length) reasons.push(service < byValue ? 'Mieteinnahmen decken die Zinsen nicht' : b.minLoan > max && b.minLoan ? 'Kreditsumme zu klein für diese Bank' : 'Zu wenig Beleihungswert');
    if (reasons.length) max = 0;
    return { bankId, name: b.name, max, ltv, rateVar, rateFix, margin, kind: b.kind, years: b.years, limitedBy: service < byValue ? 'rent' : 'value', reasons, approved: max > 0 };
  });
}

/** Prüft einen Kreditwunsch gegen die Angebote. Liefert { offer } oder { error }. */
export function checkLoan(offers, { bankId, amount }) {
  const offer = offers.find((o) => o.bankId === bankId);
  if (!offer?.approved) return { error: offer?.reasons[0] ?? 'Diese Bank lehnt ab.' };
  if (!(amount >= 5000)) return { error: 'Unter 5.000 Euro vergibt niemand einen Hypothekarkredit.' };
  if (amount > offer.max) return { error: 'So viel gibt dir die Bank nicht.' };
  return { offer };
}

export function createLoan(state, { bankId, amount, propertyId, rateKind = 'variable', years, purpose }, offer) {
  const b = BANKS[bankId], months = Math.round(clamp(Number(years) || b.years[1], ...b.years) * 12);
  const rate = rateKind === 'fix' ? offer.rateFix : offer.rateVar;
  amount = Math.round(amount);
  const loan = {
    id: `K${++state.serial}`, bankId, propertyId, amount, balance: amount, margin: offer.margin, kind: rateKind === 'fix' ? 'fix' : 'variable', rate, type: b.kind,
    months, left: months, start: state.month, fixUntil: rateKind === 'fix' ? state.month + Math.min(120, months) : 0,
    payment: b.kind === 'bullet' ? (amount * rate) / 12 : annuity(amount, rate, months),
  };
  if (purpose === 'build') loan.purpose = purpose;
  state.player.loans.push(loan);
  book(state, 'loan', amount);
  book(state, 'fee', -Math.round(amount * LOAN_FEE));
  return loan;
}

/** Vorfälligkeit bei Fixzins: 1 % (gesetzliches Höchstmaß). */
export const prepayPenalty = (state, loan, amount = loan.balance) => (loan.kind === 'fix' && state.month < loan.fixUntil ? Math.round(amount * 0.01) : 0);

export function repayLoan(state, loan, amount, { free = false } = {}) {
  amount = Math.min(amount, loan.balance);
  const penalty = free ? 0 : prepayPenalty(state, loan, amount);
  book(state, 'principal', -amount);
  if (penalty) book(state, 'fee', -penalty);
  loan.balance -= amount;
  if (loan.balance < 1) state.player.loans = state.player.loans.filter((l) => l !== loan);
  else if (loan.type === 'annuity') loan.payment = annuity(loan.balance, loanRate(state, loan), Math.max(1, loan.left));
  return penalty;
}

export function stepLoans(state) {
  const pl = state.player;
  for (const l of [...pl.loans]) {
    // Baukredite sind zweckgebunden: Wer nach zwei Monaten nicht baut, zahlt zurück
    const site = state.properties[l.propertyId];
    if (l.purpose === 'build' && site?.type === 'plot' && !site.construction && state.month - l.start >= 2) {
      notify(state, 'bad', `Kein Baubeginn in ${site.address}: Die Bank stellt den Baukredit fällig.`, l.propertyId);
      repayLoan(state, l, l.balance);
      continue;
    }
    const rate = loanRate(state, l), interest = (l.balance * rate) / 12;
    book(state, 'interest', -interest);
    l.rate = rate;
    if (l.type === 'annuity') {
      if (l.kind === 'variable' || state.month >= l.fixUntil) l.payment = annuity(l.balance, rate, Math.max(1, l.left));
      const principal = Math.min(l.balance, Math.max(0, l.payment - interest));
      book(state, 'principal', -principal);
      l.balance -= principal;
    } else l.payment = interest;
    l.left--;
    if (l.balance < 1) { pl.loans = pl.loans.filter((x) => x !== l); notify(state, 'good', 'Ein Kredit ist vollständig zurückgezahlt.', l.propertyId); }
    else if (l.left <= 0) {
      if (l.type === 'bullet' && pl.cash < l.balance) { l.left = 12; l.margin += 0.015; pl.credit = clamp(pl.credit - 10, 0, 100); notify(state, 'bad', 'Endfälliger Kredit nicht gedeckt. Die Bank verlängert um ein Jahr, zu schlechteren Zinsen.', l.propertyId); }
      else { book(state, 'principal', -l.balance); pl.loans = pl.loans.filter((x) => x !== l); notify(state, 'info', 'Endfälliger Kredit wurde zurückgezahlt.', l.propertyId); }
    } else if (l.type === 'bullet' && l.left === 12) notify(state, 'info', `In einem Jahr wird ein endfälliger Kredit über ${eur(l.balance)} fällig.`, l.propertyId);
  }
  stepCalls(state);
  if (pl.cash < 0) book(state, 'overdraft', (pl.cash * OVERDRAFT_RATE) / 12);
  // Bonität: pünktlich zahlen, Puffer halten, nicht überhebeln
  const debt = totalDebt(state), assets = assetValue(state), ltv = assets ? debt / assets : 0;
  const service = monthlyDebtService(state);
  let target = 62 + (pl.level - 1) * 4 + (ltv < 0.5 ? 10 : ltv > 0.8 ? -22 : ltv > 0.7 ? -8 : 0) + (pl.cash > service * 6 ? 10 : pl.cash < service ? -12 : 0) + (pl.cash < 0 ? -25 : 0);
  if (!pl.loans.length) target = Math.min(target, 58);
  pl.credit = clamp(pl.credit + (target - pl.credit) * 0.06, 0, 100);
}

/** Fehlende Deckung auf einem Haus aus Sicht der Bank dieses Kredits. covered: was andere Kredite am selben Haus vorher schon hereinholen. */
const callGap = (state, l, covered = 0) => debtOn(state, l.propertyId) - covered - valueOf(state, state.properties[l.propertyId], { known: false }) * BANKS[l.bankId].call;
const callSum = (gap, l) => Math.ceil((gap + l.balance * 0.05) / 100) * 100;
/** Was bei Fälligkeit wirklich abgebucht wird: höchstens das Angekündigte, weniger, wenn du inzwischen getilgt hast. */
const callAmount = (state, l, covered = 0) => { const gap = callGap(state, l, covered); return gap > 0 ? Math.min(l.call.amount, l.balance, callSum(gap, l)) : 0; };
/** Offene Forderungen auf einem Haus in der Reihenfolge, in der abgebucht wird. Die Lücke gibt es nur einmal: Was der eine Kredit holt, verlangt der nächste nicht mehr. month: nächste Abbuchung. */
function callPlan(state, propertyId, month) {
  let covered = 0;
  return loanOf(state, propertyId).filter((l) => l.call).map((l) => ({ l, month: Math.max(l.call.due, month) })).sort((a, b) => a.month - b.month)
    .map((x) => { const amount = callAmount(state, x.l, covered); covered += amount; return { ...x, amount }; });
}
/** Offene Nachschussforderungen, die nächste zuerst. month: Fälligkeit. */
export const openCalls = (state) => [...new Set(state.player.loans.filter((l) => l.call && state.properties[l.propertyId]).map((l) => l.propertyId))].flatMap((id) => callPlan(state, id, state.month + 1))
  .map(({ l, month, amount }) => ({ loanId: l.id, propertyId: l.propertyId, bank: BANKS[l.bankId].short, amount: Math.round(amount), month }))
  .filter((c) => c.amount > 0).sort((a, b) => a.month - b.month);

/** Nachschusspflicht: Ist ein Haus weniger wert als der Kredit darauf, will die Bank Geld sehen. Ankündigung, dann zwei Monate Frist. */
function stepCalls(state) {
  for (const l of [...state.player.loans]) {
    const p = state.properties[l.propertyId], bank = BANKS[l.bankId];
    if (!p || p.construction || p.works) continue;
    if (l.call && state.month >= l.call.due) {
      const amount = callAmount(state, l);
      if (amount > 0) { repayLoan(state, l, amount, { free: true }); notify(state, 'bad', `Nachschuss an ${bank.short}: ${eur(amount)} vom Konto abgebucht.`, p.id); }
      else notify(state, 'good', `${bank.short} verzichtet auf den Nachschuss für ${p.address}. Die Deckung passt wieder.`, p.id);
      l.call = null; l.calledAt = state.month;
      continue;
    }
    const plan = callPlan(state, p.id, state.month);
    if (!l.call) {
      const gap = callGap(state, l, plan.reduce((a, x) => a + x.amount, 0));
      if (gap <= l.balance * 0.02 || state.month - l.calledAt < 6) continue;
      l.call = { due: state.month + 2, amount: Math.min(callSum(gap, l), Math.ceil(l.balance)) };
      notify(state, 'bad', `${bank.short} hat ${p.address} neu bewertet: Der Kredit ist nicht mehr gedeckt. In zwei Monaten werden ${eur(l.call.amount)} Nachschuss fällig.`, p.id);
    } else if (l.call.due - state.month === 1) {
      const { amount } = plan.find((x) => x.l === l), total = plan.reduce((a, x) => a + (x.month <= l.call.due ? x.amount : 0), 0);
      if (amount > 0 && state.player.cash < total) notify(state, 'bad', `Nächsten Monat holt sich ${bank.short} ${eur(amount)} Nachschuss für ${p.address}. ${state.player.cash < amount ? 'So viel' : 'Für alle Forderungen auf dem Haus zusammen genug'} liegt nicht am Konto.`, p.id);
    }
  }
}

/** Abschreibung läuft monatlich mit; was abgeschrieben ist, erhöht später den steuerlichen Verkaufsgewinn. */
export function stepDepreciation(state) {
  for (const p of playerProperties(state)) {
    if (p.type === 'plot' || p.construction) continue;
    const part = Math.min(p.basis * 0.75 * AFA_RATE / 12, p.basis * 0.75 - p.depreciated);
    if (part > 0) { p.depreciated += part; state.player.yearAfa += part; }
  }
}

/** Steuerbarer Gewinn des laufenden Jahres (vereinfacht). Gehalt ist schon versteuert, Bau und Kauf werden abgeschrieben. */
export function taxableProfit(state) {
  const y = state.player.year;
  return (y.rent ?? 0) + (y.costs ?? 0) + (y.interest ?? 0) + (y.team ?? 0) + (y.event ?? 0) + (y.fee ?? 0) + (y.overdraft ?? 0) + state.player.yearGain - state.player.yearAfa;
}
export function taxDue(state) {
  const profit = taxableProfit(state) - state.player.lossCarry;
  return profit > 0 ? Math.round(profit * TAX_RATE * (state.player.team.tax ? 0.8 : 1)) : 0;
}

/** Bank: Buchungen, Kreditangebote, Raten, Überziehung. */
import { BANKS, LOAN_FEE, DIFFICULTY, OVERDRAFT_RATE, BUY_COSTS, TAX_RATE, AFA_RATE } from './constants.js';
import { clamp } from './rng.js';
import { valueOf, netRent, potentialRent, monthlyCosts, monthlyRent } from './property.js';
import { notify } from './news.js';

/** Bucht auf das Firmenkonto. Kategorien: rent, salary, costs, interest, principal, team, works, purchase, sale, loan, tax, event, fee, overdraft */
export function book(state, category, amount, propertyId = null) {
  const pl = state.player;
  pl.cash += amount;
  pl.flow[category] = (pl.flow[category] ?? 0) + amount;
  pl.year[category] = (pl.year[category] ?? 0) + amount;
  if (propertyId) { const p = state.properties[propertyId]; if (p && (category === 'rent' || category === 'costs' || category === 'works')) p.total = (p.total ?? 0) + amount; }
}

export const playerProperties = (state) => Object.values(state.properties).filter((p) => p.owner === 'player');
export const loanOf = (state, propertyId) => state.player.loans.filter((l) => l.propertyId === propertyId);
export const totalDebt = (state) => state.player.loans.reduce((a, l) => a + l.balance, 0);
export const assetValue = (state) => playerProperties(state).reduce((a, p) => a + valueOf(state, p), 0);
export const netWorth = (state) => state.player.cash + assetValue(state) - totalDebt(state) + state.deals.reduce((a, d) => a + (d.vadium ?? 0), 0) + state.auctions.reduce((a, x) => a + (x.registered && x.status !== 'done' ? x.vadium : 0), 0);
export const overdraftLimit = (state) => Math.round((15_000 + assetValue(state) * 0.035) / 1000) * 1000;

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

/**
 * Angebote aller Banken für ein Objekt.
 * purpose: 'purchase' (price nötig) | 'topup' (Nachbeleihung eines eigenen Objekts) | 'build' (Neubau: price = Baukosten)
 */
export function loanOffers(state, { propertyId, price = 0, purpose = 'purchase' }) {
  const p = state.properties[propertyId], pl = state.player, diff = DIFFICULTY[state.difficulty];
  const appraisal = valueOf(state, p, { known: p.inspected === 2 || p.owner === 'player' });
  const own = loanOf(state, propertyId).reduce((a, l) => a + l.balance, 0);
  const existing = playerProperties(state).filter((q) => q.id !== propertyId).reduce((a, q) => a + Math.max(0, bankableRent(state, q)), 0);
  const income = existing + Math.max(0, bankableRent(state, p)) + pl.salary * 0.55 + Math.max(0, pl.cash) * 0.0012;
  const interestNow = state.player.loans.filter((l) => purpose !== 'topup' || l.propertyId !== propertyId).reduce((a, l) => a + (l.balance * loanRate(state, l)) / 12, 0);
  return Object.entries(BANKS).map(([bankId, b]) => {
    const reasons = [];
    const crisis = state.market.phase === 'crisis' ? -0.06 : state.market.phase === 'boom' ? 0.02 : 0;
    const ltv = clamp(b.ltv + (bankId === 'blitz' ? 0 : crisis + (pl.credit - 60) * 0.0012), 0.4, 0.95);
    const margin = b.margin + diff.rateAdd - (pl.credit - 50) * 0.00005 * (bankId === 'blitz' ? 0 : 1);
    const rateVar = Math.max(0.008, state.market.rate + margin);
    const rateFix = Math.max(0.012, state.market.rate * 0.55 + 0.026 * 0.45 + margin + b.fixAdd);
    if (pl.level < b.minLevel) reasons.push(`Ab Stufe ${b.minLevel}`);
    if (pl.credit < b.minCredit) reasons.push(`Bonität mindestens ${b.minCredit} (du: ${Math.round(pl.credit)})`);
    if (pl.missed > 1 && bankId !== 'blitz') reasons.push('Offene Ratenrückstände');
    const base = purpose === 'purchase' ? Math.min(price, appraisal * 1.02) : purpose === 'build' ? price * 0.95 + valueOf(state, p) * 0.5 : appraisal;
    const byValue = base * ltv - (purpose === 'topup' || purpose === 'build' ? own : 0);
    const service = purpose === 'build' ? Infinity : ((income / b.icr - interestNow) * 12) / Math.max(0.03, rateVar);
    let max = Math.floor(Math.max(0, Math.min(byValue, service)) / 1000) * 1000;
    if (max < Math.max(5000, b.minLoan)) { if (!reasons.length) reasons.push(service < byValue ? 'Mieteinnahmen decken die Zinsen nicht' : b.minLoan > max && b.minLoan ? 'Kreditsumme zu klein für diese Bank' : 'Zu wenig Beleihungswert'); max = 0; }
    if (reasons.length) max = 0;
    return { bankId, name: b.name, max, ltv, rateVar, rateFix, margin, kind: b.kind, years: b.years, limitedBy: service < byValue ? 'rent' : 'value', reasons, approved: max > 0 };
  });
}

export function createLoan(state, { bankId, amount, propertyId, rateKind = 'variable', years }, offer) {
  const b = BANKS[bankId], months = Math.round((years ?? b.years[1]) * 12);
  const rate = rateKind === 'fix' ? offer.rateFix : offer.rateVar;
  const loan = {
    id: `K${++state.serial}`, bankId, propertyId, amount, balance: amount, margin: offer.margin, kind: rateKind, rate, type: b.kind,
    months, left: months, start: state.month, fixUntil: rateKind === 'fix' ? state.month + Math.min(120, months) : 0,
    payment: b.kind === 'bullet' ? (amount * rate) / 12 : annuity(amount, rate, months),
  };
  state.player.loans.push(loan);
  book(state, 'loan', amount);
  book(state, 'fee', -Math.round(amount * LOAN_FEE));
  return loan;
}

export function repayLoan(state, loan, amount) {
  amount = Math.min(amount, loan.balance);
  const penalty = loan.kind === 'fix' && state.month < loan.fixUntil ? Math.round(amount * 0.01) : 0;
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
    const rate = loanRate(state, l), interest = (l.balance * rate) / 12;
    if (l.type === 'annuity') {
      if (l.kind === 'variable' || state.month >= l.fixUntil) { l.rate = rate; l.payment = annuity(l.balance, rate, Math.max(1, l.left)); }
      const principal = Math.min(l.balance, Math.max(0, l.payment - interest));
      book(state, 'interest', -interest); book(state, 'principal', -principal);
      l.balance -= principal;
    } else {
      l.rate = rate; l.payment = interest;
      book(state, 'interest', -interest);
    }
    l.left--;
    if (l.balance < 1) { pl.loans = pl.loans.filter((x) => x !== l); notify(state, 'good', 'Ein Kredit ist vollständig zurückgezahlt.', l.propertyId); }
    else if (l.left <= 0) {
      if (l.type === 'bullet' && pl.cash < l.balance) { l.left = 12; l.margin += 0.015; pl.credit = clamp(pl.credit - 10, 0, 100); notify(state, 'bad', 'Endfälliger Kredit nicht gedeckt. Die Bank verlängert um ein Jahr, zu schlechteren Zinsen.', l.propertyId); }
      else { book(state, 'principal', -l.balance); pl.loans = pl.loans.filter((x) => x !== l); notify(state, 'info', 'Endfälliger Kredit wurde zurückgezahlt.', l.propertyId); }
    }
  }
  if (pl.cash < 0) book(state, 'overdraft', (pl.cash * OVERDRAFT_RATE) / 12);
  // Bonität: pünktlich zahlen, Puffer halten, nicht überhebeln
  const debt = totalDebt(state), assets = assetValue(state), ltv = assets ? debt / assets : 0;
  const service = monthlyDebtService(state);
  let target = 62 + (pl.level - 1) * 4 + (ltv < 0.5 ? 10 : ltv > 0.8 ? -22 : ltv > 0.7 ? -8 : 0) + (pl.cash > service * 6 ? 10 : pl.cash < service ? -12 : 0) + (pl.cash < 0 ? -25 : 0);
  if (!pl.loans.length) target = Math.min(target, 58);
  pl.credit = clamp(pl.credit + (target - pl.credit) * 0.06, 0, 100);
}

/** Steuerbarer Gewinn des laufenden Jahres (vereinfacht). */
export function taxableProfit(state) {
  const y = state.player.year, basis = playerProperties(state).reduce((a, p) => a + (p.type === 'plot' ? 0 : p.basis * 0.75), 0);
  const elapsed = (state.month % 12) + 1;
  return (y.rent ?? 0) + (y.costs ?? 0) + (y.interest ?? 0) + (y.team ?? 0) + (y.event ?? 0) + (y.fee ?? 0) + (y.overdraft ?? 0) + state.player.yearGain - (basis * AFA_RATE * elapsed) / 12;
}
export function taxDue(state) {
  const profit = taxableProfit(state) - state.player.lossCarry;
  return profit > 0 ? Math.round(profit * TAX_RATE * (state.player.team.tax ? 0.8 : 1)) : 0;
}

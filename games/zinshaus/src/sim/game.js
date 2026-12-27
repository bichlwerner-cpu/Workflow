/**
 * Spielkern-Fassade. Die Oberfläche benutzt nur diese Datei:
 *   newGame(options) → state          (reines JSON)
 *   advanceMonth(state) → report      (ein Monat Simulation)
 *   act.<name>(state, params) → { ok, error?, text?, … }
 *   sel.<name>(state, …) → abgeleitete Daten für die Anzeige
 *   serialize(state) / deserialize(text)
 */
import { createCityPlan } from './cityplan.js';
import { LEVELS, SCENARIOS, DIFFICULTY, TEAM, TYPES, BANKS, RIVALS, PROJECTS, DISTRICTS, WORKS, BUILDINGS, CONTRACTORS, START_YEAR } from './constants.js';
import { clamp, int, range } from './rng.js';
import * as prop from './property.js';
import * as market from './market.js';
import * as bank from './bank.js';
import * as deals from './deals.js';
import * as works from './works.js';
import * as tenants from './tenants.js';
import * as rivals from './rivals.js';
import * as events from './events.js';
import * as goals from './goals.js';
import { addNews, notify, flavourNews } from './news.js';
import { eur } from './format.js';

export const plan = createCityPlan();
export const SAVE_VERSION = 1;
/** Es geht im April los (Monate zählen ab Jänner START_YEAR = 0). */
const START_MONTH = 3;

export function newGame({ seed = (Date.now() ^ 0x5f3759df) >>> 0, scenario = 'inheritance', difficulty = 'normal', companyName = 'Neue Hausverwaltung GmbH' } = {}) {
  const sc = SCENARIOS[scenario], diff = DIFFICULTY[difficulty];
  const state = {
    version: SAVE_VERSION, seed, rng: seed >>> 0, serial: 100, scenario, difficulty, month: START_MONTH, begun: START_MONTH,
    properties: {}, listings: [], auctions: [], deals: [], rivals: [], news: [], notices: [], watch: [],
    events: { active: [], queue: [], last: {}, log: [] }, goals: { done: {}, set: goals.GOAL_SET }, flags: {}, over: null,
    player: {
      companyName, cash: Math.round(sc.cash * diff.cash), salary: sc.salary, reputation: 50, credit: 55, level: sc.level ?? 1, missed: 0, loans: [], team: {},
      flow: {}, lastFlow: {}, lastActions: {}, year: { fee: 0 }, yearGain: 0, yearAfa: 0, lossCarry: 0, history: [], years: [],
      stats: { bought: 0, sold: 0, works: 0, built: 0, leases: 0, visits: 0, haggled: 0, auctions: 0, haggled5: 0, courts: 0, solid: 0, hired: 0, refinanced: 0, invested: 0, saleGain: 0, bestFlip: 0, bestDeal: 0 },
    },
  };
  state.market = market.createMarket(state, sc.phase);
  for (const h of plan.houses) state.properties[h.id] = prop.createProperty(state, h);
  // Startwohnungen
  const starters = Object.values(state.properties).filter((p) => p.type === 'condo' && (scenario === 'ratecrisis' ? p.area < 80 && p.condition > 45 && ['bahnhof', 'suedfeld', 'josefigrund'].includes(p.district) : p.district === 'bahnhof' && p.area < 56));
  for (let i = 0; i < sc.starter; i++) {
    const p = starters.splice(int(state, 0, starters.length - 1), 1)[0];
    Object.assign(p, { owner: 'player', inspected: 2, defects: [], occupied: 0, tenant: null });
    if (scenario === 'inheritance') Object.assign(p, { condition: 36, area: 44, energy: 5 });
    const v = Math.round(prop.valueOf(state, p));
    p.purchase = { month: START_MONTH, price: v, costs: 0 }; p.basis = v;
    if (sc.debt) {
      const o = bank.loanOffers(state, { propertyId: p.id, price: v }).find((x) => x.bankId === 'sparverein');
      const amount = Math.round(v * sc.debt);
      state.player.loans.push({ id: `K${++state.serial}`, bankId: 'sparverein', propertyId: p.id, amount, balance: amount, margin: 0.015, kind: 'variable', rate: o.rateVar, type: 'annuity', months: 360, left: 340, start: START_MONTH, fixUntil: 0, payment: bank.annuity(amount, o.rateVar, 340) });
      if (i < 2) Object.assign(p, { occupied: 1, rent: +(prop.rentCeiling(state, p) * 0.94).toFixed(2), tenant: { name: i ? 'Sandra Eder' : 'Familie Kern', trait: i ? 'late' : 'quiet', job: 'im Haus seit dem Kauf', reliability: i ? 0.86 : 0.99, mood: 62, arrears: 0, since: START_MONTH, until: START_MONTH + 14 + i * 11, wear: 1, stay: 1, portrait: 7717 * (i + 1) } });
    }
  }
  rivals.createRivals(state);
  market.fillListings(state);
  addNews(state, ['Neue Adresse im Firmenbuch', `${companyName} nimmt die Geschäfte auf. Die Konkurrenz hat es noch nicht bemerkt.`, 'neutral']);
  state.player.history.push(snapshot(state));
  return attach(state);
}

function snapshot(state) {
  const f = state.player.lastFlow, rent = Math.round(f.rent ?? 0);
  return { m: state.month, cash: Math.round(state.player.cash), netWorth: Math.round(bank.netWorth(state)), debt: Math.round(bank.totalDebt(state)), assets: Math.round(bank.assetValue(state)), rent, surplus: Math.round(rent + (f.costs ?? 0) - bank.monthlyDebtService(state)) };
}

/** Ein Monat. Reihenfolge ist Absicht: Markt → Bau → Mieter → Kredite → Personal → Handel → Ereignisse. */
export function advanceMonth(state) {
  if (state.over) return { month: state.month, over: state.over, news: [], notices: [], finished: [], liveAuctions: [], goals: [] };
  const pl = state.player;
  state.fresh = { news: [], notices: [] };
  state.month++;
  pl.lastActions = pl.flow; pl.flow = {}; // was der Spieler seit dem letzten Monat selbst gebucht hat
  market.stepMarket(state);
  const finished = works.stepWorks(state);
  for (const p of Object.values(state.properties)) {
    const d = prop.ageProperty(state, p);
    if (d) notify(state, 'bad', `Böse Überraschung: ${p.address}. ${prop.defectName(d)}, Kosten rund ${eur(d.cost)}.`, p.id);
  }
  tenants.stepTenants(state);
  if (pl.salary) bank.book(state, 'salary', pl.salary);
  bank.stepLoans(state);
  bank.stepDepreciation(state);
  for (const key of Object.keys(pl.team)) bank.book(state, 'team', -teamCost(state, key));
  rivals.stepRivals(state);
  market.stepListings(state);
  deals.stepSales(state);
  deals.stepDeals(state);
  const liveAuctions = deals.stepAuctions(state);
  events.stepEvents(state);
  flavourNews(state);
  if (state.month % 12 === 0) yearEnd(state);
  checkSolvency(state);
  const levelUp = checkLevel(state);
  const reached = goals.checkGoals(state);
  const flow = { ...pl.flow };
  pl.lastFlow = flow;
  pl.history.push(snapshot(state));
  if (pl.history.length > 601) pl.history.shift();
  pl.flow = {};
  const report = { month: state.month, flow, actions: pl.lastActions, news: state.fresh.news, notices: state.fresh.notices, finished, liveAuctions, levelUp, goals: reached, yearReport: state.month % 12 === 0 ? pl.years.at(-1) : null, over: state.over };
  delete state.fresh;
  return report;
}

function yearEnd(state) {
  const pl = state.player, profit = Math.round(bank.taxableProfit(state)), tax = bank.taxDue(state);
  if (profit < 0) pl.lossCarry += -profit; else pl.lossCarry = Math.max(0, pl.lossCarry - profit);
  if (tax) bank.book(state, 'tax', -tax);
  const prev = pl.history.at(-12) ?? pl.history[0];
  pl.years.push({ year: START_YEAR + state.month / 12 - 1, profit, tax, flows: { ...pl.year }, gain: Math.round(pl.yearGain), netWorth: Math.round(bank.netWorth(state)), growth: Math.round(bank.netWorth(state) - (prev?.netWorth ?? 0)), objects: bank.playerProperties(state).length });
  pl.year = { fee: 0 }; pl.yearGain = 0; pl.yearAfa = 0;
  if (tax) notify(state, 'info', `Steuer für das Vorjahr: ${eur(tax)}`);
}

function checkSolvency(state) {
  const pl = state.player;
  if (pl.cash >= 0) { pl.missed = 0; pl.red = 0; pl.cut = false; return; }
  pl.red = (pl.red ?? 0) + 1;
  const limit = bank.overdraftLimit(state);
  if (pl.cash >= -limit) {
    if (pl.missed > 0) pl.missed--;
    // Gekürzt wird erst nach der Prüfung und nie, solange eine Frist läuft: Ab nächstem Monat gilt der kleinere Rahmen
    else if (pl.red > 6 && !pl.cut) { pl.cut = true; notify(state, 'bad', `Seit einem halben Jahr im Minus: Die Bank kürzt deinen Kontorahmen auf ${eur(bank.overdraftLimit(state))}. Das gilt ab nächstem Monat.`); }
    if (!(state.flags.redSince > state.month - 4)) { state.flags.redSince = state.month; notify(state, 'bad', `Dein Konto ist im Minus. Die Bank duldet bis zu ${eur(limit)}, das kostet 9,9 % Zinsen.`); }
    return;
  }
  pl.missed++;
  pl.credit = clamp(pl.credit - 12, 0, 100);
  if (pl.missed < 3) { notify(state, 'bad', `Kontorahmen überschritten. Noch ${3 - pl.missed} Monat${pl.missed === 2 ? '' : 'e'}, dann ${bank.playerProperties(state).length ? 'verwertet die Bank' : 'ist Schluss'}.`); return; }
  // Notverkauf, bis das Konto ausgeglichen ist. Was nach Gebühr und Kredit nichts übrig lässt, hilft niemandem
  const list = bank.playerProperties(state).map((p) => { const value = Math.max(1, prop.valueOf(state, p, { known: false })), price = forcedPrice(state, p), q = deals.saleQuote(state, p, price); return { p, price, payout: q.payout, loss: value + (p.works?.paid ?? 0) - q.debt - q.payout }; }).filter((x) => x.payout > 0);
  let forced = 0;
  for (const { p, price } of forcedChoice(list, -pl.cash)) {
    if (!deals.sellProperty(state, p, price, 'private', { forced: true }).ok) continue;
    forced++; notify(state, 'bad', `Notverkauf durch die Bank: ${p.address} um ${eur(price)}.`, p.id);
  }
  if (pl.cash < -limit) state.over = { type: 'bankrupt', month: state.month, netWorth: Math.round(bank.netWorth(state)), forced };
  else pl.missed = 0;
}
/** Welche Häuser weg müssen, damit need hereinkommt: die Auswahl mit dem kleinsten Verlust. Ein einzelnes Haus geht vor, solange es nicht um die Hälfte mehr kostet als mehrere kleine. Reicht nichts, gehen alle. */
function forcedChoice(list, need) {
  const cost = (set) => set.reduce((a, x) => a + x.loss, 0), sum = (set) => set.reduce((a, x) => a + x.payout, 0), small = [...list].sort((a, b) => a.loss - b.loss);
  const collect = (order) => { let set = []; for (const x of order) if (sum(set) < need) set.push(x); for (const x of [...set].sort((a, b) => b.loss - a.loss)) if (sum(set) - x.payout >= need) set = set.filter((y) => y !== x); return set; };
  const several = [small, [...list].sort((a, b) => a.loss / a.payout - b.loss / b.payout)].map(collect).reduce((a, b) => (cost(b) < cost(a) ? b : a)), one = small.find((x) => x.payout >= need);
  return one && one.loss <= cost(several) * 1.5 ? [one] : several;
}
/** Was die Bank im Notverkauf erzielt: vier Fünftel des Werts, in der Krise weniger. Steckt mehr Kredit im Haus, verhandelt sie besser, es ist dann ihr Geld. */
function forcedPrice(state, p) {
  const value = Math.max(1, prop.valueOf(state, p, { known: false })), q = deals.saleQuote(state, p, value);
  const cover = (q.debt + q.penalty) / (value - q.fee);
  return Math.round(value * clamp(cover + 0.08, ['crisis', 'cooling'].includes(state.market.phase) ? 0.72 : 0.8, 0.86) / 1000) * 1000;
}

function checkLevel(state) {
  const worth = bank.netWorth(state);
  let up = null;
  while (state.player.level < 7 && worth >= LEVELS[state.player.level].worth) {
    state.player.level++;
    up = LEVELS[state.player.level - 1];
    notify(state, 'good', `Stufe ${up.n}: ${up.name}. Neu: ${up.unlock}.`);
  }
  if (up?.n === 7) state.flags.won = state.month;
  return up;
}
export function teamCost(state, key) {
  const t = TEAM[key], raise = state.player.team[key]?.raise ?? 0, units = key === 'manager' ? bank.playerProperties(state).reduce((a, p) => a + (p.type === 'plot' ? 0 : p.units), 0) : 0;
  return Math.round((t.salary + (t.perUnit ?? 0) * units) * (1 + raise) * state.market.cpi);
}

/** Abfertigung: zwei Monatsgehälter, im ersten halben Jahr der Rest der sechs vereinbarten Monate. */
export function severance(state, key) {
  const months = Math.max(2, 6 - (state.month - state.player.team[key].since));
  const site = key === 'builder' && bank.playerProperties(state).find((p) => p.construction);
  return { months, cost: teamCost(state, key) * months, blocked: site ? `Betreut gerade deinen Neubau ${site.address}. Erst nach der Fertigstellung.` : null };
}

// ── Aktionen ────────────────────────────────────────────────────────────────

const NOBODY = { ok: false, error: 'Dieses Objekt gibt es nicht.' };
const any = (fn) => (state, { propertyId, ...rest }) => { const p = state.properties[propertyId]; return p ? fn(state, p, rest) : NOBODY; };
const mine = (fn) => (state, { propertyId, ...rest }) => { const p = state.properties[propertyId]; return p?.owner === 'player' ? fn(state, p, rest) : { ok: false, error: 'Das Objekt gehört dir nicht.' }; };
const byId = (list, id, msg) => list.find((x) => x.id === id) ?? { missing: { ok: false, error: msg } };

function borrow(state, p, purpose, { price, ...wish }) {
  const amount = Math.round(wish.amount), { offer, error } = bank.checkLoan(bank.loanOffers(state, { propertyId: p.id, purpose, price }), { ...wish, amount });
  if (error) return { ok: false, error };
  bank.createLoan(state, { ...wish, amount, propertyId: p.id, purpose }, offer);
  return { ok: true, text: `${eur(amount)} überwiesen.` };
}

export const act = {
  visit: any((state, p) => {
    if (p.inspected < 1) { p.inspected = 1; state.player.stats.visits++; }
    return { ok: true, clues: prop.clues(p), text: 'Besichtigung erledigt.' };
  }),
  survey: any((state, p) => {
    const cost = prop.inspectionCost(state, p);
    if (p.type === 'plot') return { ok: false, error: 'Auf der Wiese gibt es nichts zu begutachten.' };
    if (p.inspected === 2 && p.defects.every((d) => d.known)) return { ok: false, error: 'Das Gutachten liegt schon vor.' };
    if (state.player.cash < cost) return { ok: false, error: 'Für das Gutachten fehlt dir das Geld.' };
    bank.book(state, 'fee', -cost); p.inspected = 2; p.defects.forEach((d) => { d.known = true; });
    state.player.stats.visits++;
    return { ok: true, defects: p.defects, text: p.defects.length ? `${p.defects.length} ${p.defects.length > 1 ? 'Mängel' : 'Mangel'} gefunden.` : 'Keine versteckten Mängel.' };
  }),
  watch(state, { propertyId }) { const on = !state.watch.includes(propertyId); state.watch = on ? [...state.watch, propertyId] : state.watch.filter((x) => x !== propertyId); return { ok: true, on }; },
  openTalk(state, { listingId }) { const l = byId(state.listings, listingId, 'Das Inserat ist weg.'); return l.missing ?? { ok: true, talk: deals.openTalk(state, l) }; },
  argue(state, { listingId, argument }) { const l = byId(state.listings, listingId, 'Das Inserat ist weg.'); return l.missing ?? deals.useArgument(state, l, argument); },
  offer(state, { listingId, price, final }) {
    const l = byId(state.listings, listingId, 'Das Inserat ist weg.'); if (l.missing) return l.missing;
    const r = deals.makeOffer(state, l, price, final);
    // Gezählt wird, was am Tisch herausgeholt wurde, nicht eine frühere oder spätere Preissenkung im Inserat
    const start = Math.min(l.talk.startAsk ?? l.ask, l.ask), count = (key) => { state.player.stats[key] = (state.player.stats[key] ?? 0) + 1; };
    if (r.status === 'accepted' && r.price <= start * 0.97) count('haggled');
    if (r.status === 'accepted' && r.price <= start * 0.95) count('haggled5');
    return r;
  },
  approach: any((state, p) => deals.approachOwner(state, p)),
  closeDeal(state, { dealId, financing }) {
    const d = state.deals.find((x) => x.id === dealId), rival = state.listings.find((l) => l.id === d?.listingId)?.rival, r = deals.closeDeal(state, dealId, financing);
    if (r.ok && rival) rivals.playerBeat(state, rival.id, r.propertyId);
    return r;
  },
  cancelDeal(state, { dealId }) { return deals.cancelDeal(state, dealId); },
  registerAuction(state, { auctionId }) { const a = byId(state.auctions, auctionId, 'Termin nicht gefunden.'); return a.missing ?? deals.registerAuction(state, a); },
  openAuction(state, { auctionId }) { const a = byId(state.auctions, auctionId, 'Termin nicht gefunden.'); return a.missing ?? { ok: true, live: deals.openAuction(state, a) }; },
  bid(state, { auctionId, amount }) { const a = byId(state.auctions, auctionId, 'Termin nicht gefunden.'); return a.missing ?? deals.playerBid(state, a, amount); },
  auctionTick(state, { auctionId }) {
    const a = byId(state.auctions, auctionId, 'Termin nicht gefunden.'); if (a.missing) return a.missing;
    const r = deals.auctionTick(state, a);
    if (r.type === 'sold' && r.who === 'player') { const loser = [...a.live.log].reverse().find((x) => state.rivals.some((y) => y.id === x.who)); if (loser) rivals.playerBeat(state, loser.who, a.propertyId); }
    return { ok: true, ...r };
  },
  listForSale: mine((s, p, { ask }) => deals.offerForSale(s, p, ask)),
  unlist: mine((s, p) => { p.sale = null; return { ok: true, text: 'Nicht mehr inseriert.' }; }),
  acceptBuyer: mine((s, p, { offerId }) => { const o = p.sale?.offers.find((x) => x.id === offerId); return o ? deals.sellProperty(s, p, o.price) : { ok: false, error: 'Dieses Angebot gilt nicht mehr.' }; }),
  quickSale: mine((s, p) => deals.sellProperty(s, p, deals.quickSalePrice(s, p))),
  startWorks: mine((s, p, { kind, contractor = 'solid' }) => (WORKS[kind] && CONTRACTORS[contractor] ? works.startWorks(s, p, kind, contractor) : { ok: false, error: 'Diese Arbeiten bietet niemand an.' })),
  build: mine((s, p, { building, floors }) => (BUILDINGS[building] ? works.startConstruction(s, p, building, floors) : { ok: false, error: 'Dafür gibt es keinen Plan.' })),
  demolish: mine((s, p) => works.demolish(s, p)),
  advertise: mine((s, p, { on = true }) => tenants.advertise(s, p, on)),
  acceptTenant: mine((s, p, { applicantId }) => tenants.acceptTenant(s, p, applicantId)),
  buyout: mine((s, p, { share }) => tenants.buyout(s, p, share)),
  setRentLevel: mine((s, p, { level }) => { p.rentLevel = clamp(Number(level) || 1, 0.8, 1.3); return { ok: true }; }),
  setUpkeep: mine((s, p, { upkeep }) => { if (!['low', 'normal', 'high'].includes(upkeep)) return { ok: false, error: 'Unbekannt.' }; p.upkeep = upkeep; return { ok: true }; }),
  setDontRenew: mine((s, p, { on }) => { p.dontRenew = !!on; return { ok: true }; }),
  topUp: mine((s, p, { bankId, amount, rateKind, years }) => { const r = borrow(s, p, 'topup', { bankId, amount, rateKind, years }); if (r.ok) s.player.stats.refinanced = (s.player.stats.refinanced ?? 0) + 1; return r; }),
  buildLoan: mine((s, p, { bankId, amount, rateKind, years, cost }) => (p.type === 'plot' ? borrow(s, p, 'build', { bankId, amount, rateKind, years, price: cost }) : { ok: false, error: 'Einen Baukredit gibt es nur für Baugrund.' })),
  repay(state, { loanId, amount }) {
    const l = state.player.loans.find((x) => x.id === loanId);
    if (!l) return { ok: false, error: 'Kredit nicht gefunden.' };
    const due = Math.min(amount, l.balance);
    if (!(due > 0) || state.player.cash < due) return { ok: false, error: 'So viel liegt nicht am Konto.' };
    if (state.player.cash < due + bank.prepayPenalty(state, l, due)) return { ok: false, error: 'Für die Entschädigung reicht das Konto nicht.' };
    const penalty = bank.repayLoan(state, l, amount);
    return { ok: true, text: penalty ? `Getilgt. Vorfälligkeit: ${eur(penalty)}.` : 'Getilgt.' };
  },
  hire(state, { role }) {
    const t = TEAM[role];
    if (!t) return { ok: false, error: 'Unbekannt.' };
    if (state.player.level < t.level) return { ok: false, error: `Ab Stufe ${t.level}.` };
    if (state.player.team[role]) return { ok: false, error: 'Arbeitet schon für dich.' };
    state.player.team[role] = { since: state.month }; state.player.stats.hired = (state.player.stats.hired ?? 0) + 1;
    return { ok: true, text: `${t.person} fängt morgen an.` };
  },
  fire(state, { role }) {
    if (!state.player.team[role]) return { ok: false, error: 'Arbeitet nicht für dich.' };
    const q = severance(state, role);
    if (q.blocked) return { ok: false, error: q.blocked };
    bank.book(state, 'team', -q.cost); delete state.player.team[role];
    return { ok: true, text: `Trennung mit ${q.months} Monatsgehältern Abfertigung.` };
  },
  lobby(state, { projectId, against = false }) {
    const pr = state.market.projects.find((x) => x.id === projectId), cost = Math.round(60_000 * state.market.cpi);
    if (state.player.level < 5) return { ok: false, error: 'Ab Stufe 5.' };
    if (pr?.stage !== 'rumor') return { ok: false, error: 'Darüber wird gerade nicht entschieden.' };
    if (state.player.cash < cost) return { ok: false, error: 'Dafür fehlt dir das Geld.' };
    if (Math.abs(pr.support + (against ? -0.15 : 0.15)) > 0.31) return { ok: false, error: 'Mehr Einfluss geht nicht.' };
    bank.book(state, 'event', -cost); pr.support += against ? -0.15 : 0.15;
    return { ok: true, text: against ? 'Die Bürgerinitiative hat jetzt ein Büro.' : 'Die Studie zu den Vorteilen ist in Druck.' };
  },
  resolveEvent(state, { uid, choice }) { return events.resolveEvent(state, uid, choice); },
  takeover(state, { rivalId }) {
    const r = state.rivals.find((x) => x.id === rivalId);
    if (state.player.level < 6) return { ok: false, error: 'Ab Stufe 6.' };
    if (!r || r.bankrupt) return { ok: false, error: 'Diese Firma gibt es nicht mehr.' };
    const q = sel.takeoverQuote(state, rivalId);
    if (state.player.cash < q.need) return { ok: false, error: 'Dafür fehlt dir das Geld.' };
    const list = rivals.handOver(state, r, q);
    addNews(state, [`${state.player.companyName} schluckt ${r.name}`, `${list.length} Objekte wechseln den Besitzer. ${r.person} geht in Pension und verspricht, sich herauszuhalten.`, 'up']);
    return { ok: true, text: `${r.name} gehört dir, samt Schulden.` };
  },
  rename(state, { name }) { const n = String(name ?? '').trim().slice(0, 40); if (!n) return { ok: false, error: 'Bitte einen Namen eingeben.' }; state.player.companyName = n; return { ok: true }; },
};

// Nach dem Konkurs ist Schluss, egal welches Fenster noch offen ist
for (const [name, fn] of Object.entries(act)) act[name] = (state, params = {}) => (state.over ? { ok: false, error: 'Das Spiel ist vorbei.' } : fn(state, params));

// ── Abfragen für die Oberfläche ─────────────────────────────────────────────

export const sel = {
  ...prop, marketIndex: market.marketIndex, forecast: market.forecast,
  /** Verkehrswert nach heutigem Wissensstand; versteckte Mängel verrät diese Abfrage nicht. */
  valueOf: (state, p, opts) => prop.valueOf(state, p, { known: false, ...opts }),
  loanOffers: bank.loanOffers, loanOf: bank.loanOf, loanRate: bank.loanRate, netWorth: bank.netWorth, assetValue: bank.assetValue, totalDebt: bank.totalDebt, overdraftLimit: bank.overdraftLimit, taxDue: bank.taxDue, taxableProfit: bank.taxableProfit, annuity: bank.annuity, monthlyDebtService: bank.monthlyDebtService, monthlyInterest: bank.monthlyInterest, portfolioNetRent: bank.portfolioNetRent, buyingCosts: bank.buyingCosts, playerProperties: bank.playerProperties,
  dealQuote: deals.dealQuote, affordablePrice: deals.affordablePrice, saleQuote: deals.saleQuote, quickSalePrice: deals.quickSalePrice, saleValue: deals.saleValue, saleChance: deals.saleChance, approach: deals.APPROACH, isFresh: deals.isFresh, auctionMaxBid: deals.auctionMaxBid, auctionHurdle: deals.auctionHurdle, auctionStepSize: deals.auctionStepSize,
  worksQuote: works.worksQuote, buildQuote: works.buildQuote, demolishQuote: works.demolishQuote,
  buyoutQuote: tenants.buyoutQuote, traitInfo: tenants.traitInfo, isCommercial: tenants.isCommercial, letting: tenants.letting, rentCut: tenants.rentCut,
  rivalProperties: rivals.rivalProperties, rivalWorth: rivals.rivalWorth,
  describeEvent: events.describeEvent, currentGoals: goals.currentGoals, goalDone: goals.goalDone, calls: bank.openCalls, teamCost, severance,
  listingFor: (state, id) => state.listings.find((l) => l.propertyId === id && !l.closed) ?? null,
  auctionFor: (state, id) => state.auctions.find((a) => a.propertyId === id && a.status !== 'done') ?? null,
  dealFor: (state, id) => state.deals.find((d) => d.propertyId === id) ?? null,
  ownerName(state, p) { return p.owner === 'player' ? state.player.companyName : p.owner === 'private' ? 'Privatbesitz' : RIVALS[p.owner]?.name ?? 'Unbekannt'; },
  /** Regelmäßiger Überschuss pro Monat: Miete − Kosten − Raten − Team + Gehalt (ohne Bau, Käufe, Ereignisse). */
  cashflow(state) {
    const rent = bank.playerProperties(state).reduce((a, p) => a + prop.monthlyRent(state, p) * (1 - tenants.rentCut(p)), 0), costs = bank.playerProperties(state).reduce((a, p) => a + prop.monthlyCosts(state, p), 0);
    const service = bank.monthlyDebtService(state), team = Object.keys(state.player.team).reduce((a, k) => a + teamCost(state, k), 0);
    const site = bank.playerProperties(state).reduce((a, p) => a + (p.works ? (p.works.cost - p.works.paid) / Math.max(1, p.works.monthsTotal - p.works.monthsDone) : 0) + (p.construction ? (p.construction.cost - p.construction.paid) / Math.max(1, p.construction.monthsTotal - p.construction.monthsDone) : 0), 0);
    return { rent, costs, service, team, salary: state.player.salary, sites: site, total: rent - costs - service - team + state.player.salary, withSites: rent - costs - service - team + state.player.salary - site };
  },
  /** Gespielte Monate (das Spiel beginnt nicht im Jänner). */
  played: (state, month = state.month) => month - (state.begun ?? 0),
  ltv: (state) => { const a = bank.assetValue(state); return a ? bank.totalDebt(state) / a : 0; },
  nextLevel: (state) => LEVELS[state.player.level] ?? null,
  ranking(state) {
    return [{ id: 'player', name: state.player.companyName, person: 'Du', color: '#1f4fa3', worth: bank.netWorth(state), count: bank.playerProperties(state).length, history: state.player.history.map((h) => h.netWorth) }, ...state.rivals.map((r) => ({ id: r.id, name: r.name, person: r.person, color: r.color, bankrupt: r.bankrupt, stress: r.stress, worth: r.bankrupt ? 0 : rivals.rivalWorth(state, r), count: rivals.rivalProperties(state, r).length, history: r.history }))].sort((a, b) => b.worth - a.worth);
  },
  takeoverQuote: rivals.takeoverQuote, rivalPlans: rivals.rivalPlans,
  projects: (state) => state.market.projects.filter((p) => p.stage !== 'idle').map((p) => ({ ...p, ...PROJECTS[p.id] , id: p.id })),
  /** Zustand je Haus für die 3D-Welt. */
  worldView(state) {
    const listed = new Set(state.listings.filter((l) => !l.closed).map((l) => l.propertyId)), auction = new Set(state.auctions.filter((a) => a.status !== 'done').map((a) => a.propertyId)), watched = new Set(state.watch);
    return Object.values(state.properties).map((p) => ({
      id: p.id, type: p.type, style: p.style, floors: p.construction ? p.construction.floors : p.floors, owner: p.owner,
      ownerColor: p.owner === 'player' ? '#1f4fa3' : p.owner === 'private' ? null : RIVALS[p.owner]?.color ?? null,
      listed: listed.has(p.id), auction: auction.has(p.id), condition: p.condition, fresh: p.visualFresh > 0, energy: p.energy,
      vacant: prop.vacancy(p), attic: p.atticArea > 0, solar: !!p.features.solar, unitFloor: p.floor,
      works: p.works ? { kind: p.works.kind, progress: p.works.monthsDone / p.works.monthsTotal } : null,
      construction: p.construction ? { key: p.construction.key, floors: p.construction.floors, progress: p.construction.monthsDone / p.construction.monthsTotal } : null,
      sale: !!p.sale, watched: watched.has(p.id), attention: p.owner === 'player' && (p.applicants.length > 0 || (p.sale?.offers.length ?? 0) > 0),
    }));
  },
  /** Karten-Ebenen: Wert 0..1 je Haus samt Legende. key: price | yield | condition | demand */
  overlay(state, key) {
    const values = {}, raw = {};
    for (const p of Object.values(state.properties)) {
      const m = state.market.districts[p.district];
      raw[p.id] = key === 'price' ? DISTRICTS[p.district].price * m.index : key === 'demand' ? m.demand : key === 'condition' ? (p.type === 'plot' ? null : p.owner === 'player' || p.inspected ? p.condition : null) : p.type === 'plot' ? null : prop.grossYield(state, p, prop.estimate(state, p).mid);
    }
    const list = Object.values(raw).filter((x) => x != null), lo = Math.min(...list), hi = Math.max(...list);
    for (const [id, v] of Object.entries(raw)) values[id] = v == null ? null : hi > lo ? clamp((v - lo) / (hi - lo), 0, 1) : 0.5;
    return { key, values, low: lo, high: hi };
  },
};

// ── Speichern ───────────────────────────────────────────────────────────────

export const serialize = (state) => JSON.stringify({ ...state, fresh: undefined });
export function deserialize(text) {
  const s = JSON.parse(text);
  if (s.version !== SAVE_VERSION || !s.properties || !s.player) throw new Error('Dieser Spielstand passt nicht zu dieser Version.');
  return attach(s);
}
/** Ergänzt Felder, die ältere Spielstände noch nicht kennen. */
export function attach(state) {
  state.begun ??= 0; state.events.queue ??= []; state.player.yearAfa ??= 0; state.player.lastActions ??= {}; state.player.cut ??= state.player.red > 6;
  for (const p of Object.values(state.properties)) { p.lastWorks ??= {}; p.soldAt ??= -99; p.depreciated ??= 0; p.total ??= 0; }
  for (const r of state.rivals) rivals.prepareRival(state, r);
  goals.prepareGoals(state);
  return state;
}
export { TYPES, BANKS, WORKS, BUILDINGS, TEAM, LEVELS, DISTRICTS, SCENARIOS, DIFFICULTY, range };

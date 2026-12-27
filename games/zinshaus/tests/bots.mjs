/**
 * Balancing-Bots. Sie spielen nur über act/sel und nur mit dem, was ein Mensch am Schirm sieht
 * (Schätzwert, Besichtigung, Angebote der Banken, Kostenvoranschläge).
 *
 *   node tests/bots.mjs                          Standardtabelle (Szenario Erbe, Ausgewogen)
 *   node tests/bots.mjs --all                    alle Szenarien und Schwierigkeiten
 *   node tests/bots.mjs --seeds 40 --bots mixed,gambler --years 30 --scenario selfmade --difficulty hard
 */
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { newGame, advanceMonth, act, sel } from '../src/sim/game.js';
import { makeRng } from '../src/sim/rng.js';
import { ARGUMENTS } from '../src/sim/constants.js';

const mid = (s, p) => sel.estimate(s, p).mid;
const own = (s) => sel.playerProperties(s);
/** Womit ein aufmerksamer Mensch bei welchem Verkäufertyp punktet (steht sinngemäß in den Texten). */
const PITCH = { heirs: ['personal', 'fast'], distress: ['fast', 'market'], flipper: ['market', 'cash'], sentimental: ['personal'], developer: ['market'], bank: ['market', 'fast'], unwilling: ['personal'] };

// ── Handgriffe ──────────────────────────────────────────────────────────────

/** Monatliche feste Last, die das Konto tragen muss. */
const burden = (s) => { const c = sel.cashflow(s); return Math.max(0, c.service + c.costs + c.team - c.salary); };
/** Was laufende Baustellen noch kosten werden. */
const committed = (s) => own(s).reduce((a, p) => a + (p.works ? p.works.cost - p.works.paid : 0) + (p.construction ? p.construction.cost - p.construction.paid : 0), 0);

/** Verhandelt bis höchstens limit. skill 0..1. Liefert den Deal oder null. */
function negotiate(s, r, listing, limit, skill) {
  const p = s.properties[listing.propertyId];
  let { talk } = act.openTalk(s, { listingId: listing.id });
  if (talk.over) return null;
  if (r.chance(skill)) {
    if (p.defects.some((d) => d.known)) act.argue(s, { listingId: listing.id, argument: 'defects' });
    for (const a of PITCH[listing.motive]) if (!talk.over && ARGUMENTS[a].needs !== 'cash') act.argue(s, { listingId: listing.id, argument: a });
  }
  let price = Math.min(limit, talk.ask * (skill > 0 ? 0.9 + r() * 0.03 : 1));
  for (let i = 0; i < 9 && !talk.over; i++) {
    price = Math.min(limit, Math.round(price / 500) * 500);
    if (talk.offers.length && price <= talk.offers.at(-1) && price < talk.ask) { // Limit erreicht
      if (price >= talk.ask * 0.95) { const x = act.offer(s, { listingId: listing.id, price, final: true }); return x.deal ?? null; }
      return null;
    }
    const x = act.offer(s, { listingId: listing.id, price });
    if (x.deal) return x.deal;
    price = Math.max(price + 500, price + (Math.min(talk.ask, limit) - price) * (0.4 + r() * 0.2));
  }
  return null;
}

/** Finanziert den Deal mit dem Zielhebel; bricht ab, wenn danach zu wenig am Konto bliebe. */
function finance(s, deal, { ltv, reserve, blitz = false, fix = false }) {
  const q0 = sel.dealQuote(s, deal), offers = q0.offers.filter((o) => o.approved && o.kind === 'annuity' && (blitz || o.bankId !== 'blitz')).sort((a, b) => a.rateVar - b.rateVar);
  const tries = [null, ...offers].map((o) => (o ? { o, amount: Math.floor(Math.min(o.max, deal.price * ltv) / 1000) * 1000 } : { o: null, amount: 0 })).filter((t) => !t.o || t.amount >= 5000);
  for (const t of ltv > 0 ? tries.reverse().sort((a, b) => (b.o ? 1 : 0) - (a.o ? 1 : 0) || (blitz ? b.amount - a.amount : 0) || a.o.rateVar - b.o.rateVar) : tries) {
    const q = sel.dealQuote(s, deal, t.amount);
    if (s.player.cash - q.equity < reserve) continue;
    if (act.closeDeal(s, { dealId: deal.id, financing: t.o ? { bankId: t.o.bankId, amount: t.amount, rateKind: fix ? 'fix' : 'variable', years: t.o.years[1] } : null }).ok) return true;
  }
  act.cancelDeal(s, { dealId: deal.id });
  return false;
}

function letFlats(s, r, { careful = true, level = 1 } = {}) {
  for (const p of own(s)) {
    if (p.type === 'plot' || p.construction || p.works || p.sale) continue;
    if (p.rentLevel !== level) act.setRentLevel(s, { propertyId: p.id, level });
    if (!sel.vacancy(p)) continue;
    if (p.dontRenew) act.setDontRenew(s, { propertyId: p.id, on: false });
    if (p.units > 1) continue;
    if (!p.applicants.length) act.advertise(s, { propertyId: p.id });
    const list = [...p.applicants].sort((a, b) => b.rent * (careful ? b.impression + 40 : 1) - a.rent * (careful ? a.impression + 40 : 1));
    if (list.length && (!careful || list[0].impression > 25 || r.chance(0.3))) act.acceptTenant(s, { propertyId: p.id, applicantId: list[0].id });
  }
}

/** Beste Maßnahme laut Kostenvoranschlag: höchster Wertzuwachs je Euro (oder Mietplus). */
function bestWorks(s, p, kinds, { minReturn, rentYield = 0.11 }) {
  let best = null;
  for (const kind of kinds) {
    const q = sel.worksQuote(s, p, kind, 'solid');
    if (q.blocked.length || q.net <= 0) continue;
    const gain = q.valueAfter - q.valueNow - q.net, yieldUp = ((q.rentAfter - q.rentNow) - (q.costsAfter - q.costsNow)) * 12 / q.net;
    const score = gain / q.net + (yieldUp > rentYield ? 0.15 : 0);
    if (score >= minReturn && (!best || gain > best.gain)) best = { kind, gain, net: q.net, months: q.months, score };
  }
  return best;
}

function renovate(s, spare, opts) {
  let n = 0;
  for (const p of own(s)) {
    if (n >= (opts.max ?? 2) || p.works || p.sale || p.construction || p.type === 'plot') continue;
    const known = p.defects.some((d) => d.known);
    const w = known ? { kind: 'defects', net: sel.worksQuote(s, p, 'defects').net } : bestWorks(s, p, opts.kinds, opts);
    if (!w || w.net > spare()) continue;
    if (act.startWorks(s, { propertyId: p.id, kind: w.kind, contractor: opts.contractor ?? 'solid' }).ok) n++;
  }
}

/** Nachbeleihung, wenn stille Reserven da sind und Geld gebraucht wird. */
function refinance(s, { ltv, want, fix = false, blitz = false }) {
  for (const p of own(s).sort((a, b) => mid(s, b) - mid(s, a)).slice(0, 12)) {
    if (s.player.cash >= want || p.works || p.sale) continue;
    const debt = sel.loanOf(s, p.id).reduce((a, l) => a + l.balance, 0), room = mid(s, p) * ltv - debt;
    if (room < Math.max(12_000, mid(s, p) * 0.08)) continue;
    const o = sel.loanOffers(s, { propertyId: p.id, purpose: 'topup' }).filter((x) => x.approved && x.kind === 'annuity' && (blitz || x.bankId !== 'blitz')).sort((a, b) => (blitz ? b.max - a.max : a.rateVar - b.rateVar))[0];
    if (o) act.topUp(s, { propertyId: p.id, bankId: o.bankId, amount: Math.floor(Math.min(o.max, room) / 1000) * 1000, rateKind: fix ? 'fix' : 'variable', years: o.years[1] });
  }
}

function answerEvents(s, r, smart) {
  for (const ev of [...s.events.active]) {
    const d = sel.describeEvent(s, ev), open = d.choices.filter((c) => !c.blocked);
    act.resolveEvent(s, { uid: ev.uid, choice: (smart && r.chance(0.6) ? open[0] : r.pick(open)).index });
  }
}

/** Verkauf mit Geduld: erst über Schätzwert, dann schrittweise herunter. */
function sellPatiently(s, p, { floor = 0.97 } = {}) {
  const v = sel.saleValue(s, p);
  if (!p.sale) return act.listForSale(s, { propertyId: p.id, ask: v * 1.05 });
  const age = s.month - p.sale.since, best = [...p.sale.offers].sort((a, b) => b.price - a.price)[0];
  if (best && best.price >= v * (floor - age * 0.01)) return act.acceptBuyer(s, { propertyId: p.id, offerId: best.id });
  if (age && age % 3 === 0) act.listForSale(s, { propertyId: p.id, ask: v * (1.05 - age * 0.012) });
  return null;
}

/** Versteigerung bis zum Limit mitbieten. */
function auctions(s, share, reserve, opts) {
  for (const a of s.auctions) {
    const p = s.properties[a.propertyId];
    if (a.status === 'announced' && !a.registered && a.month - s.month <= 1) {
      act.visit(s, { propertyId: p.id });
      if (sel.affordablePrice(s, p, 'auction') > a.appraisal * 0.7 && s.player.cash > a.vadium + reserve) {
        if (a.appraisal > 300_000) act.survey(s, { propertyId: p.id });
        act.registerAuction(s, { auctionId: a.id });
      }
    }
    if (a.status !== 'ready') continue;
    const { live } = act.openAuction(s, { auctionId: a.id });
    const limit = Math.min(sel.auctionMaxBid(s, a) * 0.96, mid(s, p) * share);
    for (let i = 0; i < 400 && a.status === 'live'; i++) {
      const next = live.leader ? live.price + live.step : live.price;
      if (live.leader !== 'player' && next <= limit) act.bid(s, { auctionId: a.id, amount: next });
      const t = act.auctionTick(s, { auctionId: a.id });
      if (t.deal) finance(s, t.deal, { ...opts, reserve: 0 });
    }
  }
}

function hire(s, wanted) {
  const c = sel.cashflow(s);
  for (const role of wanted) if (!s.player.team[role] && sel.teamCost(s, role) < c.rent * 0.06 + (c.total > 0 ? c.total * 0.12 : 0)) act.hire(s, { role });
}

// ── Kaufentscheidung ────────────────────────────────────────────────────────

/**
 * Bewertet ein Inserat wie ein Käufer mit Taschenrechner: Rendite, möglicher Wertzuwachs, Risiko aus Besichtigung.
 * Liefert { limit, score } oder null.
 */
function appraise(s, l, cfg) {
  const p = s.properties[l.propertyId];
  if (p.inspected < 1) act.visit(s, { propertyId: p.id });
  if (p.inspected < 2 && cfg.survey && l.ask > cfg.survey && p.type !== 'plot') { if (s.player.cash > sel.inspectionCost(s, p) * 12) act.survey(s, { propertyId: p.id }); }
  const v = mid(s, p) * (p.inspected === 2 ? 1 : 1 - sel.clues(p).length * 0.025);
  let uplift = 0, works = 0;
  if (cfg.kinds && p.type !== 'plot') { const w = bestWorks(s, p, cfg.kinds, { minReturn: 0.05 }); if (w && !(p.occupied && p.units === 1)) { uplift = w.gain * 0.5; if (cfg.budgetWorks) works = w.net; } }
  const net = (sel.potentialRent(s, p) * 0.94 - sel.monthlyCosts(s, { ...p, occupied: p.units })) * 12;
  const yieldNet = net / v;
  if (yieldNet < (cfg.minYield ?? 0) && uplift < v * (cfg.minUplift ?? 0.08)) return null;
  return { p, works, limit: Math.min(v * cfg.pay + uplift, l.ask), score: yieldNet * (cfg.yieldWeight ?? 1) + (uplift / v) * (cfg.upliftWeight ?? 1) + (v - l.ask) / v * 0.4 };
}

function shop(s, r, cfg) {
  let bought = 0;
  const crisisBrake = cfg.brake?.(s) ?? 1;
  if (crisisBrake <= 0) return;
  for (let round = 0; round < (cfg.perMonth ?? 1); round++) {
    const reserve = burden(s) * cfg.reserveMonths + committed(s) + (cfg.reserveMin ?? 5000);
    const options = s.listings.filter((l) => !l.closed && !s.deals.some((d) => d.propertyId === l.propertyId) && (cfg.types ? cfg.types.includes(s.properties[l.propertyId].type) : s.properties[l.propertyId].type !== 'plot'))
      .filter((l) => { const p = s.properties[l.propertyId]; const max = affordable(s, p, l, cfg, reserve); return max >= l.ask * 0.9; })
      .sort((a, b) => b.ask - a.ask).slice(0, cfg.look ?? 7)
      .map((l) => ({ l, a: appraise(s, l, cfg) })).filter((x) => x.a && x.l.ask * 0.88 < Math.min(x.a.limit, affordable(s, x.a.p, x.l, cfg, reserve + x.a.works)))
      .map((x) => ({ ...x, score: x.a.score + Math.log10(x.l.ask) * (cfg.sizeWeight ?? 0.03) })).sort((a, b) => b.score - a.score);
    if (!options.length) return;
    const { l, a } = options[0];
    const deal = negotiate(s, r, l, Math.min(a.limit, affordable(s, a.p, l, cfg, reserve + a.works)), cfg.skill);
    if (deal && finance(s, deal, { ltv: cfg.ltv, reserve: reserve * 0.7 + a.works * 0.9, blitz: cfg.blitz, fix: cfg.fix })) bought++;
    else if (!deal && r.chance(0.5)) return;
  }
  return bought;
}
const affordable = (s, p, l, cfg, reserve) => {
  const source = l.private ? 'direct' : 'listing', cash = Math.max(0, s.player.cash - reserve);
  const max = cfg.ltv > 0 ? sel.affordablePrice(s, p, source) : s.player.cash / 1.1;
  return Math.min(max, cash / (1.1 - Math.min(cfg.ltv, cfg.blitz ? 0.93 : 0.8) * 0.978));
};

// ── Strategien ──────────────────────────────────────────────────────────────

const LIGHT = ['paint', 'bath'], ALL = ['paint', 'bath', 'full', 'facade', 'insulation', 'heating', 'solar', 'lift', 'attic'];
const spare = (s, months) => () => s.player.cash - burden(s) * months - committed(s) - 4000;

const landlord = (over = {}) => (s, r) => {
  const cfg = { ltv: 0.75, reserveMonths: 5, skill: 0.75, pay: 1.0, minYield: 0.028, survey: 260_000, kinds: ALL, perMonth: s.player.level >= 4 ? 2 : 1, upliftWeight: 1.4, ...over };
  answerEvents(s, r, true); letFlats(s, r);
  hire(s, ['manager', 'builder', 'tax', 'broker', 'lawyer']);
  if (cfg.perMonth) renovate(s, spare(s, 4), { kinds: ALL, minReturn: 0.12, max: 2 });
  if (s.player.cash < sel.assetValue(s) * 0.12 + 40_000) refinance(s, { ltv: cfg.ltv - 0.05, want: sel.assetValue(s) * 0.12 + 40_000 });
  if (over.auctions !== false && s.player.level >= 2) auctions(s, 0.94, burden(s) * 3 + committed(s), { ltv: cfg.ltv });
  shop(s, r, cfg);
};

/**
 * Neubau: ansparen, Grundstück suchen (Inserat oder Eigentümer fragen), bauen, danach nachbeleihen.
 * Liefert true, solange Geld für ein Projekt zusammengehalten werden soll.
 */
function develop(s, r, sites = 1 + Math.floor(sel.netWorth(s) / 12e6)) {
  if (s.player.level < 4) return false;
  for (const p of own(s).filter((x) => x.type === 'plot' && !x.construction && !x.sale)) {
    const plan = bestPlan(s, p);
    if (!plan) { sellPatiently(s, p); continue; }
    const { q } = plan, offers = sel.loanOffers(s, { propertyId: p.id, purpose: 'build', price: q.cost }).filter((o) => o.approved).sort((a, b) => a.rateVar - b.rateVar);
    const amount = Math.floor(Math.min(offers[0]?.max ?? 0, q.cost * 0.75)), need = q.cost * 1.06 - amount;
    if (s.player.cash - burden(s) * 3 - committed(s) < need) return true;
    if (act.build(s, { propertyId: p.id, building: q.key, floors: q.floors }).ok && amount >= 5000) act.buildLoan(s, { propertyId: p.id, bankId: offers[0].bankId, amount, cost: q.cost, years: 35 });
  }
  if (own(s).filter((p) => p.type === 'plot').length >= sites) return false;
  const free = s.player.cash - burden(s) * 3 - committed(s), worth = sel.netWorth(s), need = (x) => mid(s, x.p) * 0.55 + x.plan.q.cost * 0.36;
  const wishes = Object.values(s.properties).filter((p) => p.type === 'plot' && p.owner === 'private' && !p.construction)
    .map((p) => ({ p, plan: bestPlan(s, p), l: sel.listingFor(s, p.id) })).filter((x) => x.plan && need(x) < worth * 0.45).sort((a, b) => b.plan.gain / need(b) - a.plan.gain / need(a));
  if (!wishes.length) return false;
  // Eigenkapital freimachen: das Objekt mit der schwächsten Rendite verkaufen
  if (free < need(wishes[0])) {
    const weak = own(s).filter((p) => p.type !== 'plot' && !p.works && !p.construction).sort((a, b) => sel.netRent(s, a) / mid(s, a) - sel.netRent(s, b) / mid(s, b));
    for (const p of weak.filter((x) => x.sale).concat(weak.filter((x) => !x.sale)).slice(0, 2)) sellPatiently(s, p);
    return true;
  }
  for (const { p, plan, l } of wishes.slice(0, 3)) {
    const listing = l ?? act.approach(s, { propertyId: p.id }).listing;
    if (!listing) continue;
    const deal = negotiate(s, r, listing, mid(s, p) + plan.gain * 0.35, 0.8);
    if (deal && finance(s, deal, { ltv: 0.6, reserve: burden(s) * 2 })) return true;
  }
  return false;
}
function bestPlan(s, p) {
  let best = null;
  for (const key of ['rowhouses', 'housing', 'office', 'hotel', 'tower']) for (const floors of [undefined, 4, 6, 9]) {
    const q = sel.buildQuote(s, p, key, floors);
    if (q.blocked.length) continue;
    const gain = q.valueAfter - q.valueNow - q.cost, margin = gain / (q.cost + q.valueNow);
    if (margin > 0.1 && q.cost < sel.netWorth(s) * 1.3 && (!best || gain > best.gain)) best = { q, gain, margin };
  }
  return best;
}

export const BOTS = {
  saver: { name: 'Sparefroh (ohne Kredit)', play(s, r) { answerEvents(s, r, true); letFlats(s, r); renovate(s, spare(s, 6), { kinds: [], minReturn: 9 }); shop(s, r, { ltv: 0, reserveMonths: 3, reserveMin: 10_000, skill: 0.3, pay: 1.02, minYield: 0.03 }); } },
  holder: { name: 'Vorsichtig kaufen & halten', play(s, r) {
    answerEvents(s, r, true); letFlats(s, r); hire(s, ['manager', 'tax']);
    renovate(s, spare(s, 8), { kinds: ['paint', 'bath', 'heating', 'facade'], minReturn: 0.3, max: 1 });
    if (s.player.cash < sel.assetValue(s) * 0.1) refinance(s, { ltv: 0.52, want: sel.assetValue(s) * 0.12, fix: true });
    shop(s, r, { ltv: 0.62, reserveMonths: 9, reserveMin: 9000, skill: 0.6, pay: 0.99, minYield: 0.032, survey: 200_000, fix: true });
  } },
  landlord: { name: 'Sanieren & vermieten', play: landlord() },
  flipper: { name: 'Kaufen, sanieren, verkaufen', play(s, r) {
    const kinds = ['bath', 'full', 'paint', 'facade', 'attic', 'heating'], single = (p) => p.units === 1;
    answerEvents(s, r, true);
    hire(s, ['builder', 'broker', 'manager']);
    for (const p of own(s)) {
      if (p.works || p.construction) continue;
      const w = bestWorks(s, p, kinds, { minReturn: single(p) ? 0.12 : 0.08 });
      if (!p.sale && w && w.net < spare(s, 2)() && act.startWorks(s, { propertyId: p.id, kind: w.kind, contractor: 'solid' }).ok) continue;
      // Wohnungen gleich weiter, Häuser erst voll vermieten
      const held = s.month - (p.purchase?.month ?? 0), done = !w && (single(p) || held > 30 || (held > 9 && p.occupied === p.units));
      if (done || p.sale || (single(p) && held > 14)) sellPatiently(s, p);
      else if (!single(p) && p.rentLevel !== 0.96) act.setRentLevel(s, { propertyId: p.id, level: 0.96 });
    }
    if (s.player.level >= 2) auctions(s, 0.92, 8000 + committed(s), { ltv: 0.75 });
    shop(s, r, { ltv: 0.75, reserveMonths: 4, skill: 0.9, pay: 0.98, minYield: 0.2, minUplift: 0.05, budgetWorks: true, kinds, survey: 220_000, upliftWeight: 2, perMonth: 3, look: 24 });
    if (s.player.cash > sel.netWorth(s) * 0.4) shop(s, r, { ltv: 0.75, reserveMonths: 4, skill: 0.9, pay: 0.95, minYield: 0.028, kinds, survey: 220_000, types: ['tenement', 'apartments'] });
  } },
  gambler: { name: 'Alles auf Kredit', play(s, r) {
    answerEvents(s, r, false); letFlats(s, r, { careful: false }); hire(s, ['manager']);
    renovate(s, () => s.player.cash - 3000, { kinds: ALL, minReturn: 0.12, max: 2 });
    if (s.player.cash < sel.assetValue(s) * 0.15) refinance(s, { ltv: 0.92, want: sel.assetValue(s) * 0.3, blitz: true });
    shop(s, r, { ltv: 0.93, reserveMonths: 1, reserveMin: 2000, skill: 0.4, pay: 1.06, minYield: 0.02, blitz: true, kinds: ALL, perMonth: 2 });
  } },
  developer: { name: 'Bauträger ab Stufe 4', play(s, r) { const save = develop(s, r); landlord({ perMonth: save ? 0 : 1 })(s, r); } },
  mixed: { name: 'Gemischt, überlegt', play(s, r) {
    const phase = s.market.phase, hot = phase === 'boom' || phase === 'cooling';
    const save = develop(s, r, 1);
    // Teuer Gewordenes im Boom abgeben
    if (phase === 'boom' && s.market.phaseMonths > 8) for (const p of own(s).filter((x) => !x.works && !x.construction && x.type !== 'plot').sort((a, b) => sel.grossYield(s, a, mid(s, a)) - sel.grossYield(s, b, mid(s, b))).slice(0, Math.floor(own(s).length / 6))) sellPatiently(s, p);
    else for (const p of own(s)) if (p.sale) act.unlist(s, { propertyId: p.id });
    landlord({ ltv: hot ? 0.66 : 0.75, reserveMonths: hot ? 7 : 4, pay: hot ? 0.95 : 1.0, skill: 0.85, ...(save ? { perMonth: 0 } : {}) })(s, r);
  } },
  clueless: { name: 'Planlos', play(s, r) {
    answerEvents(s, r, false);
    for (const p of own(s)) {
      if (r.chance(0.08)) act.setRentLevel(s, { propertyId: p.id, level: r.range(0.8, 1.3) });
      if (r.chance(0.05)) act.setUpkeep(s, { propertyId: p.id, upkeep: r.pick(['low', 'normal', 'high']) });
      if (r.chance(0.06)) act.startWorks(s, { propertyId: p.id, kind: r.pick(ALL), contractor: r.pick(['cheap', 'solid', 'premium']) });
      if (r.chance(0.3)) { act.advertise(s, { propertyId: p.id }); if (p.applicants.length) act.acceptTenant(s, { propertyId: p.id, applicantId: r.pick(p.applicants).id }); }
      if (r.chance(0.02)) act.quickSale(s, { propertyId: p.id });
      else if (p.sale?.offers.length && r.chance(0.5)) act.acceptBuyer(s, { propertyId: p.id, offerId: r.pick(p.sale.offers).id });
      else if (r.chance(0.02)) act.listForSale(s, { propertyId: p.id, ask: mid(s, p) * r.range(0.85, 1.3) });
    }
    if (r.chance(0.02)) act.hire(s, { role: r.pick(['manager', 'builder', 'broker', 'tax', 'lawyer', 'analyst']) });
    if (r.chance(0.25) && s.listings.length) {
      const l = r.pick(s.listings), x = act.offer(s, { listingId: l.id, price: l.talk?.ask ?? l.ask });
      if (x.deal) { const o = sel.dealQuote(s, x.deal).offers.filter((y) => y.approved); const o1 = o.length && r.pick(o); const amount = o1 ? Math.floor(Math.min(o1.max, x.deal.price * r.range(0.3, 0.95))) : 0; const c = act.closeDeal(s, { dealId: x.deal.id, financing: o1 ? { bankId: o1.bankId, amount, years: o1.years[1] } : null }); if (!c.ok) act.cancelDeal(s, { dealId: x.deal.id }); }
    }
  } },
};

/** Ein ganzes Spiel. Liefert Kennzahlen. */
export function playGame(botId, { seed, scenario = 'inheritance', difficulty = 'normal', years = 30, onMonth } = {}) {
  const s = newGame({ seed, scenario, difficulty }), r = makeRng(seed * 31 + 7), bot = BOTS[botId], levels = {}, start = sel.netWorth(s);
  let warned = null;
  for (let m = 0; m < years * 12 && !s.over; m++) {
    bot.play(s, r);
    const rep = advanceMonth(s);
    if (warned == null && rep.notices.some((n) => n.tone === 'bad' && /Konto/.test(n.text))) warned = s.month - s.begun;
    for (let l = 2; l <= s.player.level; l++) levels[l] ??= s.month - s.begun;
    onMonth?.(s, rep);
  }
  return { bot: botId, seed, scenario, difficulty, start, worth: s.over ? 0 : sel.netWorth(s), at10: s.player.history[120]?.netWorth ?? 0, at20: s.player.history[240]?.netWorth ?? 0, levels, over: s.over ? s.over.month - s.begun : null, warned, objects: own(s).length, goals: Object.keys(s.goals.done), stats: s.player.stats, rivals: s.rivals.map((x) => Math.round(sel.rivalWorth(s, x))) };
}

// ── Tabelle ─────────────────────────────────────────────────────────────────

const median = (list) => (list.length ? [...list].sort((a, b) => a - b)[list.length >> 1] : null);
const quant = (list, q) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * q))];
const mio = (x) => (x == null ? '–' : (x / 1e6).toFixed(x < 1e7 ? 2 : 1).replace('.', ','));
const yrs = (m) => (m == null || m === Infinity ? '–' : (m / 12).toFixed(1).replace('.', ','));

export function summarize(results) {
  const groups = Map.groupBy(results, (x) => `${x.scenario}|${x.difficulty}|${x.bot}`);
  return [...groups].map(([key, list]) => {
    const [scenario, difficulty, bot] = key.split('|');
    const level = (n) => { const got = list.map((x) => x.levels[n]).filter((x) => x != null); return got.length * 2 >= list.length ? median(list.map((x) => x.levels[n] ?? Infinity)) : null; };
    return { scenario, difficulty, bot, n: list.length, worth10: median(list.map((x) => x.at10)), worth20: median(list.map((x) => x.at20)), worth: median(list.map((x) => x.worth)), low: quant(list.map((x) => x.worth), 0.1), high: quant(list.map((x) => x.worth), 0.9), levels: [2, 3, 4, 5, 6, 7].map(level), broke: list.filter((x) => x.over != null).length / list.length, warned: list.filter((x) => x.over != null).every((x) => x.warned != null && x.warned < x.over) };
  });
}
export function table(results) {
  const out = ['| Szenario | Stufe | Strategie | 10 J. | 20 J. | 30 J. (Median) | 10–90 % | Stufe 2 / 3 / 4 / 5 / 6 / 7 nach Jahren | Pleite |', '|---|---|---|---|---|---|---|---|---|'];
  for (const x of summarize(results)) out.push(`| ${x.scenario} | ${x.difficulty} | ${BOTS[x.bot].name} | ${mio(x.worth10)} | ${mio(x.worth20)} | ${mio(x.worth)} | ${mio(x.low)}–${mio(x.high)} | ${x.levels.map(yrs).join(' / ')} | ${Math.round(x.broke * 100)} % |`);
  return out.join('\n');
}

async function main() {
  const arg = (name, fallback) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? fallback : process.argv[i + 1]; };
  const all = process.argv.includes('--all'), seeds = Number(arg('seeds', all ? 12 : 24)), years = Number(arg('years', 30)), threads = Number(arg('threads', 3));
  const scenarios = arg('scenario', all ? 'inheritance,selfmade,ratecrisis,sandbox' : 'inheritance').split(','), difficulties = arg('difficulty', all ? 'easy,normal,hard' : 'normal').split(',');
  const jobs = [];
  for (const scenario of scenarios) for (const difficulty of difficulties) for (const bot of arg('bots', Object.keys(BOTS).join(',')).split(',')) for (let i = 0; i < seeds; i++) jobs.push([bot, { seed: 1000 + i * 77, scenario, difficulty, years }]);
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: threads }, () => new Promise((resolve, reject) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: 'bots' });
    const feed = () => { if (next >= jobs.length) { w.terminate(); resolve(); return; } const i = next++; w.postMessage({ i, job: jobs[i] }); };
    w.on('message', ({ i, result, error }) => { if (error) { reject(new Error(`${jobs[i].map((x) => JSON.stringify(x)).join(' ')}: ${error}`)); return; } results[i] = result; feed(); });
    w.on('error', reject); feed();
  })));
  console.log(table(results));
  if (process.argv.includes('--json')) console.log(JSON.stringify(results));
}
if (!isMainThread && workerData === 'bots') parentPort.on('message', ({ i, job }) => { try { parentPort.postMessage({ i, result: playGame(...job) }); } catch (e) { parentPort.postMessage({ i, error: e.stack }); } });
else if (isMainThread && process.argv[1] === fileURLToPath(import.meta.url)) await main();

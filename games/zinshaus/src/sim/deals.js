/** Verhandlung, Kauf, Verkauf und Zwangsversteigerung. */
import { ARGUMENTS, MOTIVES, SELL_FEE, RIVALS, TYPES, LOAN_FEE } from './constants.js';
import { rand, range, int, pick, chance, clamp, lerp, hash01 } from './rng.js';
import { valueOf } from './property.js';
import { book, buyingCosts, buyingCostRate, loanOffers, createLoan, loanOf, netWorth } from './bank.js';
import { createListing } from './market.js';
import { addNews, notify } from './news.js';

const round = (x, step = 500) => Math.round(x / step) * step;

// ── Verhandlung ─────────────────────────────────────────────────────────────

const LINES = {
  open: {
    heirs: ['Wir sind zu dritt, und jeder will etwas anderes. Machen Sie uns ein ordentliches Angebot.', 'Mama hätte gewollt, dass es schnell geht.'],
    distress: ['Ich sag es offen: Ich brauch das Geld. Aber verschenken kann ich es auch nicht.', 'Wenn Sie rasch sind, werden wir uns einig.'],
    flipper: ['Schauen Sie sich um. Zu dem Preis finden Sie nichts Vergleichbares.', 'Ich hab noch zwei andere Interessenten, nur dass Sie es wissen.'],
    sentimental: ['Hier hab ich Radfahren gelernt, im Hof unten. Passen Sie mir gut darauf auf?', 'Mir ist nicht egal, wer das bekommt.'],
    developer: ['Der Preis ist kalkuliert. Zeigen Sie mir Ihre Zahlen.', 'Letzte Einheit im Projekt, wir wollen abschließen.'],
    bank: ['Gebote bitte schriftlich. Der Akt liegt seit Monaten.', 'Wir verwerten im Auftrag der Gläubiger.'],
    unwilling: ['Verkaufen? Eigentlich nicht. Aber reden kann man ja.', 'Da müssten Sie mir schon etwas bieten.'],
  },
  insult: ['Das ist wohl ein Scherz.', 'Für das Geld bekommen Sie den Fahrradkeller.', 'So brauchen wir nicht weiterreden.'],
  counter: ['Da müssen Sie mir noch ein Stück entgegenkommen.', 'Wir kommen uns näher.', 'Mein letztes Wort ist das noch nicht.', 'Hm. Ich geh ein Stück mit.'],
  close: ['Fast. Noch ein kleiner Schritt.', 'Sie sind nah dran, ich spür es.'],
  accept: ['Einverstanden. Handschlag drauf!', 'Gut, dann machen wir das so.', 'Abgemacht. Der Notar meldet sich.'],
  walk: ['Danke, aber das wird nichts mit uns.', 'Ich verkauf lieber an jemand anderen.', 'Schade um die Zeit. Auf Wiedersehen.'],
  argGood: ['Da haben Sie einen Punkt.', 'Das hör ich gern.', 'Ja, das stimmt schon.'],
  argBad: ['Das tut hier nichts zur Sache.', 'Damit kommen Sie bei mir nicht weit.', 'Den Schmäh kenn ich.'],
};

export function openTalk(state, listing) {
  if (listing.talk) return listing.talk;
  listing.talk = { round: 0, mood: listing.motive === 'unwilling' ? 40 : 58, patience: listing.patience, ask: listing.ask, reserve: listing.reserve, offers: [], used: [], cashOnly: false, over: false, log: [{ who: 'seller', text: pick(state, LINES.open[listing.motive]) }] };
  return listing.talk;
}

/** Argument ausspielen. Kostet eine halbe Runde Geduld, wirkt je nach Motiv. */
export function useArgument(state, listing, key) {
  const talk = openTalk(state, listing), arg = ARGUMENTS[key], p = state.properties[listing.propertyId];
  if (talk.over) return { ok: false, error: 'Das Gespräch ist beendet.' };
  if (talk.used.includes(key)) return { ok: false, error: 'Dieses Argument hast du schon gebracht.' };
  const known = p.defects.filter((d) => d.known);
  if (arg.needs === 'defects' && !known.length) return { ok: false, error: 'Du kennst keine Mängel. Ein Gutachten hilft.' };
  if (arg.needs === 'cash' && state.player.cash < talk.reserve * 0.9) return { ok: false, error: 'So viel Geld hast du nicht am Konto.' };
  if (arg.final) return { ok: false, error: 'Das letzte Angebot braucht einen Preis.' };
  talk.used.push(key);
  let drop = arg.drop[listing.motive] ?? 0;
  if (key === 'defects') drop *= clamp((known.reduce((a, d) => a + d.cost, 0) * 1.1) / listing.ask, 0.01, 0.16);
  if (arg.cyclical) drop *= state.market.sentiment < -0.2 ? 1.6 : state.market.sentiment > 0.4 ? -0.3 : 0.7;
  const good = drop >= 0.015;
  const mood = (arg.mood[listing.motive] ?? arg.mood.default) + (good ? 3 : -5);
  talk.reserve *= 1 - drop;
  talk.mood = clamp(talk.mood + mood, 0, 100);
  if (!good) talk.patience -= 1;
  if (key === 'cash') talk.cashOnly = true;
  if (good) talk.ask = Math.max(round(talk.ask * (1 - drop * 0.6)), round(talk.reserve));
  const text = pick(state, good ? LINES.argGood : LINES.argBad);
  talk.log.push({ who: 'you', text: arg.text, argument: key }, { who: 'seller', text, good });
  return finishRound(state, listing, talk, { ok: true, status: 'argument', good, text });
}

/** Preisangebot. final = Ultimatum. */
export function makeOffer(state, listing, price, final = false) {
  const talk = openTalk(state, listing);
  if (talk.over) return { ok: false, error: 'Das Gespräch ist beendet.' };
  price = Math.round(price);
  if (!(price > 0)) return { ok: false, error: 'Bitte einen Preis nennen.' };
  if (talk.offers.length && price < talk.offers.at(-1)) return { ok: false, error: 'Unter dein letztes Angebot kannst du nicht gehen.' };
  talk.round++;
  talk.offers.push(price);
  talk.log.push({ who: 'you', price, final });
  if (final) talk.reserve *= 1 - (ARGUMENTS.ultimatum.drop[listing.motive] ?? 0);
  const accept = (p) => {
    talk.over = true;
    const text = pick(state, LINES.accept);
    talk.log.push({ who: 'seller', text, good: true });
    const deal = createDeal(state, { propertyId: listing.propertyId, price: p, source: listing.private ? 'direct' : 'listing', seller: listing.seller, listingId: listing.id, cashOnly: talk.cashOnly });
    return { ok: true, status: 'accepted', price: p, text, deal, mood: talk.mood, ask: talk.ask };
  };
  if (price >= talk.ask) return accept(Math.min(price, talk.ask));
  const ratio = price / talk.reserve;
  // Knapp über der Schmerzgrenze pokern Verkäufer noch, außer die Stimmung passt
  const eager = 0.25 + (ratio - 1) * 9 + (talk.mood - 50) / 110 + talk.round * 0.1 + (final ? 0.3 : 0);
  if (ratio >= 1 && chance(state, eager)) return accept(price);
  if (final) {
    talk.over = true;
    const text = pick(state, LINES.walk);
    talk.log.push({ who: 'seller', text, good: false });
    listing.until = Math.min(listing.until, state.month + 1); listing.closed = true;
    return { ok: true, status: 'walkaway', text, mood: talk.mood, ask: talk.ask };
  }
  let text;
  if (ratio < 0.86) { talk.mood = clamp(talk.mood - 24, 0, 100); talk.patience -= 2; text = pick(state, LINES.insult); }
  else {
    talk.patience -= 1;
    talk.mood = clamp(talk.mood + (ratio > 0.97 ? 5 : -4), 0, 100);
    const give = clamp(0.22 + (talk.mood - 50) / 260 + (ratio - 0.9) * 1.6, 0.06, 0.6);
    const goal = Math.max(talk.reserve * 1.005, price);
    talk.ask = Math.max(round(lerp(talk.ask, goal, give)), round(price + 500));
    text = pick(state, ratio > 0.97 ? LINES.close : LINES.counter);
  }
  talk.log.push({ who: 'seller', text, price: talk.ask, good: ratio > 0.93 });
  return finishRound(state, listing, talk, { ok: true, status: 'counter', text });
}

function finishRound(state, listing, talk, result) {
  if (talk.patience <= 0 || talk.mood <= 4) {
    talk.over = true; listing.closed = true; listing.until = Math.min(listing.until, state.month + 1);
    const text = pick(state, LINES.walk);
    talk.log.push({ who: 'seller', text, good: false });
    return { ...result, status: 'walkaway', text, mood: talk.mood, ask: talk.ask, patience: 0 };
  }
  return { ...result, mood: talk.mood, ask: talk.ask, patience: talk.patience };
}

/** Eigentümer eines nicht inserierten Hauses anfragen. */
export function approachOwner(state, p) {
  const pl = state.player;
  if (pl.level < 2) return { ok: false, error: 'Eigentümer direkt anfragen geht ab Stufe 2.' };
  if (p.owner === 'player') return { ok: false, error: 'Gehört dir schon.' };
  if (state.listings.some((l) => l.propertyId === p.id)) return { ok: false, error: 'Dieses Objekt ist bereits inseriert.' };
  if (state.month - p.approachedAt < 12) return { ok: false, error: 'Hier hast du erst kürzlich angefragt. Lass Gras darüber wachsen.' };
  p.approachedAt = state.month;
  book(state, 'fee', -400);
  const rival = state.rivals.find((r) => r.id === p.owner);
  const yes = chance(state, rival ? (rival.stress > 0.6 ? 0.8 : 0.3) : 0.42 + pl.reputation * 0.003);
  if (!yes) return { ok: true, status: 'refused', text: rival ? `${rival.name}: „Unverkäuflich. Zumindest für Sie.“` : 'Der Eigentümer hat höflich abgelehnt.' };
  const l = createListing(state, p, rival?.stress > 0.6 ? 'distress' : 'unwilling', 3);
  if (rival) { l.seller = rival.person; l.private = true; }
  l.private = true;
  state.listings.push(l);
  return { ok: true, status: 'talking', text: `${l.seller} ist gesprächsbereit.`, listing: l };
}

// ── Kaufabwicklung ──────────────────────────────────────────────────────────

export function createDeal(state, d) {
  const deal = { id: `D${++state.serial}`, until: state.month + 2, cashOnly: false, ...d };
  state.deals.push(deal);
  return deal;
}

/** Übersicht für den Finanzierungsdialog. */
export function dealQuote(state, deal, loanAmount = 0) {
  const costs = buyingCosts(state, deal.price, deal.source);
  const sum = costs.reduce((a, c) => a + c.amount, 0), loanFee = Math.round(loanAmount * LOAN_FEE);
  const vadium = deal.vadium ?? 0;
  return { price: deal.price, costs, costSum: sum, loanFee, vadium, total: deal.price + sum + loanFee, equity: deal.price + sum + loanFee - loanAmount - vadium, offers: deal.cashOnly ? [] : loanOffers(state, { propertyId: deal.propertyId, price: deal.price, purpose: 'purchase' }) };
}

/** financing: null (bar) oder { bankId, amount, rateKind:'variable'|'fix', years } */
export function closeDeal(state, dealId, financing) {
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Dieser Kauf ist nicht mehr offen.' };
  const amount = financing?.amount ?? 0, q = dealQuote(state, deal, amount), pl = state.player;
  if (amount && deal.cashOnly) return { ok: false, error: 'Du hast Barzahlung zugesagt.' };
  const offer = amount ? q.offers.find((o) => o.bankId === financing.bankId) : null;
  if (amount && (!offer || !offer.approved)) return { ok: false, error: offer?.reasons[0] ?? 'Diese Bank finanziert das nicht.' };
  if (amount && amount > offer.max) return { ok: false, error: 'So viel gibt dir die Bank nicht.' };
  if (pl.cash < q.equity) return { ok: false, error: 'Dafür fehlt dir Eigenkapital.' };
  const p = state.properties[deal.propertyId], prev = p.owner;
  if (amount) createLoan(state, { ...financing, propertyId: p.id }, offer);
  book(state, 'purchase', -(deal.price - (deal.vadium ?? 0)));
  book(state, 'fee', -q.costSum);
  pl.year.fee += q.costSum + q.loanFee; // Nebenkosten werden aktiviert, nicht sofort abgesetzt
  const rival = state.rivals.find((r) => r.id === prev);
  if (rival) { const pay = deal.price; rival.cash += pay; const debt = Math.min(rival.debt, pay * 0.6); rival.debt -= debt; rival.cash -= debt; }
  Object.assign(p, { owner: 'player', purchase: { month: state.month, price: deal.price, costs: q.costSum + q.loanFee }, basis: deal.price + q.costSum + q.loanFee, total: 0, inspected: 2, sale: null, rentLevel: 1, applicants: [], advertised: false });
  p.defects.forEach((d) => { if (d.known === undefined) d.known = false; });
  if (TYPES[p.type].single && p.type !== 'plot') p.tenant = p.occupied ? { name: 'Bestandsmieter', trait: 'quiet', job: 'seit Jahren im Haus', reliability: 0.95, mood: 60, since: state.month - 40, until: state.month + int(state, 10, 40), wear: 1, portrait: Math.floor(rand(state) * 1e6) } : null;
  state.deals = state.deals.filter((d) => d !== deal);
  state.listings = state.listings.filter((l) => l.propertyId !== p.id);
  pl.stats.bought++;
  pl.stats.bestDeal = Math.max(pl.stats.bestDeal, valueOf(state, p) - deal.price);
  return { ok: true, propertyId: p.id, text: `${p.address} gehört jetzt dir.` };
}

export function cancelDeal(state, dealId) {
  const deal = state.deals.find((d) => d.id === dealId);
  if (!deal) return { ok: false, error: 'Dieser Kauf ist nicht mehr offen.' };
  state.deals = state.deals.filter((d) => d !== deal);
  state.listings = state.listings.filter((l) => l.id !== deal.listingId);
  state.player.credit = clamp(state.player.credit - (deal.vadium ? 12 : 4), 0, 100);
  return { ok: true, text: deal.vadium ? 'Rücktritt. Das Vadium ist verloren.' : 'Du bist vom Kauf zurückgetreten.' };
}

export function stepDeals(state) {
  for (const d of [...state.deals]) if (state.month > d.until) { cancelDeal(state, d.id); notify(state, 'bad', 'Kauf geplatzt: Du hast nicht rechtzeitig finanziert.', d.propertyId); }
}

/** Höchster Preis, den der Spieler inkl. Nebenkosten derzeit stemmen kann. */
export function affordablePrice(state, p, source = 'listing') {
  const c = buyingCostRate(state, source), cash = Math.max(0, state.player.cash), v = valueOf(state, p, { known: false });
  let best = cash / (1 + c);
  for (const o of loanOffers(state, { propertyId: p.id, price: v * 1.4, purpose: 'purchase' })) {
    if (!o.approved || o.bankId === 'blitz') continue;
    const cap = Math.min(o.max, v * 1.02 * o.ltv);
    const byRatio = cash / (1 + c - o.ltv * (1 - LOAN_FEE)), byCap = (cash + cap * (1 - LOAN_FEE)) / (1 + c);
    best = Math.max(best, Math.min(byRatio, byCap));
  }
  return Math.floor(best / 1000) * 1000;
}

// ── Verkauf ─────────────────────────────────────────────────────────────────

export function offerForSale(state, p, ask) {
  if (p.works || p.construction) return { ok: false, error: 'Während der Bauarbeiten nicht möglich.' };
  p.sale = { ask: Math.round(ask), since: state.month, offers: p.sale?.offers ?? [] };
  return { ok: true, text: `${p.address} ist inseriert.` };
}
export const quickSalePrice = (state, p) => round(valueOf(state, p) * (0.86 + state.market.sentiment * 0.035), 1000);

export function saleQuote(state, p, price) {
  const fee = Math.round(price * (state.player.team.broker ? 0.008 : SELL_FEE));
  const debt = loanOf(state, p.id).reduce((a, l) => a + l.balance, 0);
  const penalty = loanOf(state, p.id).reduce((a, l) => a + (l.kind === 'fix' && state.month < l.fixUntil ? l.balance * 0.01 : 0), 0);
  return { price, fee, debt, penalty: Math.round(penalty), gain: price - fee - p.basis, payout: price - fee - debt - penalty };
}

export function sellProperty(state, p, price, buyer = 'private') {
  if (p.works || p.construction) return { ok: false, error: 'Während der Bauarbeiten nicht möglich.' };
  const q = saleQuote(state, p, price);
  if (state.player.cash + q.payout < 0) return { ok: false, error: 'Der Erlös deckt den Kredit nicht.' };
  book(state, 'sale', price); book(state, 'fee', -q.fee); state.player.year.fee += q.fee;
  for (const l of loanOf(state, p.id)) { if (l.kind === 'fix' && state.month < l.fixUntil) book(state, 'fee', -Math.round(l.balance * 0.01)); book(state, 'principal', -l.balance); }
  state.player.loans = state.player.loans.filter((l) => l.propertyId !== p.id);
  state.player.yearGain += q.gain;
  state.player.stats.sold++; state.player.stats.saleGain += q.gain;
  state.player.stats.bestFlip = Math.max(state.player.stats.bestFlip, q.gain);
  Object.assign(p, { owner: buyer, purchase: null, basis: 0, sale: null, tenant: null, applicants: [], advertised: false, dontRenew: false, upkeep: 'normal', inspected: 1, approachedAt: state.month });
  const r = state.rivals.find((x) => x.id === buyer);
  if (r) { r.cash -= price * 0.5; r.debt += price * 0.5; }
  return { ok: true, gain: q.gain, text: `Verkauft um € ${price.toLocaleString('de-AT')}.` };
}

const BUYERS = ['Anlegerpaar Fuchs', 'Pensionsfonds Alpenrente', 'Dr. Iris Kern', 'Familie Yıldız', 'Family Office Brandt', 'Arztpraxis Dr. Lehner', 'Stiftung St. Marien', 'Privatier Götz'];
export function stepSales(state) {
  for (const p of Object.values(state.properties)) {
    if (p.owner !== 'player' || !p.sale) continue;
    p.sale.offers = p.sale.offers.filter((o) => o.until >= state.month);
    const v = valueOf(state, p, { known: false }), ratio = p.sale.ask / v;
    const demand = state.market.districts[p.district].demand * (1 + state.market.sentiment * 0.35);
    const size = v > 3e6 ? 0.7 : v > 1e6 ? 0.85 : 1;
    const prob = clamp(0.62 * demand * size * Math.exp(-Math.max(0, ratio - 0.97) * 9) + (state.player.team.broker ? 0.18 : 0), 0.01, 0.95);
    if (p.sale.offers.length < 3 && chance(state, prob)) {
      const price = round(Math.min(p.sale.ask * (chance(state, 0.12 + state.market.sentiment * 0.1) ? range(state, 1, 1.04) : 1), v * range(state, 0.93, 1.07) * (1 + state.market.sentiment * 0.03)), 1000);
      p.sale.offers.push({ id: `O${++state.serial}`, buyer: pick(state, BUYERS), price, until: state.month + 2 });
      notify(state, 'info', `Kaufangebot für ${p.address}`, p.id);
    }
  }
}

// ── Zwangsversteigerung ─────────────────────────────────────────────────────

export function stepAuctions(state) {
  const live = [];
  state.auctions = state.auctions.filter((a) => a.status !== 'done' || state.month - a.month < 6);
  for (const a of state.auctions) {
    if (a.status !== 'announced' || state.month < a.month) continue;
    if (a.registered) { a.status = 'ready'; live.push(a.id); } else resolveWithoutPlayer(state, a);
  }
  const open = state.auctions.filter((a) => a.status === 'announced').length;
  const p = { crisis: 0.5, cooling: 0.3, stable: 0.2, boom: 0.13, recovery: 0.24 }[state.market.phase];
  if (state.player.level >= 2 && open < 3 && chance(state, p)) announceAuction(state);
  return live;
}

export function announceAuction(state, propertyId = null, reason = null) {
  const busy = new Set([...state.listings.map((l) => l.propertyId), ...state.auctions.filter((a) => a.status !== 'done').map((a) => a.propertyId)]);
  const worth = Math.max(150_000, netWorth(state));
  const pool = Object.values(state.properties).filter((p) => p.owner === 'private' && !busy.has(p.id) && !p.construction && p.type !== 'plot' && valueOf(state, p) < worth * 4 && valueOf(state, p) > worth * 0.15);
  const p = propertyId ? state.properties[propertyId] : pool.length ? pick(state, pool) : null;
  if (!p) return null;
  const appraisal = round(valueOf(state, p, { known: false }) * range(state, 0.95, 1.05), 1000);
  const a = { id: `A${++state.serial}`, propertyId: p.id, appraisal, minBid: round(appraisal / 2, 1000), vadium: round(appraisal * 0.1, 1000), month: state.month + int(state, 1, 3), status: 'announced', registered: false, reason: reason ?? pick(state, ['Exekution nach Privatkonkurs', 'Insolvenz eines Bauträgers', 'Rückständige Kredite', 'Aufgelöste Verlassenschaft']), live: null, result: null };
  state.auctions.push(a);
  addNews(state, [`Zwangsversteigerung: ${p.address}`, `Schätzwert € ${appraisal.toLocaleString('de-AT')}, geringstes Gebot die Hälfte. Das Bezirksgericht bittet um Anmeldung.`, 'neutral'], p.district);
  return a;
}

export function registerAuction(state, a) {
  if (a.status !== 'announced') return { ok: false, error: 'Die Anmeldung ist geschlossen.' };
  if (a.registered) return { ok: false, error: 'Du bist schon angemeldet.' };
  if (state.player.cash < a.vadium) return { ok: false, error: 'Für das Vadium fehlt dir das Geld.' };
  book(state, 'purchase', -a.vadium); a.registered = true;
  return { ok: true, text: `Vadium hinterlegt. Termin: in ${Math.max(1, a.month - state.month)} Monat${a.month - state.month > 1 ? 'en' : ''}.` };
}

function bidders(state, a) {
  const p = state.properties[a.propertyId], truth = valueOf(state, p), mood = 1 + state.market.sentiment * 0.07;
  const list = [];
  for (const r of state.rivals) {
    const def = RIVALS[r.id];
    if (r.bankrupt || !def.types.includes(p.type) || r.cash < a.appraisal * 0.45 || p.owner === r.id) continue;
    if (chance(state, def.likes.includes(p.district) ? 0.85 : 0.35)) list.push({ id: r.id, name: r.person, color: def.color, limit: Math.min(truth * range(state, ...def.limit) * mood, r.cash * 2), nerve: def.leverage, active: true });
  }
  const names = ['Bieter mit Hut', 'Dame in Grün', 'Anwalt am Telefon', 'Herr mit Aktentasche', 'Junges Paar', 'Der Schweigsame'];
  const n = int(state, 1, 3), off = int(state, 0, 5);
  for (let i = 0; i < n; i++) list.push({ id: `x${i}`, name: names[(off + i) % names.length], color: '#6b6f76', limit: truth * range(state, 0.62, 0.93) * mood, nerve: range(state, 0.2, 0.8), active: true });
  return list;
}

function resolveWithoutPlayer(state, a) {
  const p = state.properties[a.propertyId], list = bidders(state, a).sort((x, y) => y.limit - x.limit);
  const price = Math.max(a.minBid, Math.min(list[0]?.limit ?? 0, (list[1]?.limit ?? a.minBid) * 1.02));
  a.status = 'done'; a.result = { winner: list[0]?.name ?? null, price: round(price, 1000) };
  awardTo(state, p, list[0], a.result.price);
}
function awardTo(state, p, bidder, price) {
  const r = state.rivals.find((x) => x.id === bidder?.id);
  p.owner = r ? r.id : 'private';
  if (r) { r.cash -= price * 0.45; r.debt += price * 0.55; }
}

/** Startet die Live-Versteigerung (Status ready → live). */
export function openAuction(state, a) {
  if (a.status === 'live') return a.live;
  if (a.status !== 'ready') return null;
  a.status = 'live';
  a.live = { price: a.minBid, leader: null, going: 0, bidders: bidders(state, a), log: [], step: auctionStepSize(a.minBid) };
  return a.live;
}
export const auctionStepSize = (price) => (price < 150_000 ? 2500 : price < 400_000 ? 5000 : price < 1_200_000 ? 10_000 : price < 4_000_000 ? 25_000 : 50_000);
export function auctionMaxBid(state, a) {
  return Math.max(0, affordablePrice({ ...state, player: { ...state.player, cash: state.player.cash + (a.registered ? a.vadium : 0) } }, state.properties[a.propertyId], 'auction'));
}

export function playerBid(state, a, amount) {
  const l = a.live;
  if (a.status !== 'live') return { ok: false, error: 'Die Versteigerung läuft nicht.' };
  if (l.leader === 'player') return { ok: false, error: 'Du führst bereits.' };
  const min = l.leader ? l.price + l.step : l.price;
  if (amount < min) return { ok: false, error: 'Das Gebot ist zu niedrig.' };
  if (amount > auctionMaxBid(state, a)) return { ok: false, error: 'Mehr kannst du nicht finanzieren.' };
  const jump = (amount - min) / Math.max(1, l.price);
  l.price = amount; l.leader = 'player'; l.going = 0; l.step = auctionStepSize(amount);
  // Ein Sprunggebot schüchtert nervöse Bieter ein
  for (const b of l.bidders) if (b.active && jump > 0.05 && chance(state, clamp(jump * 2.4 * (1 - b.nerve), 0, 0.5))) b.active = false;
  l.log.push({ who: 'player', name: 'Du', amount });
  return { ok: true };
}

/** Ein Takt im Saal (die Oberfläche ruft ihn etwa jede Sekunde auf). */
export function auctionTick(state, a) {
  const l = a.live;
  if (a.status !== 'live') return { type: 'idle' };
  const next = l.leader ? l.price + l.step : l.price;
  for (const b of l.bidders) if (b.active && b.limit < next && b.id !== l.leader) b.active = false;
  const willing = l.bidders.filter((b) => b.active && b.id !== l.leader);
  const heat = willing.length ? Math.max(...willing.map((b) => clamp((b.limit - next) / b.limit * 3 + 0.35, 0.12, 0.9))) : 0;
  if (willing.length && chance(state, heat * (l.going === 2 ? 0.75 : 0.9))) {
    const b = pick(state, willing);
    const jump = chance(state, b.nerve * 0.25) ? int(state, 2, 4) : 1;
    const amount = Math.min(l.leader ? l.price + l.step * jump : l.price + (jump - 1) * l.step, Math.max(next, round(b.limit, 500)));
    l.price = amount; l.leader = b.id; l.going = 0; l.step = auctionStepSize(amount);
    l.log.push({ who: b.id, name: b.name, amount });
    return { type: 'bid', who: b.id, name: b.name, amount };
  }
  l.going++;
  if (l.going < 3) return { type: 'going', n: l.going };
  a.status = 'done';
  const p = state.properties[a.propertyId];
  if (l.leader === 'player') {
    a.result = { winner: 'player', price: l.price };
    const deal = createDeal(state, { propertyId: p.id, price: l.price, source: 'auction', seller: 'Bezirksgericht Marienbruck', vadium: a.vadium, until: state.month + 1 });
    state.player.stats.auctions++;
    return { type: 'sold', who: 'player', amount: l.price, deal };
  }
  if (a.registered) book(state, 'purchase', a.vadium);
  if (!l.leader) { a.result = { winner: null, price: 0 }; return { type: 'unsold' }; }
  const b = l.bidders.find((x) => x.id === l.leader);
  a.result = { winner: b.name, price: l.price };
  awardTo(state, p, b, l.price);
  return { type: 'sold', who: b.id, name: b.name, amount: l.price };
}
export const motiveInfo = (l) => MOTIVES[l.motive];
export const portraitSeed = (x) => hash01(x);

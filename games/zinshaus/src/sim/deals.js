/** Verhandlung, Kauf, Verkauf und Zwangsversteigerung. */
import { ARGUMENTS, MOTIVES, SELL_FEE, RIVALS, TYPES, LOAN_FEE } from './constants.js';
import { range, int, pick, chance, clamp, lerp } from './rng.js';
import { valueOf } from './property.js';
import { book, capitalize, buyingCosts, buyingCostRate, loanOffers, checkLoan, createLoan, loanOf, debtOn, prepayPenalty, netWorth } from './bank.js';
import { createListing } from './market.js';
import { sittingTenant } from './tenants.js';
import { addNews, notify } from './news.js';
import { eur, dateLabel } from './format.js';

const round = (x, step = 500) => Math.round(x / step) * step;
const roundUp = (x, step = 500) => Math.ceil(x / step - 1e-9) * step;
/** Jedes weitere gute Argument zieht weniger als das vorige. */
const FADING = [1, 0.7, 0.5, 0.35, 0.25, 0.2];

// ── Verhandlung ─────────────────────────────────────────────────────────────

/** Der erste Satz am Tisch: any passt überall, house nur, wo etwas steht, plot nur am Baugrund. */
const OPENERS = {
  heirs: {
    any: ['Wir sind zu dritt, und jeder will etwas anderes. Machen Sie uns ein ordentliches Angebot.', 'Mama hätte gewollt, dass es schnell geht.', 'Meine Schwester sitzt in Graz, mein Bruder am Telefon. Reden Sie ruhig laut.', 'Wir haben uns heuer genau einmal geeinigt. Auf Sie als Termin um drei.'],
    house: ['Das Geschirr ist schon aufgeteilt. Jetzt fehlt nur noch das Haus drumherum.', 'Seit der Verlassenschaft waren wir zweimal hier. Einmal davon hat der Schlüssel gepasst.'],
    plot: ['Der Papa wollte immer bauen. Wir wollen immer noch nicht.', 'Drei Geschwister, eine Wiese. Mähen wollte sie nie jemand.'],
  },
  distress: {
    any: ['Ich sag es offen: Ich brauch das Geld. Aber verschenken kann ich es auch nicht.', 'Wenn Sie rasch sind, werden wir uns einig.', 'Die Bank hat mir eine Frist gesetzt. Ich setz Ihnen keine, aber beeilen Sie sich.', 'Mein Anwalt sagt, ich soll nicht zeigen, dass es eilt. Es eilt.'],
    house: ['Ich zieh am Ersten aus. So oder so.', 'Nehmen Sie die Vorhänge dazu, wenn es nur schnell geht.'],
    plot: ['Der Grund war als Reserve gedacht. Jetzt ist die Reserve dran.', 'Ich wollte hier einmal ein Haus bauen. Jetzt will ich eine Überweisung.'],
  },
  flipper: {
    any: ['Schauen Sie sich um. Zu dem Preis finden Sie nichts Vergleichbares.', 'Ich hab noch zwei andere Interessenten, nur dass Sie es wissen.', 'Lage, Lage, Lage. Das hab ich mir auf die Visitkarte drucken lassen.', 'Unter uns: In einem Jahr zahlen Sie das Doppelte. Sagt mein Bauch.'],
    house: ['Neue Türschnallen, frisch gestrichen, praktisch ein anderes Haus.', 'Achten Sie auf das Licht. Das Licht war das Teuerste.'],
    plot: ['Hier sehen Sie eine Wiese. Ich seh sechs Stockwerke.', 'Baugrund wächst nicht nach. Das Unkraut schon, aber das ist inklusive.'],
  },
  sentimental: {
    any: ['Mir ist nicht egal, wer das bekommt.', 'Setzen Sie sich. Zuerst trinken wir einen Kaffee, dann reden wir über Geld.', 'Ich hab lange überlegt, ob ich überhaupt verkaufe. Eigentlich überleg ich noch.', 'Mein Großvater hat das gekauft. Er hat drei Tage lang gehandelt.'],
    house: ['Hier hab ich Stiegensteigen gelernt. Passen Sie mir gut darauf auf?', 'Am Türstock sieht man noch, wie groß ich mit sieben war.'],
    plot: ['Hier hab ich Radfahren gelernt, zwischen den Maulwurfshügeln. Passen Sie mir gut darauf auf?', 'Der Marillenbaum da hinten ist so alt wie ich. Er trägt noch.'],
  },
  developer: {
    any: ['Der Preis ist kalkuliert. Zeigen Sie mir Ihre Zahlen.', 'Am Quartalsende will ich das aus den Büchern haben. Heute ist nicht Quartalsende.', 'Ich hab eine Tabelle, Sie haben hoffentlich auch eine.', 'Emotionen verrechnen wir extra.'],
    house: ['Letzte Einheit im Projekt, wir wollen abschließen.', 'Zwei Jahre hat das am Plan besser ausgesehen. In echt ist es dafür da.'],
    plot: ['Wir hätten hier selber gebaut, aber der Kran steht woanders.', 'Das Projekt dazu gab es schon. Die Finanzierung nicht.'],
  },
  bank: {
    any: ['Gebote bitte schriftlich. Der Akt liegt seit Monaten.', 'Wir verwerten im Auftrag der Gläubiger.', 'Ich darf Ihnen keinen Kaffee anbieten, das wäre ein Naturalrabatt.', 'Mein Vorgesetzter möchte eine Zahl. Ich möchte Mittagspause.'],
    house: ['Die Schlüssel sind im Kuvert. Welcher wofür, steht nicht im Akt.', 'Besichtigt haben wir es nie. Bewertet schon.'],
    plot: ['Laut Akt steht hier ein Haus. Laut Foto nicht. Wir gehen vom Foto aus.', 'Eine Wiese macht im Depot nichts als Arbeit.'],
  },
  unwilling: {
    any: ['Verkaufen? Eigentlich nicht. Aber reden kann man ja.', 'Da müssten Sie mir schon etwas bieten.', 'Sie sind heuer schon der Dritte. Die anderen zwei hab ich nicht hereingelassen.', 'Ich hör Ihnen zu. Das ist noch kein Ja.'],
    house: ['Ich bin zufrieden hier. Überzeugen Sie mich vom Gegenteil.', 'Das Haus und ich, wir haben uns aneinander gewöhnt.'],
    plot: ['Die Wiese isst kein Brot. Warum sollt ich sie hergeben?', 'Ich sitz da am Abend gern und schau. Was zahlt man heute fürs Schauen?'],
  },
};
const opener = (state, motive, p) => pick(state, [...OPENERS[motive].any, ...OPENERS[motive][p.type === 'plot' ? 'plot' : 'house']]);
const LINES = {
  insult: ['Das ist wohl ein Scherz.', 'Für das Geld bekommen Sie den Zaun. Einen Teil davon.', 'So brauchen wir nicht weiterreden.', 'Das vergess ich jetzt freundlicherweise.'],
  counter: ['Da müssen Sie mir noch ein Stück entgegenkommen.', 'Wir kommen uns näher.', 'Mein letztes Wort ist das noch nicht.', 'Hm. Ich geh ein Stück mit.'],
  close: ['Fast. Noch ein kleiner Schritt.', 'Sie sind nah dran, ich spür es.'],
  accept: ['Einverstanden. Handschlag drauf!', 'Gut, dann machen wir das so.', 'Abgemacht. Der Notar meldet sich.'],
  walk: ['Danke, aber das wird nichts mit uns.', 'Ich verkauf lieber an jemand anderen.', 'Schade um die Zeit. Auf Wiedersehen.'],
  argGood: ['Da haben Sie einen Punkt.', 'Das hör ich gern.', 'Ja, das stimmt schon.'],
  stuck: ['Das haben Sie schon gesagt.', 'Wegen der paar Euro steh ich nicht vom Sessel auf.', 'Und was ist daran jetzt neu?'],
  argBad: ['Das tut hier nichts zur Sache.', 'Damit kommen Sie bei mir nicht weit.', 'Den Schmäh kenn ich.'],
};

export function openTalk(state, listing) {
  if (listing.talk) return listing.talk;
  listing.talk = { round: 0, mood: listing.motive === 'unwilling' ? 40 : 58, patience: listing.patience, startAsk: listing.ask, ask: listing.ask, reserve: listing.reserve, offers: [], used: [], cashOnly: false, over: false, log: [{ who: 'seller', text: opener(state, listing.motive, state.properties[listing.propertyId]) }] };
  return listing.talk;
}

/** Chance, dass ein Argument zieht: Motiv, bei der Marktlage die Konjunktur, bei Mängeln deren Gewicht. */
function argumentOdds(state, listing, key, known) {
  const base = ARGUMENTS[key].odds[listing.motive];
  return clamp(base - (ARGUMENTS[key].cyclical ? state.market.sentiment * 0.35 : 0) + (key === 'defects' ? clamp(known.reduce((a, d) => a + d.cost, 0) / listing.ask, 0, 0.15) : 0), 0.05, 0.95);
}

/** Argument ausspielen: Zieht es, sinkt der Preis und es kostet nichts. Sonst sind Geduld und Laune weg. */
export function useArgument(state, listing, key) {
  const talk = openTalk(state, listing), arg = ARGUMENTS[key], p = state.properties[listing.propertyId];
  if (!arg) return { ok: false, error: 'Unbekanntes Argument.' };
  if (talk.over) return { ok: false, error: 'Das Gespräch ist beendet.' };
  if (talk.used.includes(key)) return { ok: false, error: 'Dieses Argument hast du schon gebracht.' };
  const known = p.defects.filter((d) => d.known);
  if (arg.needs === 'defects' && !known.length) return { ok: false, error: 'Du kennst keine Mängel. Ein Gutachten hilft.' };
  if (arg.needs === 'cash' && state.player.cash < talk.reserve * 0.9) return { ok: false, error: 'So viel Geld hast du nicht am Konto.' };
  if (arg.final) return { ok: false, error: 'Das letzte Angebot braucht einen Preis.' };
  talk.used.push(key);
  const odds = argumentOdds(state, listing, key, known), good = chance(state, odds);
  let drop = good ? Math.max(arg.drop[listing.motive] ?? 0, 0.012) : 0;
  if (key === 'defects') drop *= clamp((known.reduce((a, d) => a + d.cost, 0) * 1.1) / listing.ask, 0.01, 0.16);
  else if (drop > 0) drop *= FADING[talk.used.filter((k) => k !== 'defects').length - 1];
  if (arg.cyclical) drop *= state.market.sentiment < -0.2 ? 1.6 : state.market.sentiment > 0.4 ? 0.5 : 0.7;
  const mood = good ? (arg.mood[listing.motive] ?? arg.mood.default) + 3 : -(6 + (1 - odds) * 16);
  talk.reserve = Math.min(talk.reserve * (1 - drop), talk.ask);
  talk.mood = clamp(talk.mood + mood, 0, 100);
  if (!good) talk.patience -= 1;
  if (key === 'cash' && good) talk.cashOnly = true; // ein Nein bindet niemanden
  if (good) talk.ask = Math.min(talk.ask, Math.max(round(talk.ask * (1 - drop * 0.6)), roundUp(talk.reserve)));
  const text = pick(state, good ? LINES.argGood : LINES.argBad);
  talk.log.push({ who: 'you', text: arg.text, argument: key }, { who: 'seller', text, good });
  return finishRound(state, listing, talk, { ok: true, status: 'argument', good, text });
}

/** Preisangebot. final = Ultimatum. */
export function makeOffer(state, listing, price, final = false) {
  const talk = openTalk(state, listing);
  if (talk.over) return { ok: false, error: 'Das Gespräch ist beendet.' };
  price = Math.round(price);
  if (!(price > 0 && price < 1e10)) return { ok: false, error: 'Bitte einen Preis nennen.' };
  const asked = Math.round(talk.ask); // die Forderung annehmen geht immer, auch wenn sie inzwischen unter dem letzten Angebot liegt
  if (talk.offers.length && price < talk.offers.at(-1) && price < asked) return { ok: false, error: 'Unter dein letztes Angebot kannst du nicht gehen.' };
  const last = talk.offers.at(-1), again = price === last, lazy = last != null && !final && price < last * 1.01; // kaum bewegt
  talk.round++;
  talk.offers.push(price);
  talk.log.push({ who: 'you', price, final });
  if (final) talk.reserve = Math.min(talk.reserve * (1 - (ARGUMENTS.ultimatum.drop[listing.motive] ?? 0)), talk.ask);
  const accept = (p) => {
    talk.over = true;
    const text = pick(state, LINES.accept);
    talk.log.push({ who: 'seller', text, good: true });
    const deal = createDeal(state, { propertyId: listing.propertyId, price: p, source: listing.private ? 'direct' : 'listing', seller: listing.seller, listingId: listing.id, cashOnly: talk.cashOnly });
    return { ok: true, status: 'accepted', price: p, text, deal, mood: talk.mood, ask: talk.ask };
  };
  if (price >= asked) return accept(asked);
  const ratio = price / talk.reserve;
  // Knapp über der Schmerzgrenze pokern Verkäufer noch, außer die Stimmung passt
  const room = clamp((price - talk.reserve) / Math.max(talk.ask - talk.reserve, talk.ask * 0.01), 0, 1);
  const eager = 0.12 + room * 0.55 + (talk.mood - 50) / 150 + (talk.round - 1) * 0.09 + (final ? 0.3 : 0) - (lazy ? 0.4 : 0);
  if (ratio >= 1 && chance(state, clamp(eager, 0.04, 0.92))) return accept(price);
  if (final) {
    talk.over = true;
    const text = pick(state, LINES.walk);
    talk.log.push({ who: 'seller', text, good: false });
    listing.until = Math.min(listing.until, state.month + 1); listing.closed = true;
    return { ok: true, status: 'walkaway', text, mood: talk.mood, ask: talk.ask };
  }
  let text;
  if (ratio < 0.86) { talk.mood = clamp(talk.mood - 24, 0, 100); talk.patience -= 2; text = pick(state, LINES.insult); }
  else if (lazy) { talk.mood = clamp(talk.mood - 6, 0, 100); talk.patience -= again ? 2 : 1; text = pick(state, LINES.stuck); }
  else {
    talk.patience -= 1;
    talk.mood = clamp(talk.mood + (ratio > 0.97 ? 5 : -4), 0, 100);
    const give = clamp(0.22 + (talk.mood - 50) / 260 + (ratio - 0.9) * 1.6, 0.06, 0.6);
    const goal = Math.max(talk.reserve * 1.005, price);
    talk.ask = Math.min(talk.ask, Math.max(round(lerp(talk.ask, goal, give)), roundUp(talk.reserve), roundUp(price + 1)));
    text = pick(state, ratio > 0.97 ? LINES.close : LINES.counter);
  }
  talk.log.push({ who: 'seller', text, price: talk.ask, good: ratio > 0.93 && !lazy });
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
/** Eigentümer direkt anfragen: Kosten und Wartezeit in Monaten. */
export const APPROACH = { fee: 400, pause: 12 };
export function approachOwner(state, p) {
  const pl = state.player;
  if (pl.level < 2) return { ok: false, error: 'Eigentümer direkt anfragen geht ab Stufe 2.' };
  if (p.owner === 'player') return { ok: false, error: 'Gehört dir schon.' };
  if (state.deals.some((d) => d.propertyId === p.id)) return { ok: false, error: 'Hier hast du schon einen Kauf offen.' };
  if (state.listings.some((l) => l.propertyId === p.id)) return { ok: false, error: 'Dieses Objekt ist bereits inseriert.' };
  if (state.auctions.some((a) => a.propertyId === p.id && a.status !== 'done')) return { ok: false, error: 'Das Objekt kommt demnächst unter den Hammer. Der Eigentümer darf nicht mehr verkaufen.' };
  if (p.works || p.construction) return { ok: false, error: 'Hier wird gerade gebaut. Frag nach der Fertigstellung.' };
  if (state.month - p.approachedAt < APPROACH.pause) return { ok: false, error: 'Hier hast du erst kürzlich angefragt. Lass Gras darüber wachsen.' };
  p.approachedAt = state.month;
  book(state, 'fee', -APPROACH.fee);
  const rival = state.rivals.find((r) => r.id === p.owner);
  const yes = chance(state, rival ? (rival.stress > 0.6 ? 0.8 : 0.22 + (rival.regard ?? 0) * 0.003) : 0.42 + pl.reputation * 0.003);
  if (!yes) return { ok: true, status: 'refused', text: rival ? `${rival.name}: „Unverkäuflich. Zumindest für Sie.“` : 'Der Eigentümer hat höflich abgelehnt.' };
  const l = createListing(state, p, rival?.stress > 0.6 ? 'distress' : 'unwilling', 3);
  if (rival) l.seller = rival.person;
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
  const p = state.properties[deal.propertyId], prev = p.owner;
  if (prev === 'player') { state.deals = state.deals.filter((d) => d !== deal); return { ok: false, error: 'Das Objekt gehört dir schon.' }; }
  const amount = Math.round(financing?.amount || 0), q = dealQuote(state, deal, amount), pl = state.player;
  if (amount && deal.cashOnly) return { ok: false, error: 'Du hast Barzahlung zugesagt.' };
  const loan = amount ? checkLoan(q.offers, { ...financing, amount }) : null;
  if (loan?.error) return { ok: false, error: loan.error };
  if (pl.cash < q.equity) return { ok: false, error: 'Dafür fehlt dir Eigenkapital.' };
  if (amount) createLoan(state, { ...financing, amount, propertyId: p.id, purpose: 'purchase' }, loan.offer);
  book(state, 'purchase', -(deal.price - (deal.vadium ?? 0)));
  book(state, 'fee', -q.costSum);
  capitalize(state, q.costSum + q.loanFee); // Nebenkosten werden aktiviert, nicht sofort abgesetzt
  const rival = state.rivals.find((r) => r.id === prev);
  if (rival) { const debt = Math.min(rival.debt, deal.price * 0.6); rival.debt -= debt; rival.cash += deal.price - debt; }
  Object.assign(p, { owner: 'player', purchase: { month: state.month, price: deal.price, costs: q.costSum + q.loanFee }, basis: deal.price + q.costSum + q.loanFee, depreciated: 0, total: 0, inspected: Math.max(1, p.inspected), sale: null, dontRenew: false, rentLevel: 1, applicants: [], advertised: false });
  p.tenant = TYPES[p.type].single && p.occupied ? sittingTenant(state, p) : null;
  state.deals = state.deals.filter((d) => d !== deal);
  state.listings = state.listings.filter((l) => l.propertyId !== p.id);
  // Sicherung: Was verkauft ist, kommt nicht mehr unter den Hammer. Ein hinterlegtes Vadium kommt zurück.
  for (const a of state.auctions) if (a.propertyId === p.id && a.status !== 'done' && a.registered) book(state, 'purchase', a.vadium);
  state.auctions = state.auctions.filter((a) => a.propertyId !== p.id || a.status === 'done');
  pl.stats.bought++;
  pl.stats.bestDeal = Math.max(pl.stats.bestDeal, valueOf(state, p, { known: false }) - deal.price);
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
  for (const d of [...state.deals]) if (state.month > d.until) { const lost = d.vadium; cancelDeal(state, d.id); notify(state, 'bad', `Kauf geplatzt: Du hast nicht rechtzeitig finanziert.${lost ? ` Das Vadium von ${eur(lost)} ist verfallen.` : ''}`, d.propertyId); }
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
  return Math.max(0, Math.floor((best - 1500) / 1000) * 1000); // Rundungen der Bank abfedern
}

// ── Verkauf ─────────────────────────────────────────────────────────────────

export function offerForSale(state, p, ask) {
  if (p.works || p.construction) return { ok: false, error: 'Während der Bauarbeiten nicht möglich.' };
  if (!(ask >= 1000 && ask < 1e10)) return { ok: false, error: 'Bitte einen Preis nennen.' };
  p.sale = { ask: Math.round(ask), since: p.sale?.since ?? state.month, offers: p.sale?.offers ?? [] };
  return { ok: true, text: `${p.address} ist inseriert.` };
}
export const quickSalePrice = (state, p) => round(valueOf(state, p, { known: false }) * (0.85 + state.market.sentiment * 0.035), 1000);

export function saleQuote(state, p, price) {
  const fee = Math.round(price * (state.player.team.broker ? 0.008 : SELL_FEE));
  const debt = debtOn(state, p.id), penalty = loanOf(state, p.id).reduce((a, l) => a + prepayPenalty(state, l), 0);
  const gain = price - fee - p.basis;
  return { price, fee, debt, penalty, gain, taxGain: gain + p.depreciated, payout: price - fee - debt - penalty };
}

/** buyer: 'private' oder Konkurrent. forced: Zwangsverwertung durch die Bank, geht auch mitten im Bau und bei leerem Konto. */
/** Warum ein Verkauf zu diesem Preis gerade nicht geht (null: geht). */
export function saleBlocked(state, p, price) {
  if (p.works || p.construction) return 'Während der Bauarbeiten nicht möglich.';
  const { payout } = saleQuote(state, p, price);
  return payout < 0 && state.player.cash + payout < 0 ? 'Der Erlös deckt den Kredit nicht.' : null;
}
export function sellProperty(state, p, price, buyer = 'private', { forced = false } = {}) {
  const error = forced ? null : saleBlocked(state, p, price), q = saleQuote(state, p, price);
  if (error) return { ok: false, error };
  book(state, 'sale', price); book(state, 'fee', -q.fee); capitalize(state, q.fee);
  if (q.penalty) book(state, 'fee', -q.penalty);
  if (q.debt) book(state, 'principal', -q.debt);
  state.player.loans = state.player.loans.filter((l) => l.propertyId !== p.id);
  state.player.yearGain += q.taxGain;
  state.player.stats.sold++; state.player.stats.saleGain += q.gain;
  state.player.stats.bestFlip = Math.max(state.player.stats.bestFlip, q.gain);
  Object.assign(p, { owner: buyer, purchase: null, basis: 0, depreciated: 0, sale: null, works: null, tenant: null, applicants: [], advertised: false, dontRenew: false, upkeep: 'normal', inspected: 1, soldAt: state.month });
  const r = state.rivals.find((x) => x.id === buyer);
  if (r) { r.cash -= price * 0.5; r.debt += price * 0.5; }
  return { ok: true, gain: q.gain, text: `Verkauft um ${eur(price)}.` };
}

const BUYERS = {
  small: ['Anlegerpaar Fuchs', 'Dr. Iris Kern', 'Familie Yıldız', 'Privatier Götz', 'Ehepaar Novotny', 'Studentin Lena Huber (mit Eltern)', 'Tierärztin Dr. Sandner', 'Familie Okafor'],
  large: ['Pensionsfonds Alpenrente', 'Family Office Brandt', 'Ärztekonsortium Lehner', 'Stiftung St. Marien', 'Privatier Götz', 'Versicherung Donaukreis', 'Geschwister Hartl GmbH'],
};
/** Erstbezug: Für leere, frisch sanierte Wohnungen zahlen Käufer ein Jahr lang mehr. */
export const isFresh = (state, p) => p.type === 'condo' && !p.occupied && !p.works && p.condition >= 85 && state.month - Math.max(p.lastWorks.full ?? -99, p.lastWorks.bath ?? -99) <= 15;
/** Was Käufer derzeit im Schnitt bieten. */
export const saleValue = (state, p) => valueOf(state, p, { known: false }) * (isFresh(state, p) ? 1.07 : 1);
/** Chance pro Monat, dass zu diesem Preis jemand bietet. */
export function saleChance(state, p, ask, value = saleValue(state, p)) {
  const demand = state.market.districts[p.district].demand * (1 + state.market.sentiment * 0.35), size = value > 3e6 ? 0.7 : value > 1e6 ? 0.85 : 1;
  return clamp(0.62 * demand * size * Math.exp(-Math.max(0, ask / value - 0.97) * 9) + (state.player.team.broker ? 0.18 : 0), 0.01, 0.95);
}
export function stepSales(state) {
  for (const p of Object.values(state.properties)) {
    if (p.owner !== 'player' || !p.sale) continue;
    p.sale.offers = p.sale.offers.filter((o) => o.until >= state.month);
    const v = saleValue(state, p), prob = saleChance(state, p, p.sale.ask, v);
    if (p.sale.offers.length < 3 && chance(state, prob)) {
      const price = round(Math.min(p.sale.ask * (chance(state, 0.12 + state.market.sentiment * 0.1) ? range(state, 1, 1.04) : 1), v * range(state, 0.93, 1.07) * (1 + state.market.sentiment * 0.03)), 1000);
      p.sale.offers.push({ id: `O${++state.serial}`, buyer: pick(state, v > 1e6 ? BUYERS.large : BUYERS.small), price, until: state.month + 2 });
      notify(state, 'info', `Kaufangebot für ${p.address}`, p.id);
    }
  }
}

// ── Zwangsversteigerung ─────────────────────────────────────────────────────

export function stepAuctions(state) {
  const live = [];
  state.auctions = state.auctions.filter((a) => a.status !== 'done' || state.month - a.month < 6);
  for (const a of state.auctions) {
    if (a.status === 'live') while (a.status === 'live') auctionTick(state, a); // wer den Saal verlässt, bietet nicht mehr mit
    if (a.status === 'ready') { a.registered = false; book(state, 'purchase', a.vadium); notify(state, 'info', `Die Versteigerung von ${state.properties[a.propertyId].address} lief ohne dich. Das Vadium ist zurück.`, a.propertyId); resolveWithoutPlayer(state, a); }
    if (a.status !== 'announced' || state.month < a.month) continue;
    if (a.registered) { a.status = 'ready'; live.push(a.id); } else resolveWithoutPlayer(state, a);
  }
  // Der erste leistbare Termin kommt spätestens drei Monate nach Stufe 2
  if (state.player.level >= 2 && !state.flags.auctioned) announceAuction(state, null, null, { needed: true, delay: int(state, 1, 2) });
  const open = state.auctions.filter((a) => a.status === 'announced').length;
  const p = { crisis: 0.5, cooling: 0.3, stable: 0.2, boom: 0.13, recovery: 0.24 }[state.market.phase];
  if (state.player.level >= 2 && open < 3 && chance(state, p)) announceAuction(state);
  return live;
}

/** Kann der Spieler hier ernsthaft mitbieten? Unter neun Zehnteln des Werts geht selten etwas weg. */
const winnable = (state, p) => { const v = valueOf(state, p, { known: false }); return state.player.cash > v * 0.11 && affordablePrice(state, p, 'auction') > v * 0.9; };
/** Zufälliges Objekt aus der Liste, bei dem der Spieler mitbieten kann. */
function reachable(state, pool) {
  const list = [...pool];
  for (let i = 0; i < 60 && list.length; i++) { const [p] = list.splice(int(state, 0, list.length - 1), 1); if (winnable(state, p)) return p; }
  return null;
}
/** Ohne propertyId sucht das Gericht selbst aus, meist etwas, wo der Spieler mitbieten kann. needed: nur dann, sonst gar nichts. delay: Monate bis zum Termin; er steht so auch in der Zeitung. */
export function announceAuction(state, propertyId = null, reason = null, { needed = false, delay = int(state, 1, 3) } = {}) {
  const busy = new Set([...state.listings, ...state.deals].map((x) => x.propertyId).concat(state.auctions.filter((a) => a.status !== 'done').map((a) => a.propertyId)));
  const worth = Math.max(150_000, netWorth(state));
  let p = propertyId ? state.properties[propertyId] : null;
  if (!propertyId) {
    const all = Object.values(state.properties).filter((x) => x.owner === 'private' && !busy.has(x.id) && !x.construction && !x.works && x.type !== 'plot' && state.month - x.soldAt > 12);
    const pool = all.filter((x) => { const v = valueOf(state, x); return v < worth * 4 && v > worth * 0.15; });
    if (needed || chance(state, 0.8)) p = reachable(state, pool) ?? reachable(state, all);
    if (!p && !needed && pool.length) p = pick(state, pool);
  }
  if (!p) return null;
  if (!state.flags.auctioned && p.owner !== 'player' && winnable(state, p)) state.flags.auctioned = state.month;
  const appraisal = round(valueOf(state, p, { known: false }) * range(state, 0.95, 1.05), 1000);
  const a = { id: `A${++state.serial}`, propertyId: p.id, appraisal, minBid: round(appraisal / 2, 1000), vadium: round(appraisal * 0.1, 1000), month: state.month + delay, status: 'announced', registered: false, reason: reason ?? pick(state, ['Exekution nach Privatkonkurs', 'Insolvenz eines Bauträgers', 'Rückständige Kredite', 'Aufgelöste Verlassenschaft']), live: null, result: null };
  state.auctions.push(a);
  addNews(state, [`Zwangsversteigerung: ${p.address}`, `Schätzwert ${eur(appraisal)}, geringstes Gebot die Hälfte. Termin ist im ${dateLabel(a.month)}, das Bezirksgericht bittet um Anmeldung.`, 'neutral'], p.district);
  return a;
}

/** Warum eine Anmeldung aussichtslos ist (null: ist sie nicht). */
export function auctionHurdle(state, a) {
  if (a.status !== 'announced') return null;
  const max = auctionMaxBid(state, a);
  return max < a.minBid ? `Mehr als ${eur(max)} kannst du derzeit nicht finanzieren, das geringste Gebot liegt bei ${eur(a.minBid)}.` : null;
}

export function registerAuction(state, a) {
  if (a.status !== 'announced') return { ok: false, error: 'Die Anmeldung ist geschlossen.' };
  if (a.registered) return { ok: false, error: 'Du bist schon angemeldet.' };
  if (state.player.cash < a.vadium) return { ok: false, error: 'Für das Vadium fehlt dir das Geld.' };
  const hurdle = auctionHurdle(state, a);
  if (hurdle) return { ok: false, error: hurdle };
  book(state, 'purchase', -a.vadium); a.registered = true;
  return { ok: true, text: `Vadium hinterlegt. Termin: ${dateLabel(a.month)}.` };
}

/** Unbekannte im Saal: [wer, von wem] */
const STRANGERS = [['Bieter mit Hut', 'einem Bieter mit Hut'], ['Dame in Grün', 'einer Dame in Grün'], ['Anwalt am Telefon', 'einem Anwalt am Telefon'], ['Herr mit Aktentasche', 'einem Herrn mit Aktentasche'], ['Junges Paar', 'einem jungen Paar'], ['Der Schweigsame', 'dem Schweigsamen']];
/** „Ersteigert von …“ (Dativ) */
const byWhom = (name) => STRANGERS.find(([n]) => n === name)?.[1] ?? name;

/** Beim allerersten Termin rechnen alle im Saal etwas vorsichtiger: Mit einem vernünftigen Limit gewinnt man etwa jedes zweite Mal. Danach gilt der Ernst der Sache. */
const DEBUT = 0.957;
const debut = (state) => !state.player.stats.courts && !state.player.stats.auctions;

function bidders(state, a, tame = false) {
  const p = state.properties[a.propertyId], truth = valueOf(state, p), mood = 1 + state.market.sentiment * 0.07;
  const list = [];
  for (const r of state.rivals) {
    const def = RIVALS[r.id];
    if (r.bankrupt || !def.types.includes(p.type) || r.cash < a.appraisal * 0.45 || p.owner === r.id) continue;
    if (chance(state, def.likes.includes(p.district) ? 0.85 : 0.35)) list.push({ id: r.id, name: r.person, color: def.color, limit: Math.min(truth * range(state, ...def.limit) * mood, r.cash * 2), nerve: def.leverage, active: true });
  }
  const n = int(state, 2, 4), off = int(state, 0, 5);
  for (let i = 0; i < n; i++) list.push({ id: `x${i}`, name: STRANGERS[(off + i) % STRANGERS.length][0], color: '#6b6f76', limit: truth * range(state, 0.72, 1) * mood, nerve: range(state, 0.2, 0.8), active: true });
  if (tame) for (const b of list) b.limit *= DEBUT;
  return list;
}

function resolveWithoutPlayer(state, a) {
  const p = state.properties[a.propertyId], list = bidders(state, a).sort((x, y) => y.limit - x.limit);
  const price = Math.max(a.minBid, Math.min(list[0]?.limit ?? 0, (list[1]?.limit ?? a.minBid) * 1.02));
  a.status = 'done'; a.result = { winner: list[0]?.name ?? null, by: list[0] ? byWhom(list[0].name) : null, price: round(price, 1000) };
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
  a.live = { price: a.minBid, leader: null, going: 0, bidders: bidders(state, a, debut(state)), log: [], step: auctionStepSize(a.minBid) };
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
  if (!(amount >= min)) return { ok: false, error: 'Das Gebot ist zu niedrig.' };
  if (amount > auctionMaxBid(state, a)) return { ok: false, error: 'Mehr kannst du nicht finanzieren.' };
  const jump = (amount - min) / Math.max(1, l.price);
  l.price = amount; l.leader = 'player'; l.going = 0; l.step = auctionStepSize(amount);
  // Ein Sprunggebot schüchtert nervöse Bieter ein
  for (const b of l.bidders) if (b.active && jump > 0.05 && chance(state, clamp(jump * 2.4 * (1 - b.nerve), 0, 0.5))) b.active = false;
  if (!l.log.some((x) => x.who === 'player')) state.player.stats.courts = (state.player.stats.courts ?? 0) + 1;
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
  // Je weiter weg von der Schmerzgrenze, desto schneller geht die Hand hoch. Beim „zum Zweiten“ zuckt fast jeder noch einmal
  const heat = willing.length ? Math.max(...willing.map((b) => clamp((b.limit - next) / b.limit * 1.5 + 0.5, 0.5, 0.9))) : 0;
  if (willing.length && chance(state, l.going === 2 ? 0.93 : heat)) {
    const b = pick(state, willing);
    const jump = chance(state, b.nerve * 0.25 + (next < b.limit * 0.7 ? 0.35 : 0)) ? int(state, 2, 4) : 1;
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
  a.result = { winner: b.name, by: byWhom(b.name), price: l.price };
  awardTo(state, p, b, l.price);
  return { type: 'sold', who: b.id, name: b.name, amount: l.price };
}
export const motiveInfo = (l) => MOTIVES[l.motive];

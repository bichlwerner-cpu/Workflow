/** Prüfung des Spielkerns. Spielt nur über die Fassade (act/sel); Zustände werden höchstens vorbereitet, nie nachgebessert. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceMonth, act, sel, serialize, deserialize } from '../src/sim/game.js';
import { makeRng } from '../src/sim/rng.js';
import { triggerEvent, stepEvents } from '../src/sim/events.js';
import { EVENTS } from '../src/sim/events-content.js';
import { announceAuction, auctionMaxBid } from '../src/sim/deals.js';
import { stepRivals, handOver } from '../src/sim/rivals.js';
import { taxableProfit, buyingCostRate } from '../src/sim/bank.js';
import { valueOf, razeCost, typeName } from '../src/sim/property.js';
import { stepMarket } from '../src/sim/market.js';
import { stepTenants } from '../src/sim/tenants.js';
import { ARGUMENTS, DISTRICTS, SCENARIOS, WORKS } from '../src/sim/constants.js';
import { GOALS } from '../src/sim/goals.js';
import { monthsDative } from '../src/sim/format.js';
import { fillListings } from '../src/sim/market.js';
import { BOTS, playGame } from './bots.mjs';

const near = (a, b, tolerance = 2) => assert.ok(Math.abs(a - b) <= tolerance, `${a} statt ${b}`);
const ok = (r) => { assert.ok(r.ok, r.error); return r; };
const run = (s, months) => { for (let i = 0; i < months; i++) advanceMonth(s); };
const sandbox = (seed = 1) => newGame({ seed, scenario: 'sandbox' });
/** Passendes Inserat; wartet notfalls, bis eines auf den Markt kommt. */
function listed(s, f) {
  for (let i = 0; i < 60; i++) { const l = s.listings.find((x) => !x.closed && f(s.properties[x.propertyId])); if (l) return l; advanceMonth(s); }
  throw new Error('kein passendes Inserat in fünf Jahren');
}

/** Kauft ein Inserat zum verlangten Preis. share: Anteil des Höchstkredits, 0 = bar. */
function buy(s, listing, share = 0) {
  const { deal } = ok(act.offer(s, { listingId: listing.id, price: listing.talk?.ask ?? listing.ask }));
  const offer = sel.dealQuote(s, deal).offers.find((o) => o.bankId === 'sparverein');
  const amount = Math.floor(offer.max * share), quote = sel.dealQuote(s, deal, amount);
  ok(act.closeDeal(s, { dealId: deal.id, financing: amount ? { bankId: offer.bankId, amount, rateKind: 'variable', years: 25 } : null }));
  return { p: s.properties[deal.propertyId], deal, amount, quote };
}

/** Findet eine Partie, in der eine Versteigerung ansteht, und meldet den Spieler an. */
function auctionReady(seed = 1) {
  const s = sandbox(seed);
  while (!s.auctions.length) advanceMonth(s);
  const a = s.auctions[0], before = s.player.cash;
  ok(act.registerAuction(s, { auctionId: a.id }));
  near(s.player.cash, before - a.vadium);
  assert.equal(act.registerAuction(s, { auctionId: a.id }).ok, false, 'doppelte Anmeldung');
  while (a.status === 'announced') advanceMonth(s);
  assert.equal(a.status, 'ready');
  ok(act.openAuction(s, { auctionId: a.id }));
  return { s, a };
}
/** Spielt den Saal zu Ende. limit: Schmerzgrenze des Spielers. */
function finishAuction(s, a, limit) {
  let deal = null;
  for (let i = 0; i < 2000 && a.status === 'live'; i++) {
    const next = a.live.leader ? a.live.price + a.live.step : a.live.price;
    if (a.live.leader !== 'player' && next <= limit) ok(act.bid(s, { auctionId: a.id, amount: next }));
    deal ??= act.auctionTick(s, { auctionId: a.id }).deal;
  }
  assert.equal(a.status, 'done');
  return deal;
}

function checkInvariants(s, where) {
  for (const [key, x] of Object.entries({ cash: s.player.cash, credit: s.player.credit, reputation: s.player.reputation, netWorth: sel.netWorth(s), rate: s.market.rate })) assert.ok(Number.isFinite(x), `${where}: ${key} = ${x}`);
  for (const l of s.player.loans) {
    assert.equal(s.properties[l.propertyId]?.owner, 'player', `${where}: Kredit ${l.id} ohne eigenes Objekt`);
    assert.ok(l.balance > 0 && Number.isFinite(l.payment), `${where}: Kredit ${l.id} mit Saldo ${l.balance}`);
  }
  for (const p of Object.values(s.properties)) {
    assert.ok(p.occupied >= 0 && p.occupied <= p.units, `${where}: ${p.id} Belegung ${p.occupied}/${p.units}`);
    for (const key of ['condition', 'energy', 'rent', 'mood', 'area', 'basis']) assert.ok(Number.isFinite(p[key]) && p[key] >= 0, `${where}: ${p.id} ${key} = ${p[key]}`);
    if (p.owner !== 'player') continue;
    assert.ok(!(p.sale && (p.works || p.construction)), `${where}: ${p.id} Baustelle und Verkauf zugleich`);
    assert.ok(!sel.auctionFor(s, p.id) && !s.listings.some((l) => l.propertyId === p.id), `${where}: ${p.id} gehört dem Spieler und wird fremd angeboten`);
    if (p.units === 1 && p.type !== 'plot') assert.equal(!!p.occupied, !!p.tenant, `${where}: ${p.id} Belegung passt nicht zum Mieter`);
  }
}

test('gleicher Startwert, gleiche Partie', () => {
  const play = (seed) => { let last; playGame('mixed', { seed, years: 6, onMonth: (s) => { last = s; } }); return serialize(last); };
  assert.equal(play(11), play(11));
  assert.notEqual(play(11), play(12));
});

test('Speichern und Laden ändert den Verlauf nicht', () => {
  for (const [botId, scenario] of [['mixed', 'inheritance'], ['flipper', 'sandbox']]) {
    const bot = BOTS[botId];
    let a = newGame({ seed: 21, scenario }), b = deserialize(serialize(a));
    const ra = makeRng(5), rb = makeRng(5);
    for (let m = 0; m < 60; m++) {
      bot.play(a, ra); bot.play(b, rb);
      b = deserialize(serialize(b)); // jeden Monat neu geladen, auch mitten in Baustelle, Kauf und Ereignis
      advanceMonth(a); advanceMonth(b);
    }
    assert.equal(serialize(a), serialize(b), botId);
    a = deserialize(serialize(a)); run(a, 24); run(b, 24);
    assert.equal(serialize(a), serialize(b), `${botId}, weitere zwei Jahre`);
  }
  assert.throws(() => deserialize('{"version":0}'));
});

test('Laden mitten in Verhandlung und Versteigerung', () => {
  const s = sandbox(3), id = s.listings[0].id;
  act.argue(s, { listingId: id, argument: 'fast' });
  act.offer(s, { listingId: id, price: s.listings[0].ask * 0.9 });
  const t = deserialize(serialize(s)), more = (x) => act.offer(x, { listingId: id, price: x.listings[0].ask * 0.95 });
  assert.deepEqual(more(s), more(t));
  assert.equal(serialize(s), serialize(t));

  const { s: u, a } = auctionReady(), v = deserialize(serialize(u));
  finishAuction(u, a, 0); finishAuction(v, v.auctions.find((x) => x.id === a.id), 0);
  assert.equal(serialize(u), serialize(v));
});

test('Invarianten über alle Bots', () => {
  for (const [i, bot] of Object.keys(BOTS).entries()) for (const [seed, scenario, difficulty] of [[100 + i, 'inheritance', 'normal'], [200 + i, 'ratecrisis', 'hard'], [300 + i, 'sandbox', 'easy']]) {
    playGame(bot, { seed, scenario, difficulty, years: 14, onMonth: (s) => checkInvariants(s, `${bot}/${scenario}/${seed}, Monat ${s.month}`) });
  }
});

test('Kauf mit Kredit bucht auf den Euro genau', () => {
  const s = sandbox(), before = s.player.cash, { p, amount, quote } = buy(s, listed(s, (x) => x.type === 'condo'), 1);
  assert.equal(p.owner, 'player');
  near(s.player.cash, before - quote.equity);
  const [loan] = sel.loanOf(s, p.id);
  assert.ok(amount >= 5000 && loan.balance === amount && loan.payment > 0);
  assert.ok(!sel.listingFor(s, p.id) && !sel.dealFor(s, p.id));
  checkInvariants(s, 'nach dem Kauf');
  const more = sel.loanOffers(s, { propertyId: p.id, purpose: 'topup' }).find((o) => o.bankId === 'sparverein');
  assert.equal(act.topUp(s, { propertyId: p.id, bankId: 'sparverein', amount: Math.max(5000, more.max + 1) }).ok, false, 'mehr als das Höchstangebot');
});

test('Verkauf tilgt den Kredit, kaufen und sofort verkaufen kostet Geld', () => {
  const s = sandbox(), start = s.player.cash, { p } = buy(s, listed(s, (x) => x.type === 'condo'), 1), debt = sel.totalDebt(s), cash = s.player.cash;
  const price = sel.quickSalePrice(s, p), quote = sel.saleQuote(s, p, price);
  near(quote.debt, debt);
  ok(act.quickSale(s, { propertyId: p.id }));
  near(s.player.cash, cash + price - quote.fee - quote.debt - quote.penalty);
  assert.equal(s.player.loans.length, 0);
  assert.equal(p.owner, 'private');
  assert.ok(s.player.cash < start);
  assert.equal(act.quickSale(s, { propertyId: p.id }).ok, false, 'zweimal verkauft');
});

test('Baustelle sperrt Verkauf und zweite Baustelle', () => {
  const s = sandbox(), { p } = buy(s, listed(s, (x) => x.type === 'condo' && x.condition < 55));
  ok(act.startWorks(s, { propertyId: p.id, kind: 'paint' }));
  for (const r of [act.quickSale(s, { propertyId: p.id }), act.listForSale(s, { propertyId: p.id, ask: 1e5 }), act.startWorks(s, { propertyId: p.id, kind: 'heating' })]) assert.equal(r.ok, false);
  const { condition } = p;
  run(s, 6);
  assert.ok(!p.works && p.condition > condition);
});

test('Versteigerung: Zuschlag, Vadium angerechnet', () => {
  const { s, a } = auctionReady(), deal = finishAuction(s, a, Infinity);
  assert.equal(a.result.winner, 'player');
  assert.equal(deal.vadium, a.vadium);
  const cash = s.player.cash, quote = sel.dealQuote(s, deal);
  ok(act.closeDeal(s, { dealId: deal.id }));
  near(s.player.cash, cash - (deal.price - a.vadium) - quote.costSum);
  assert.equal(s.properties[a.propertyId].owner, 'player');
});

test('Versteigerung: Vadium zurück oder verfallen', () => {
  const lost = auctionReady(), cash = lost.s.player.cash;
  assert.equal(finishAuction(lost.s, lost.a, 0) ?? null, null);
  near(lost.s.player.cash, cash + lost.a.vadium);

  const won = auctionReady(), deal = finishAuction(won.s, won.a, Infinity), before = won.s.player.cash;
  ok(act.cancelDeal(won.s, { dealId: deal.id }));
  near(won.s.player.cash, before);
  assert.notEqual(won.s.properties[won.a.propertyId].owner, 'player');
});

test('Neubau mit Baukredit', () => {
  const s = sandbox(4);
  s.player.cash = 40e6;
  const plot = Object.values(s.properties).find((p) => p.type === 'plot' && p.owner === 'private' && p.district === 'suedfeld');
  let listing = s.listings.find((l) => l.propertyId === plot.id);
  while (!listing) { listing = act.approach(s, { propertyId: plot.id }).listing; if (!listing) run(s, 12); }
  const { p } = buy(s, listing), q = sel.buildQuote(s, p, 'housing', 5);
  const offer = sel.loanOffers(s, { propertyId: p.id, purpose: 'build', price: q.cost }).find((o) => o.bankId === 'hypo');
  ok(act.buildLoan(s, { propertyId: p.id, bankId: 'hypo', amount: Math.min(offer.max, q.cost * 0.5), cost: q.cost, years: 30 }));
  ok(act.build(s, { propertyId: p.id, building: 'housing', floors: 5 }));
  assert.equal(act.build(s, { propertyId: p.id, building: 'housing' }).ok, false);
  run(s, q.months + 6);
  assert.ok(!p.construction && p.type === 'apartments' && p.floors === 5 && p.units > 1);
  assert.ok(p.occupied > 0 || p.dontRenew, 'nach Fertigstellung ziehen Leute ein');
  assert.equal(sel.loanOf(s, p.id).length, 1);
  checkInvariants(s, 'nach dem Neubau');
});

test('Konkurs: drei Monate über dem Kontorahmen', () => {
  const s = newGame({ seed: 5, scenario: 'selfmade' });
  s.player.cash = -500_000; s.player.salary = 0;
  run(s, 2); assert.equal(s.over, null);
  run(s, 1); assert.equal(s.over?.type, 'bankrupt');
  run(s, 1); assert.equal(s.month - s.begun, 3, 'nach dem Konkurs steht die Zeit');

  // Mit unbelastetem Haus verwertet die Bank zuerst, das Spiel geht weiter
  const t = sandbox(5), { p } = buy(t, listed(t, (x) => sel.valueOf(t, x) > 400_000 && x.type !== 'plot'));
  t.player.cash = -sel.overdraftLimit(t) - 300_000;
  run(t, 3);
  assert.ok(!t.over && p.owner === 'private' && t.player.cash > 0);
});

test('Sieg mit 25 Millionen Eigenkapital', () => {
  const s = sandbox();
  run(s, 1); assert.equal(s.flags.won, undefined);
  s.player.cash = 26e6;
  assert.equal(advanceMonth(s).levelUp.n, 7);
  assert.equal(sel.played(s, s.flags.won), 2);
  run(s, 1); assert.ok(!s.over && sel.played(s, s.flags.won) === 2, 'die Partie läuft weiter');
});

// ── Fehler aus der Prüfrunde ──
test('Ereignis verträgt, dass der Mieter inzwischen ausgezogen ist', () => {
  for (const id of ['arrears-talk', 'arrears-court', 'noise-night', 'minipig-grown', 'bakery-rent']) for (let choice = 0; choice < 3; choice++) {
    const s = sandbox(7), { p } = buy(s, listed(s, (x) => x.type === 'condo'));
    Object.assign(p, { occupied: 0, tenant: null });
    const ev = triggerEvent(s, id, { propertyId: p.id, name: 'Rosa Auer', owed: 900, cost: 500, year: 900 });
    assert.doesNotThrow(() => { act.resolveEvent(s, { uid: ev.uid, choice }); }, `${id}, Auswahl ${choice}`);
  }
});

test('Offener Zuschlag schließt eine Anfrage beim alten Eigentümer aus', () => {
  const { s, a } = auctionReady();
  finishAuction(s, a, Infinity);
  assert.equal(act.approach(s, { propertyId: a.propertyId }).ok, false);
});

test('Wer ein Haus gekauft hat, verliert es nicht durch eine alte Versteigerung', () => {
  const s = sandbox();
  while (!s.auctions.some((a) => a.status === 'announced' && a.month > s.month + 1)) advanceMonth(s);
  const { propertyId } = s.auctions.find((a) => a.status === 'announced' && a.month > s.month + 1), p = s.properties[propertyId];
  const ev = triggerEvent(s, 'notary-tip', { propertyId, foreign: true, cost: 600 });
  ok(act.resolveEvent(s, { uid: ev.uid, choice: 0 }));
  const listing = s.listings.find((l) => l.propertyId === propertyId);
  if (!listing) return; // richtig: kein Inserat, solange das Gericht verwertet
  buy(s, listing);
  run(s, 5);
  assert.equal(p.owner, 'player');
});

test('Fremder Mieter in der Wohnung: das Ereignis erledigt sich, statt den Falschen zu treffen', () => {
  const s = sandbox(7), { p } = buy(s, listed(s, (x) => x.type === 'condo' && x.occupied));
  p.tenant.name = 'Neue Mieterin'; p.tenant.arrears = 0;
  const ev = triggerEvent(s, 'arrears-talk', { propertyId: p.id, name: 'Rosa Auer', owed: 900, cost: 500 }), before = s.player.cash;
  assert.match(sel.describeEvent(s, ev).text, /ausgezogen/);
  ok(act.resolveEvent(s, { uid: ev.uid, choice: 0 }));
  assert.equal(s.player.cash, before); assert.equal(p.tenant.name, 'Neue Mieterin');
});

test('Wer nicht antwortet, trifft keine teure Entscheidung', () => {
  const s = sandbox(7), { p } = buy(s, listed(s, (x) => x.type === 'tenement'));
  s.month += 3;
  for (const [id, ctx] of [['yard-parking', { year: 1000, cost: 4000 }], ['crack-house', { cost: 1700, fix: 8000 }], ['scaffold-poster', { sum: 3000 }]]) {
    s.events.active = []; s.events.queue = [];
    const ev = triggerEvent(s, id, { propertyId: p.id, ...ctx }), cash = s.player.cash; ev.month = s.month - 3;
    stepEvents(s);
    assert.ok(!s.events.active.includes(ev), id); assert.ok(s.player.cash >= cash, `${id} kostet ${cash - s.player.cash}`);
  }
});

test('Offene Käufe kommen weder neu auf den Markt noch unter den Hammer', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = sandbox(seed), l = listed(s, (x) => x.type !== 'plot'), { deal } = ok(act.offer(s, { listingId: l.id, price: l.ask }));
    s.listings = s.listings.filter((x) => x.propertyId !== deal.propertyId); s.properties[deal.propertyId].soldAt = -99;
    for (let i = 0; i < 200; i++) { s.listings.length = 0; s.auctions.length = 0; fillListings(s); announceAuction(s); assert.ok(![...s.listings, ...s.auctions].some((x) => x.propertyId === deal.propertyId)); }
  }
});

test('Team: keine Kündigung am selben Tag zum Schnäppchenpreis, Bauleitung bleibt bis zur Fertigstellung', () => {
  const s = sandbox(3); s.player.level = 7; s.player.cash = 5e7;
  ok(act.hire(s, { role: 'builder' })); assert.equal(sel.severance(s, 'builder').months, 6);
  const { p } = buy(s, listed(s, (x) => x.type === 'plot'));
  const key = ['rowhouses', 'housing'].find((k) => !sel.buildQuote(s, p, k).blocked.length);
  ok(act.build(s, { propertyId: p.id, building: key, floors: 'x' })); assert.ok(Number.isFinite(s.player.cash));
  assert.equal(act.fire(s, { role: 'builder' }).ok, false);
});

test('Tilgung samt Entschädigung überzieht das Konto nicht; nach dem Konkurs geht nichts mehr', () => {
  const s = sandbox(3), { p } = buy(s, listed(s, (x) => x.type === 'condo'), 0.5), [l] = s.player.loans;
  Object.assign(l, { kind: 'fix', fixUntil: s.month + 100 }); s.player.cash = l.balance;
  assert.equal(act.repay(s, { loanId: l.id, amount: l.balance }).ok, false);
  s.player.cash = l.balance * 1.01 + 1; ok(act.repay(s, { loanId: l.id, amount: l.balance })); assert.ok(s.player.cash >= 0);
  s.over = { type: 'bankrupt', month: s.month }; assert.equal(act.quickSale(s, { propertyId: p.id }).ok, false);
});

test('Übernahme: ein Minus in der Kassa der Firma muss gedeckt sein', () => {
  const s = sandbox(3), r = s.rivals[0]; s.player.level = 7; r.cash = -3_000_000;
  const q = sel.takeoverQuote(s, r.id); assert.equal(q.need, q.price + 3_000_000);
  s.player.cash = q.price; assert.equal(act.takeover(s, { rivalId: r.id }).ok, false);
  s.player.cash = q.need; ok(act.takeover(s, { rivalId: r.id })); assert.ok(s.player.cash >= -1, `Konto ${s.player.cash}`);
});

test('Spielbeginn im April, alte Spielstände ab Jänner bleiben gültig', () => {
  const s = newGame({ seed: 1 }); assert.equal(s.month % 12, 3); assert.equal(sel.played(s), 0);
  const old = JSON.parse(serialize(s)); delete old.begun; old.month = 7;
  assert.equal(sel.played(deserialize(JSON.stringify(old))), 7);
  run(s, 9); assert.equal(s.player.years.length, 1); assert.equal(s.player.years[0].year, 2027);
});

/** Monat eines Teilschritts vorbereiten, wie advanceMonth es tut. */
const fresh = (s) => { s.month++; s.fresh = { news: [], notices: [] }; return s.fresh; };
const talkTo = (s, motive) => { const l = listed(s, (p) => p.type !== 'plot'); l.motive = motive; ok(act.openTalk(s, { listingId: l.id })); return l; };

test('Eigenkapital der Konkurrenz stimmt auch im Kaufmonat', () => {
  for (let seed = 1; seed <= 4; seed++) {
    const s = sandbox(seed); let bought = 0;
    for (let i = 0; i < 48; i++) {
      advanceMonth(s); fresh(s);
      const count = () => Object.values(s.properties).filter((p) => s.rivals.some((r) => r.id === p.owner)).length, before = count();
      stepRivals(s); bought += count() !== before ? 1 : 0;
      for (const r of s.rivals) if (!r.bankrupt) near(r.history.at(-1), sel.rivalWorth(s, r), 1);
    }
    assert.ok(bought > 3, 'es muss gekauft worden sein');
  }
});

test('Übernahme: laufende Sanierungen der Firma laufen weiter', () => {
  const s = sandbox(3), r = s.rivals[0], p = Object.values(s.properties).find((x) => x.owner === r.id && x.type !== 'plot' && !x.construction);
  p.works = { kind: 'facade', contractor: 'solid', name: 'Fassade', monthsTotal: 4, monthsDone: 1, cost: 1e5, paid: 1e5, atticArea: 0, delayed: 0 };
  handOver(s, r, sel.takeoverQuote(s, r.id)); assert.equal(p.owner, 'player'); assert.equal(p.works?.paid, 1e5);
});

test('Baustelle zählt mit dem bezahlten Geld, aber nicht als Sicherheit für den Baukredit', () => {
  const s = sandbox(4), p = Object.values(s.properties).find((x) => x.type === 'plot'); s.player.cash = 4e7;
  const offers = () => sel.loanOffers(s, { propertyId: p.id, purpose: 'build', price: 2e6 }).map((o) => o.max);
  const ground = valueOf(s, p), max = offers(), site = (paid, monthsDone) => { p.construction = { cost: 2e6, paid, monthsDone, monthsTotal: 20 }; };
  site(1e6, 0); near(valueOf(s, p), ground + 1e6); assert.deepEqual(offers(), max);
  site(1e6, 15); near(valueOf(s, p), ground + 1.5e6); assert.deepEqual(offers(), max);
  site(undefined, 10); near(valueOf(s, p), ground + 1e6); // alte Spielstände ohne paid
});

test('Jahresbericht: alle Felder zusammen ergeben die Änderung am Konto, die Steuer bleibt gleich', () => {
  let years = 0, acquire = 0;
  for (const [bot, seed] of [['mixed', 31], ['flipper', 32], ['gambler', 33]]) {
    let start = null;
    playGame(bot, { seed, years: 15, onMonth: (s, rep) => {
      const open = s.player.cash - Object.values(s.player.year).reduce((a, x) => a + x, 0); // Kontostand beim Jahreswechsel
      if (rep.yearReport && !s.over) {
        const { flows } = rep.yearReport;
        if (start != null) { near(open - start, Object.values(flows).reduce((a, x) => a + x, 0), 3); years++; }
        start = open; if (flows.acquire < 0) acquire++;
        assert.ok(!(flows.acquire > 0));
      }
    } });
  }
  assert.ok(years > 25 && acquire > 5, `${years} Jahre, ${acquire} mit Nebenkosten`);
  const s = sandbox(3), l = listed(s, (p) => p.type === 'condo'), before = taxableProfit(s), costs = s.player.year.fee ?? 0;
  const { quote } = buy(s, l); near(s.player.year.acquire, -quote.costSum); near(s.player.year.fee ?? 0, costs); near(taxableProfit(s), before);
});

test('Verhandelt zählt nur, was am Tisch herausgeholt wurde', () => {
  const s = sandbox(5); s.player.cash = 5e7;
  const [a, b] = s.listings.filter((l) => s.properties[l.propertyId].type !== 'plot');
  a.firstAsk = Math.round(a.ask * 1.2); // früher teurer, der Nachlass stand schon im Inserat
  assert.equal(act.offer(s, { listingId: a.id, price: a.ask }).status, 'accepted'); assert.equal(s.player.stats.haggled, 0);
  assert.equal(a.talk.startAsk, a.ask);
  act.openTalk(s, { listingId: b.id }); b.talk.ask = b.talk.reserve = Math.round(b.ask * 0.9);
  assert.equal(act.offer(s, { listingId: b.id, price: b.talk.ask }).status, 'accepted'); assert.equal(s.player.stats.haggled, 1);
});

test('Verhandlung: wer sich nicht bewegt, kommt schlechter weg; Argumente können danebengehen', () => {
  const yes = { again: 0, better: 0 }, hit = { fits: 0, wrong: 0 }, n = 250;
  for (let seed = 1; seed <= n; seed++) {
    const at = (motive) => { const s = sandbox(seed), l = talkTo(s, motive); Object.assign(l.talk, { patience: 6, mood: 60, reserve: Math.round(l.ask * 0.9) }); return { s, l, offer: (x) => act.offer(s, { listingId: l.id, price: Math.round(l.ask * x) }) }; };
    for (const [key, second] of [['again', 0.92], ['better', 0.95]]) {
      const { l, offer } = at('heirs'); if (offer(0.92).status === 'accepted') continue;
      const { mood, patience } = l.talk, r = offer(second);
      if (r.status === 'accepted') yes[key]++; else if (key === 'again') assert.ok(l.talk.mood < mood && l.talk.patience <= patience - 2);
    }
    for (const [key, argument] of [['fits', 'personal'], ['wrong', 'fast']]) {
      const { s, l } = at('sentimental'), { mood, patience, reserve } = l.talk, r = ok(act.argue(s, { listingId: l.id, argument }));
      if (r.good) { hit[key]++; assert.ok(l.talk.reserve < reserve && l.talk.patience === patience); } else assert.ok(l.talk.mood <= mood - 6 && l.talk.patience === patience - 1 && l.talk.reserve === reserve);
    }
  }
  assert.ok(yes.again * 2 < yes.better, JSON.stringify(yes));
  assert.ok(hit.fits > n * 0.7 && hit.fits < n && hit.wrong > 0 && hit.wrong < n * 0.3, JSON.stringify(hit));
});

test('Versteigerung: aussichtslose Anmeldung wird begründet abgelehnt', () => {
  const s = sandbox(1); while (!s.auctions.length) advanceMonth(s);
  const a = s.auctions[0]; s.player.cash = 5e7; assert.equal(sel.auctionHurdle(s, a), null);
  s.player.cash = a.vadium + 100; a.minBid = auctionMaxBid(s, a) + 1000;
  const why = sel.auctionHurdle(s, a); assert.match(why, /geringste Gebot/);
  const r = act.registerAuction(s, { auctionId: a.id }); assert.equal(r.ok, false); assert.equal(r.error, why); assert.equal(s.player.cash, a.vadium + 100);
});

test('Versteigerung: der erste leistbare Termin kommt bald nach Stufe 2, die meisten sind leistbar', () => {
  let all = 0, fine = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = newGame({ seed }); s.player.cash = 60_000; s.player.level = 2; const seen = new Set(); let first = null;
    for (let m = 1; m <= 30; m++) {
      advanceMonth(s); s.player.level = 2; s.player.cash = Math.max(s.player.cash, 60_000);
      for (const a of s.auctions) if (!seen.has(a.id)) { seen.add(a.id); all++; if (sel.auctionMaxBid(s, a) >= a.appraisal * 0.82) { fine++; first ??= a.month - s.month + m; } }
    }
    assert.ok(first <= 4, `Startwert ${seed}: erst nach ${first} Monaten`);
  }
  assert.ok(fine / all > 0.6, `${fine} von ${all}`);
});

/** Ereignis so auslösen, wie es das Spiel täte: nur wenn die Bedingung passt. */
const offered = (s, id) => { const ctx = EVENTS.find((e) => e.id === id).when(s); return ctx ? triggerEvent(s, id, ctx) : null; };

test('Restposten: nur Material, das in ein eigenes Haus passt', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const s = sandbox(seed); s.player.level = 2;
    const { p } = buy(s, listed(s, (x) => x.type === 'condo' && !x.occupied)); // Fassade und Dämmung gehen hier nicht
    p.energy = 0; p.condition = 40;
    const e = offered(s, 'contractor-surplus'); if (!e) continue;
    const { kind } = e.ctx, d = sel.describeEvent(s, e); kinds.add(kind);
    assert.ok(d.text.includes(WORKS[kind].name)); if (kind !== 'bath') assert.doesNotMatch(d.title + d.text, /Badewanne/);
    assert.deepEqual(sel.worksQuote(s, p, kind).blocked, []);
  }
  assert.deepEqual([...kinds], ['bath']);
});

test('Notariat nennt Art, Größe und Schätzwert vor dem Zahlen', () => {
  let n = 0;
  for (let seed = 1; seed <= 10; seed++) { const s = sandbox(seed), e = offered(s, 'notary-tip'); if (!e) continue; n++; assert.match(sel.describeEvent(s, e).text, /[\d.]+ m², grob geschätzt €\s?[\d.]+/); }
  assert.ok(n);
});

test('Konkurrenz meldet sich nur bei Häusern, die den Spieler angehen', () => {
  let heard = 0;
  for (let seed = 1; seed <= 3; seed++) {
    const s = sandbox(seed);
    for (let m = 0; m < 60; m++) heard += advanceMonth(s).notices.filter((x) => /Bieterrunde|hat .+ gekauft\./.test(x.text)).length;
  }
  assert.equal(heard, 0);
  for (let seed = 1; seed <= 3; seed++) {
    const s = sandbox(seed);
    for (let m = 0; m < 60; m++) { s.watch = s.listings.map((l) => l.propertyId); heard += advanceMonth(s).notices.filter((x) => /Bieterrunde|hat .+ gekauft\./.test(x.text)).length; }
  }
  assert.ok(heard > 0);
});

test('Leer verkauft bringt nur wenig mehr, Abriss allein nie Gewinn', () => {
  const s = sandbox(2), c = Object.values(s.properties).find((p) => p.type === 'condo');
  const empty = valueOf(s, { ...c, occupied: 0 }), let_ = valueOf(s, { ...c, occupied: 1 }); assert.ok(empty > let_ && empty < let_ * 1.04);
  for (let i = 0; i < 4; i++) {
    for (const p of Object.values(s.properties)) {
      if (['plot', 'condo', 'shop'].includes(p.type) || p.protected || p.construction) continue;
      for (const occupied of [0, p.units]) { const q = { ...p, occupied }; assert.ok(valueOf(s, { ...q, type: 'plot' }) - razeCost(s, q) <= valueOf(s, q) + 1, `${p.type} ${p.address}`); }
    }
    run(s, 60);
  }
});

test('Mietniveau: über 15 Jahre lohnt sich Marktmiete bis leicht darüber, nicht das Maximum', () => {
  const levels = [0.9, 1, 1.1, 1.2, 1.3];
  for (const type of ['condo', 'shop', 'hall']) {
    const sum = levels.map(() => 0);
    for (let seed = 1; seed <= 25; seed++) {
      const s = sandbox(seed), one = Object.values(s.properties).find((p) => p.type === type && !p.regulated);
      const list = levels.map((rentLevel, i) => { const q = { ...structuredClone(one), id: `T${i}`, owner: 'player', rentLevel, condition: 72, defects: [], occupied: 0, tenant: null, applicants: [], total: 0 }; s.properties[q.id] = q; return q; });
      for (let m = 0; m < 180; m++) {
        fresh(s); stepMarket(s); s.player.reputation = 55;
        for (const q of list) {
          q.condition = 72; if (q.occupied) continue;
          act.advertise(s, { propertyId: q.id }); const best = [...q.applicants].sort((a, b) => b.rent - a.rent)[0]; if (best) act.acceptTenant(s, { propertyId: q.id, applicantId: best.id });
        }
        stepTenants(s); s.notices.length = 0;
      }
      list.forEach((q, i) => { sum[i] += q.total; });
    }
    const best = levels[sum.indexOf(Math.max(...sum))]; assert.ok(best >= 1 && best <= 1.1, `${type}: bestes Niveau ${best}, ${sum.map(Math.round)}`);
    assert.ok(sum[4] < sum[2] * 0.85, `${type}: 1,3 bringt fast so viel wie 1,1`);
  }
});

test('Texte: Fälle, Vorwörter und Namen', () => {
  assert.deepEqual([1, 3, 24, 27].map(monthsDative).map((x) => x.replace(/\s/g, ' ')), ['1 Monat', '3 Monaten', '2 Jahren', '2 Jahren']);
  for (const d of Object.values(DISTRICTS)) assert.match(d.in, /^(in|im|an) /);
  const bad = /\.\.|undefined|NaN|\bin (Bahnhofsviertel|Altstadt|Südfeld|Josefigrund|Donaulände|Gewerbepark)|\b1 (Monaten|Objekte)\b|Körperschaftsteuer/, texts = new Set();
  for (const bot of ['mixed', 'clueless']) playGame(bot, { seed: 77, scenario: 'sandbox', years: 20, onMonth: (s, rep) => {
    for (const n of rep.news) texts.add(`${n.headline} | ${n.body}`); for (const n of rep.notices) texts.add(n.text);
    for (const r of s.rivals) texts.add(sel.rivalPlans(s, r).text);
    for (const e of s.events.active) { const d = sel.describeEvent(s, e); texts.add(`${d.title} | ${d.text}`); }
  } });
  assert.ok(texts.size > 200); for (const t of texts) assert.doesNotMatch(t, bad);
  const s = sandbox(4); s.player.level = 7; s.player.cash = 5e7;
  const { p } = buy(s, listed(s, (x) => x.type === 'plot')), key = ['rowhouses', 'housing', 'office'].find((k) => !sel.buildQuote(s, p, k).blocked.length), q = sel.buildQuote(s, p, key);
  ok(act.build(s, { propertyId: p.id, building: key })); for (let i = 0; i < 60 && p.construction; i++) advanceMonth(s);
  assert.equal(typeName(p), q.name, 'heißt nach der Fertigstellung wie auf dem Bauplan');
});

/** Macht ein Haus zum eigenen, ohne den Umweg über den Notar. */
const own = (s, p, over = {}) => Object.assign(p, { owner: 'player', basis: Math.round(valueOf(s, p)), sale: null, works: null, applicants: [], advertised: false }, over);
const lend = (s, p, share, over = {}) => { const balance = Math.round(valueOf(s, p, { known: false }) * share), l = { id: s.nextId = (s.nextId ?? 9000) + 1, propertyId: p.id, bankId: 'hypo', type: 'annuity', kind: 'variable', margin: 0.012, balance, principal: balance, payment: balance * 0.005, left: 300, since: s.month, ...over }; s.player.loans.push(l); return l; };
/** Hört den Text einer Meldung aus dem laufenden Monat. */
const said = (s, re) => s.notices.some((n) => re.test(n.text));

test('Konkurs erst, wenn nichts Verwertbares mehr da ist, auch bei hoher Belehnung', () => {
  for (const phase of ['stable', 'crisis']) {
    const s = sandbox(7), list = Object.values(s.properties).filter((p) => p.type === 'condo').slice(0, 3);
    s.player.salary = 0; for (const p of list) { own(s, p); lend(s, p, 0.74); }
    s.market.phase = phase; s.player.cash = -sel.overdraftLimit(s) - 5000; const before = s.player.cash;
    run(s, 2); assert.ok(!s.over && list.every((p) => p.owner === 'player'), 'die Frist läuft noch');
    s.market.phase = phase; run(s, 1);
    assert.ok(list.some((p) => p.owner === 'private'), `${phase}: die Bank verkauft, statt zuzusperren`);
    assert.ok(s.player.cash > before, 'das Konto steht danach besser da');
    if (s.over) assert.equal(s.over.forced, list.filter((p) => p.owner === 'private').length);
  }
  // Nichts zu holen: Konkurs ohne Notverkauf
  const t = sandbox(7), p = own(t, Object.values(t.properties).find((x) => x.type === 'condo')); lend(t, p, 0.97); t.player.salary = 0; t.player.cash = -200_000;
  run(t, 3); assert.equal(t.over?.type, 'bankrupt'); assert.equal(t.over.forced, 0); assert.equal(p.owner, 'player');
});

test('Notverkauf: reicht eine Wohnung, bleibt das Zinshaus', () => {
  for (let seed = 1; seed <= 12; seed++) for (const share of [0, 0.3]) {
    const s = sandbox(seed), all = Object.values(s.properties).filter((p) => p.owner === 'private' && !p.works), big = all.filter((p) => p.type === 'tenement').sort((a, b) => valueOf(s, a) - valueOf(s, b))[0];
    const flats = all.filter((p) => p.type === 'condo' && valueOf(s, p) > 320_000).slice(0, 2); for (const p of [big, ...flats]) own(s, p, { defects: [] }); for (const p of flats) if (share) lend(s, p, share);
    s.player.missed = 2; s.player.cash = -sel.overdraftLimit(s) - 20_000; advanceMonth(s);
    assert.equal(big.owner, 'player', `Startwert ${seed}`); assert.equal(flats.filter((p) => p.owner !== 'player').length, 1); assert.ok(s.player.cash >= 0 && !s.over);
  }
  // Zwei kleine Wohnungen sind immer noch billiger als ein Zinshaus
  for (let seed = 1; seed <= 6; seed++) {
    const s = sandbox(seed), all = Object.values(s.properties).filter((p) => p.owner === 'private' && !p.works), big = all.filter((p) => p.type === 'tenement').sort((a, b) => valueOf(s, a) - valueOf(s, b))[0];
    const flats = all.filter((p) => p.type === 'condo' && valueOf(s, p) > 85_000 && valueOf(s, p) < 120_000).slice(0, 3); assert.equal(flats.length, 3); for (const p of [big, ...flats]) own(s, p, { defects: [] });
    s.player.salary = 0; s.player.missed = 2; s.player.cash = -130_000; advanceMonth(s); assert.equal(big.owner, 'player', `Startwert ${seed}`); assert.equal(flats.filter((p) => p.owner !== 'player').length, 2); assert.ok(s.player.cash >= 0);
  }
  // Reicht keine Wohnung, geht das große Haus zuerst und die Wohnungen bleiben
  const s = sandbox(3), all = Object.values(s.properties).filter((p) => p.owner === 'private' && !p.works), big = all.find((p) => p.type === 'tenement'), flats = all.filter((p) => p.type === 'condo').slice(0, 2); for (const p of [big, ...flats]) own(s, p, { defects: [] });
  s.player.salary = 0; s.player.missed = 2; s.player.cash = -valueOf(s, big) * 0.7; advanceMonth(s); assert.equal(big.owner, 'private'); assert.ok(flats.every((p) => p.owner === 'player') && s.player.cash >= 0);
});

test('Kontorahmen: gekürzt wird nie mitten in einer Frist', () => {
  const s = newGame({ seed: 5, scenario: 'selfmade' }); s.player.salary = 0;
  const full = sel.overdraftLimit(s); let cutAt = null;
  for (let i = 0; i < 9 && !s.over; i++) { const limit = sel.overdraftLimit(s); s.player.cash = -Math.round(full * 0.7); advanceMonth(s); if (cutAt == null) assert.equal(limit, full); if (s.player.cut && cutAt == null) cutAt = i; }
  assert.equal(cutAt, 6, 'Ankündigung nach einem halben Jahr'); assert.ok(sel.overdraftLimit(s) < full); assert.ok(!s.over && s.player.missed === 2, 'danach gelten wieder drei Monate');
  s.player.cash = -Math.round(full * 0.7); advanceMonth(s); assert.equal(s.over?.type, 'bankrupt');
});

test('Fremde Mieten gehen mit dem Markt, Ablöse und leer verkaufen ist kein Geschäft', () => {
  const s = newGame({ seed: 2 }); run(s, 20 * 12);
  const list = Object.values(s.properties).filter((p) => p.owner === 'private' && p.type !== 'plot' && p.occupied && !p.construction);
  const ratio = list.map((p) => (p.rent * p.area * (p.occupied / p.units)) / sel.potentialRent(s, p)).sort((a, b) => a - b)[list.length >> 1];
  assert.ok(ratio > 0.7 && ratio < 1, `Miete zu Markt nach 20 Jahren: ${ratio.toFixed(2)}`);
  const gains = list.map((p) => (valueOf(s, { ...p, occupied: 0, tenant: null }) - valueOf(s, p) - sel.buyoutQuote(s, p).cost) / valueOf(s, p));
  assert.ok(gains.filter((g) => g > 0.05).length < list.length * 0.02, 'Ablöse bringt keinen Gewinn');
  // Je mehr der Leerstand wert ist, desto teurer der Auszug
  const p = list.find((x) => x.units === 1), cost = (rent) => sel.buyoutQuote(s, { ...p, rent }).cost; assert.ok(cost(p.rent * 0.3) > cost(p.rent) * 0.9);
});

test('Zeitung nennt den richtigen Versteigerungstermin', () => {
  const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  let first = 0, broke = 0;
  const check = (s, a) => { const p = s.properties[a.propertyId], n = s.news.find((x) => x.body.includes(p.address) || x.headline.includes(p.address)); if (!n) return false; assert.ok(`${n.headline} ${n.body}`.includes(MONTHS[a.month % 12]), `${n.headline} ${n.body} / Termin ${MONTHS[a.month % 12]}`); return true; };
  for (let seed = 1; seed <= 12; seed++) {
    const s = sandbox(seed); s.auctions = []; s.news = []; s.flags.auctioned = false;
    for (let i = 0; i < 4 && !s.auctions.length; i++) advanceMonth(s);
    if (s.auctions[0] && check(s, s.auctions[0])) first++;
    const r = s.rivals.find((x) => !x.bankrupt && !x.taken); s.auctions = []; s.news = []; Object.assign(r, { cash: -1e9, stress: 1 }); s.market.phase = 'crisis'; stepRivals(s);
    for (const a of s.auctions) if (check(s, a)) broke++;
  }
  assert.ok(first >= 8 && broke >= 8, `${first} erste Termine, ${broke} aus Insolvenzen geprüft`);
});

test('Barzahlung bindet nur, wenn sie angekommen ist', () => {
  let yes = 0, no = 0;
  for (let seed = 1; seed <= 6; seed++) { const s = sandbox(seed); s.player.cash = 5e8; for (const l of [...s.listings]) { act.openTalk(s, { listingId: l.id }); const r = act.argue(s, { listingId: l.id, argument: 'cash' }); assert.equal(!!l.talk.cashOnly, !!r.good); r.good ? yes++ : no++; } }
  assert.ok(yes > 5 && no > 5);
});

test('Sinkt die Forderung unter das letzte Angebot, kann man zur tieferen annehmen', () => {
  const s = sandbox(3); s.player.cash = 5e8; const l = listed(s, () => true); act.openTalk(s, { listingId: l.id });
  const high = Math.round(l.talk.ask * 0.95); l.talk.offers.push(high); l.talk.ask = high - 4000; l.talk.reserve = high - 9000;
  assert.equal(act.offer(s, { listingId: l.id, price: high - 6000 }).ok, false, 'zurückrudern geht weiterhin nicht');
  const r = ok(act.offer(s, { listingId: l.id, price: l.talk.ask })); assert.equal(r.status, 'accepted'); assert.equal(r.price, high - 4000); assert.equal(r.deal.price, high - 4000);
});

test('Am Baugrund redet niemand von Haus und Hof, und jedes Motiv hat seinen eigenen Schlüssel', () => {
  const lines = new Set();
  for (let seed = 1; seed <= 30; seed++) { const s = sandbox(seed), l = s.listings.find((x) => s.properties[x.propertyId].type === 'plot') ?? s.listings[0], p = s.properties[l.propertyId], kind = p.type; if (kind !== 'plot') p.type = 'plot';
    for (const motive of Object.keys(ARGUMENTS.fast.odds)) { delete l.talk; l.motive = motive; act.openTalk(s, { listingId: l.id }); const text = l.talk.log[0].text; lines.add(text); assert.doesNotMatch(text, /\bHof\b|Stiege|Türschnall|Schlüssel|Türstock|Vorhäng|zieh .* aus|Einheit/, text); } }
  assert.ok(lines.size >= 7 * 5, `${lines.size} verschiedene Sprüche`);
  const best = Object.keys(ARGUMENTS.fast.odds).map((m) => ['fast', 'personal', 'market'].sort((a, b) => ARGUMENTS[b].odds[m] * ARGUMENTS[b].drop[m] - ARGUMENTS[a].odds[m] * ARGUMENTS[a].drop[m])[0]);
  assert.ok(best.filter((k) => k === 'fast').length <= 2 && new Set(best).size === 3, best.join());
});

test('Kein Dachausbau unter dem Flachdach, keine Miete aus leeren Dachwohnungen', () => {
  const s = sandbox(4); s.player.level = 7; s.player.cash = 9e7;
  const p = own(s, Object.values(s.properties).find((x) => x.type === 'plot')), key = ['housing', 'office', 'tower', 'rowhouses'].find((k) => !sel.buildQuote(s, p, k).blocked.length);
  ok(act.build(s, { propertyId: p.id, building: key })); while (p.construction) advanceMonth(s);
  for (const style of ['modern', 'tower', 'slab']) assert.ok(sel.worksQuote(s, { ...p, style }, 'attic').blocked.includes('Dach nicht geeignet'), style);
  const old = own(s, Object.values(s.properties).find((x) => x.type === 'tenement'), { atticArea: 200 });
  assert.equal(sel.monthlyRent(s, { ...old, occupied: 0 }), 0);
  assert.ok(sel.monthlyRent(s, { ...old, occupied: old.units }) > sel.monthlyRent(s, { ...old, atticArea: 0, occupied: old.units }));
});

test('Ruhe von der Bank: mit einem Kredit gibt es keine Auswahl nach Größe', () => {
  const s = sandbox(6), [p, q] = Object.values(s.properties).filter((x) => x.type === 'condo').map((x) => own(s, x)); lend(s, p, 0.5);
  const one = sel.describeEvent(s, triggerEvent(s, 'bank-fix')); assert.ok(!one.choices.some((c) => /größten/.test(c.label))); assert.doesNotMatch(one.text, /Kredite/);
  assert.equal(act.resolveEvent(s, { uid: one.uid, choice: 1 }).ok, false, 'die versteckte Auswahl geht auch über die Fassade nicht');
  s.events.active = []; lend(s, q, 0.4); assert.ok(sel.describeEvent(s, triggerEvent(s, 'bank-fix')).choices.some((c) => /größten/.test(c.label)));
  // Inzwischen getilgt: nichts zu fixieren, nichts zu gewinnen
  const ev = s.events.active[0]; s.player.cash = 1e7; for (const l of [...s.player.loans]) ok(act.repay(s, { loanId: l.id, amount: l.balance }));
  const none = sel.describeEvent(s, ev), credit = s.player.credit; assert.equal(none.choices.length, 1); assert.doesNotMatch(none.text, /kostet|Dein variabler/);
  assert.equal(act.resolveEvent(s, { uid: ev.uid, choice: 0 }).ok, false); ok(act.resolveEvent(s, { uid: ev.uid, choice: none.choices[0].index })); assert.equal(s.player.credit, credit);
});

test('Wette mit Krall: leeres Kuvert und übernommene Firma', () => {
  const play = (prep, ctx) => { const s = sandbox(8); s.player.cash = 1e6; prep?.(s); const ev = triggerEvent(s, 'krall-bet-result', EVENTS.find((e) => e.id === 'krall-bet-result').when(s, ctx)); return { s, ev, d: ev && sel.describeEvent(s, ev) }; };
  for (const [mine, theirs] of [[1, 1e12], [1e12, 1]]) for (const c of [0, 1]) { const { s, ev, d } = play(null, { stake: 0, mine, theirs }), cash = s.player.cash; assert.ok(d); const r = ok(act.resolveEvent(s, { uid: ev.uid, choice: d.choices[c].index })); near(s.player.cash, cash); assert.doesNotMatch(r.text, /Zwanzigern|Kühlwagen/); }
  const { s, ev, d } = play((x) => { const r = x.rivals.find((y) => y.id === 'krall'); r.bankrupt = true; r.taken = true; }, { stake: 5000, mine: 1e12, theirs: 1 }), cash = s.player.cash;
  assert.match(d.text, /gehört Krall Capital inzwischen dir/); assert.equal(d.choices.length, 1);
  ok(act.resolveEvent(s, { uid: ev.uid, choice: d.choices[0].index })); near(s.player.cash, cash);
  // Übernommen, während die Abrechnung schon am Tisch liegt
  const late = play(null, { stake: 100_000, mine: 1, theirs: 1e12 }), k = late.s.rivals.find((x) => x.id === 'krall'); late.s.player.cash = 1e10; late.s.player.level = 7; assert.ok(late.d.choices.some((c) => /Kuvert/.test(c.label)));
  handOver(late.s, k, sel.takeoverQuote(late.s, k.id)); const now = sel.describeEvent(late.s, late.ev), money = late.s.player.cash; assert.match(now.text, /hinfällig/); assert.equal(now.choices.length, 1);
  assert.equal(act.resolveEvent(late.s, { uid: late.ev.uid, choice: 2 }).ok, false); ok(act.resolveEvent(late.s, { uid: late.ev.uid, choice: now.choices[0].index })); near(late.s.player.cash, money);
});

test('Abgelehnte Müllverbrennung ist eine gute Nachricht, die eigene Kampagne wird erwähnt', () => {
  let seen = 0;
  for (let seed = 1; seed <= 20 && seen < 3; seed++) { const s = sandbox(seed), pr = s.market.projects.find((x) => x.id === 'incinerator');
    for (let i = 0; i < 400 && !['rejected', 'building', 'done'].includes(pr.stage); i++) { pr.support = -0.45; s.news = []; stepMarket(s); s.month++; }
    const n = s.news.find((x) => /abgelehnt/.test(x.headline) && /Müll/.test(x.headline)); if (!n) continue; seen++;
    assert.match(n.body, /verschont/); assert.ok(n.body.includes(s.player.companyName)); assert.doesNotMatch(n.body, /zu teuer/); }
  assert.ok(seen > 0);
});

test('Nach dem Abriss kommen keine Geschichten aus dem alten Haus', () => {
  const s = sandbox(9); s.player.cash = 5e7; const p = own(s, Object.values(s.properties).find((x) => x.type === 'house'), { occupied: 0, tenant: null }), other = Object.values(s.properties).find((x) => x.id !== p.id);
  s.events.queue.push({ id: 'film-fans', at: s.month + 2, ctx: { propertyId: p.id } }, { id: 'film-fans', at: s.month + 90, ctx: { propertyId: other.id } });
  ok(act.demolish(s, { propertyId: p.id }));
  assert.ok(!s.events.queue.some((e) => e.ctx?.propertyId === p.id) && s.events.queue.some((e) => e.ctx?.propertyId === other.id));
});

test('Notartipp: das Ergebnis nennt das Haus', () => {
  const s = sandbox(3); s.player.cash = 5e7; const ev = offered(s, 'notary-tip'), id = ev.ctx.propertyId;
  const r = ok(act.resolveEvent(s, { uid: ev.uid, choice: 0 })); assert.equal(r.propertyId, id); assert.equal(typeof r.text, 'string'); assert.ok(sel.listingFor(s, id));
});

test('Baukredit passt zum gebauten Projekt', () => {
  const s = sandbox(4); s.player.level = 7; s.player.cash = 6e7; const plots = Object.values(s.properties).filter((x) => x.type === 'plot');
  const pairs = plots.flatMap((p) => ['rowhouses', 'housing', 'office', 'tower'].map((k) => ({ p, k, q: sel.buildQuote(s, p, k) }))).filter((x) => !x.q.blocked.length);
  const p = plots.find((x) => pairs.filter((y) => y.p === x).length > 1), list = pairs.filter((x) => x.p === p).sort((a, b) => a.q.cost - b.q.cost), small = list[0], big = list.at(-1); own(s, p);
  const take = () => { const o = sel.loanOffers(s, { propertyId: p.id, purpose: 'build', price: big.q.cost }).find((x) => x.bankId === 'hypo'); ok(act.buildLoan(s, { propertyId: p.id, bankId: 'hypo', amount: Math.floor(o.max), cost: big.q.cost, years: 30 })); };
  take(); const debt = () => sel.loanOf(s, p.id).reduce((a, l) => a + l.balance, 0), full = debt();
  const poor = structuredClone(s); poor.player.cash = small.q.cost * 0.3; assert.equal(act.build(poor, { propertyId: p.id, building: small.k }).ok, false, 'ohne Geld kein kleineres Projekt');
  const fair = structuredClone(s); ok(act.build(fair, { propertyId: p.id, building: big.k })); near(sel.loanOf(fair, p.id).reduce((a, l) => a + l.balance, 0), full);
  ok(act.build(s, { propertyId: p.id, building: small.k })); assert.ok(debt() < full && debt() < small.q.cost + valueOf(s, p) * 0.6, `${debt()} auf ein Projekt um ${small.q.cost}`);
});

test('Bewerber: keine doppelten Namen oder Eigenschaften, Beruf nicht wie die Eigenschaft, eigene Pächter', () => {
  const s = sandbox(5), traits = {};
  for (const p of Object.values(s.properties).filter((x) => x.units === 1 && x.type !== 'plot').slice(0, 60)) { own(s, p, { occupied: 0, tenant: null, condition: 90 }); act.advertise(s, { propertyId: p.id });
    for (const key of ['name', 'trait']) assert.equal(new Set(p.applicants.map((a) => a[key])).size, p.applicants.length, p.applicants.map((a) => a[key]).join());
    for (const a of p.applicants) { (traits[p.type] ??= new Set()).add(a.trait); assert.notEqual(a.job?.toLowerCase(), sel.traitInfo(a.trait).name.toLowerCase()); assert.doesNotMatch(a.job ?? '', /^(in Pension|Studium)$/); } }
  const hall = own(s, Object.values(s.properties).find((x) => x.type === 'hall' || x.type === 'office'), { units: 1, occupied: 0, tenant: null, condition: 90, area: 400 });
  for (const type of ['hotel', 'hall']) { hall.type = type; const seen = new Set(); for (let i = 0; i < 25; i++) { hall.applicants = []; hall.advertised = false; act.advertise(s, { propertyId: hall.id }); hall.applicants.forEach((a) => seen.add(a.trait)); s.month++; } assert.ok(seen.size > 1 && !seen.has('chain') && !seen.has('bakery'), `${type}: ${[...seen]}`); }
});

test('Wortlaut: Lokal ohne Bad, Turm heißt Turm, Freies Spiel ohne falsche Zahl', () => {
  const s = sandbox(5), shop = own(s, Object.values(s.properties).find((x) => x.type === 'shop')), flat = own(s, Object.values(s.properties).find((x) => x.type === 'condo'));
  assert.match(sel.worksQuote(s, shop, 'bath').name, /^Sanitär & Verkaufsraum/); assert.match(sel.worksQuote(s, flat, 'bath').name, /^Bad & Küche/);
  assert.equal(typeName({ type: 'apartments', style: 'tower', label: null }), 'Wohnturm'); assert.equal(sel.typeName({ type: 'apartments', label: 'Kleine Wohnanlage' }), 'Kleine Wohnanlage');
  assert.doesNotMatch(SCENARIOS.sandbox.text, /Million/);
  assert.match(GOALS.find((g) => g.id === 'positive').text, /ohne dein Gehalt/);
});

test('Ziele: Zwischenschritte, goalDone und alte Spielstände', () => {
  const guides = GOALS.filter((g) => g.kind === 'guide').map((g) => g.id); for (const id of ['solid', 'haggle-five', 'court', 'helper']) assert.ok(guides.includes(id), id);
  const s = newGame({ seed: 3 }); s.goals.done = Object.fromEntries(guides.filter((id) => id !== 'haggle-five').map((id) => [id, 1]));
  assert.equal(sel.currentGoals(s)[0].id, 'haggle-five'); assert.equal(sel.goalDone(s), false);
  s.player.stats.haggled5 = 1; assert.equal(sel.goalDone(s), true); assert.equal(s.goals.done['haggle-five'], undefined, 'gutgeschrieben wird erst zum Monatswechsel');
  const cash = s.player.cash; advanceMonth(s); assert.ok(s.goals.done['haggle-five'] !== undefined && s.player.cash > cash);
  // Versteigerungen erst, wenn es sie gibt
  const young = newGame({ seed: 3 }); for (const g of guides) if (!['court', 'helper'].includes(g)) young.goals.done[g] = 1; assert.ok(!sel.currentGoals(young).some((g) => g.id === 'court')); young.player.level = 2; assert.equal(sel.currentGoals(young)[0].id, 'court');
  // Alter Stand ohne die neuen Zähler: Fortgeschrittene bekommen die Schulbank nicht mehr vorgesetzt und keine Nachzahlung
  const old = newGame({ seed: 3 }); run(old, 5); old.player.level = 4; delete old.goals.set; for (const k of ['haggled5', 'courts', 'solid', 'hired', 'refinanced']) delete old.player.stats[k];
  const back = deserialize(serialize(old)); assert.ok(back.goals.done.court !== undefined); assert.equal(back.player.cash, old.player.cash); run(back, 3); checkInvariants(back, 'alter Spielstand');
});

test('Offene Nachschussforderungen und beobachtete Häuser', () => {
  const s = sandbox(6); s.player.cash = 1e6; assert.deepEqual(sel.calls(s), []);
  const p = own(s, Object.values(s.properties).find((x) => x.type === 'condo')), l = lend(s, p, 1.4);
  for (let i = 0; i < 4 && !l.call; i++) advanceMonth(s);
  const [c] = sel.calls(s); assert.deepEqual(Object.keys(c).sort(), ['amount', 'bank', 'loanId', 'month', 'propertyId']); assert.equal(c.loanId, l.id); assert.equal(c.propertyId, p.id); assert.ok(c.month > s.month && c.amount > 0 && c.amount <= l.balance);
  const due = c.month, balance = l.balance; while (s.month < due) advanceMonth(s); assert.ok(l.balance <= balance - c.amount * 0.95, 'zum genannten Termin wird abgebucht');
  const w = Object.values(s.properties).find((x) => x.owner === 'private'); s.watch = [w.id]; const view = sel.worldView(s); assert.equal(view.find((x) => x.id === w.id).watched, true); assert.equal(view.filter((x) => x.watched).length, 1);
});

test('Nachschuss: zwei Kredite auf einem Haus verlangen die Lücke nur einmal', () => {
  for (const [a, b] of [['sparverein', 'blitz'], ['blitz', 'sparverein'], ['hypo', 'hypo']]) for (const [x, y] of [[0.55, 0.55], [0.08, 1.05], [1.05, 0.08]]) {
    const s = sandbox(6), where = `${a} ${x} und ${b} ${y}`; s.player.cash = 5e6; const p = own(s, Object.values(s.properties).find((q) => q.type === 'tenement'), { defects: [] }); lend(s, p, x, { bankId: a }); lend(s, p, y, { bankId: b });
    for (let i = 0; i < 4 && !sel.calls(s).length; i++) advanceMonth(s);
    const debt = () => sel.loanOf(s, p.id).reduce((n, l) => n + l.balance, 0), sum = () => sel.calls(s).reduce((n, c) => n + c.amount, 0);
    assert.ok(sum() > 0 && sum() < debt() * 1.06 - valueOf(s, p, { known: false }) * 0.94, `${where}: ${sum()} gefordert`);
    let paid = 0; const asked = sum(); while (sel.calls(s).length) { const r = advanceMonth(s); for (const n of r.notices) if (/^Nachschuss an/.test(n.text)) paid += Number(n.text.match(/([\d.]+) vom Konto/)[1].replaceAll('.', '')); }
    assert.ok(Math.abs(paid - asked) < asked * 0.15, `${where}: ${asked} angekündigt, ${paid} abgebucht`); assert.ok(!said(s, /verzichtet/), where);
  }
});

test('Erste Versteigerung: mit vernünftigem Limit gewinnt man etwa jedes zweite Mal', () => {
  const tally = [[0, 0], [0, 0]];
  for (let seed = 1; seed <= 110; seed++) { const s = newGame({ seed }); s.player.level = 2; let k = 0;
    for (let m = 0; m < 40 && k < 2; m++) { s.player.cash = Math.max(s.player.cash, 120_000); advanceMonth(s);
      for (const a of s.auctions) { if (a.status === 'announced' && !a.registered) act.registerAuction(s, { auctionId: a.id }); if (a.status !== 'ready' || k > 1) continue;
        ok(act.openAuction(s, { auctionId: a.id })); const limit = Math.max(a.minBid, Math.min(auctionMaxBid(s, a), sel.estimate(s, s.properties[a.propertyId]).mid / (1 + buyingCostRate(s, 'auction')))); finishAuction(s, a, limit); tally[k][0]++; if (a.result.winner === 'player') tally[k][1]++; k++; assert.ok(s.player.stats.courts >= 1, 'zählt fürs Ziel'); } } }
  const [first, second] = tally.map(([n, w]) => w / n); assert.ok(first > 0.45 && first < 0.65 && second < first - 0.1, `erste ${first.toFixed(2)}, zweite ${second.toFixed(2)}`);
});

test('Zähler für die Zwischenziele laufen über echte Handlungen, Mängel melden sich ohne falschen Artikel', () => {
  const s = sandbox(5); s.player.cash = 2e7; const { p } = buy(s, listed(s, (x) => x.type === 'condo' && x.condition < 45 && !x.occupied));
  for (let i = 0; i < 6 && !s.player.stats.solid; i++) { const kind = ['bath', 'facade', 'heating', 'windows', 'electric', 'full'].find((k) => WORKS[k] && !sel.worksQuote(s, p, k).blocked.length); if (kind) ok(act.startWorks(s, { propertyId: p.id, kind, contractor: 'solid' })); for (let m = 0; m < 24 && p.works; m++) advanceMonth(s); }
  assert.ok(s.player.stats.solid >= 1 && p.condition >= 52, `Zustand ${p.condition}`);
  ok(act.hire(s, { role: 'manager' })); assert.equal(s.player.stats.hired, 1);
  const o = sel.loanOffers(s, { propertyId: p.id, purpose: 'topup' }).find((x) => x.approved && x.max > 20_000); ok(act.topUp(s, { propertyId: p.id, bankId: o.bankId, amount: 20_000, rateKind: 'variable', years: 20 })); assert.equal(s.player.stats.refinanced, 1);
  for (let i = 0; i < 400 && !said(s, /Böse Überraschung/); i++) { for (const x of sel.playerProperties(s)) x.condition = Math.min(x.condition, 40); advanceMonth(s); }
  const bad = s.notices.find((n) => /Böse Überraschung/.test(n.text)); assert.match(bad?.text ?? 'nichts gemeldet', /^Böse Überraschung: [^:]+\. .+, Kosten rund/);
});

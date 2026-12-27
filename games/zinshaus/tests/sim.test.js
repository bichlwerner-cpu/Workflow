/** Prüfung des Spielkerns. Spielt nur über die Fassade (act/sel); Zustände werden höchstens vorbereitet, nie nachgebessert. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, advanceMonth, act, sel, serialize, deserialize } from '../src/sim/game.js';
import { makeRng } from '../src/sim/rng.js';
import { triggerEvent, stepEvents } from '../src/sim/events.js';
import { announceAuction } from '../src/sim/deals.js';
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

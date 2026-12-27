/**
 * Konkurrenz. Jede Firma verfolgt einen erkennbaren Plan (Schwerpunktbezirk, Stil), kündigt Interesse an Inseraten an,
 * bevor sie zuschlägt, saniert, baut, reagiert auf den Spieler und kann untergehen.
 */
import { RIVALS, DIFFICULTY, DISTRICTS, PROJECTS, BUILDINGS, TYPES, ZONING } from './constants.js';
import { chance, clamp, pick, range, int } from './rng.js';
import { valueOf, netRent, buildableArea, fitOut } from './property.js';
import { netWorth, book, annuity } from './bank.js';
import { sittingTenant } from './tenants.js';
import { createListing } from './market.js';
import { notify, addNews } from './news.js';
import { eur } from './format.js';
import { announceAuction } from './deals.js';

/** Wie viel Kauflust jede Firma in welcher Marktphase hat. */
const TIMING = {
  hofstetter: { stable: 1, boom: 0.4, cooling: 1.1, crisis: 2, recovery: 1.4 },
  krall:      { stable: 1, boom: 1.7, cooling: 0.7, crisis: 0.2, recovery: 1.2 },
  heimbau:    { stable: 1, boom: 0.6, cooling: 1, crisis: 1.4, recovery: 1.2 },
};
/** d: Bezirk mit Vorwort („im Südfeld“) */
const FOCUS_NEWS = {
  hofstetter: (d) => [`Hofstetter sammelt weiter, jetzt ${d}`, 'Kommerzialrat Hofstetter lässt ausrichten, er kaufe nur, was sein Großvater auch gekauft hätte.'],
  krall: (d) => [`Krall Capital sieht sich ${d} um`, 'Valentina Krall spricht von „ungehobenem Potenzial“. Die Hausmeister dort sprechen von Montag.'],
  heimbau: (d) => [`Heimbau sucht Häuser ${d}`, 'Obfrau Moser will leistbare Wohnungen sichern. Verkäufer mögen sich melden, Makler bitte nicht.'],
};
/** Sprüche. taken: Konkurrenz war schneller. talked: und der Spieler hatte schon verhandelt. lost: Spieler war schneller. passed: Spieler hat sie überholt. */
const QUOTES = {
  hofstetter: {
    taken: ['„Mein Vater hat schon gesagt: Wer überlegt, der mietet.“', '„Nichts für ungut. Beim nächsten Mal grüßen Sie halt vorher.“'],
    lost: ['„Schönes Haus. Passen Sie auf die Dachrinne auf, die ist ein Luder.“', '„In Ihrem Alter hätte ich das auch gekauft. Heute weiß ich es besser.“'],
    passed: ['„Größe ist nicht alles, junger Betrieb. Fragen Sie die Dinosaurier.“'],
  },
  krall: {
    taken: ['„Sie haben sicher noch überlegt. Ich hab überwiesen.“', '„Der Notar hatte zufällig einen Termin frei. Seit gestern.“'],
    talked: ['„Danke fürs Vorverhandeln.“'],
    lost: ['„Behalten Sie es. Ich brauch das Geld für etwas Größeres.“', '„Zu teuer gekauft. Aber mit Herz, nehm ich an.“'],
    passed: ['„Momentaufnahme. Ich hab schon wieder drei Banken am Telefon.“'],
  },
  heimbau: {
    taken: ['„Dreißig Familien freuen sich. Sie bestimmt auch.“', '„Wir haben einfach gefragt, was das Haus braucht.“'],
    lost: ['„Dann seien Sie bitte nett zu den Mietern. Wir schauen vorbei.“', '„Das hätte ein schöner Kindergarten werden können.“'],
    passed: ['„Gratuliere. Jetzt könnten Sie auch einmal unter Richtwert vermieten.“'],
  },
};
const quote = (state, r, key) => pick(state, QUOTES[r.id][key] ?? QUOTES[r.id].taken);

/** Ergänzt fehlende Felder (auch für ältere Spielstände). regard: −50 verfeindet … 50 verbunden. */
export function prepareRival(state, r) {
  r.regard ??= 0; r.focus ??= RIVALS[r.id].likes[0]; r.focusUntil ??= state.month + 12; r.behind ??= false;
  return r;
}

export function createRivals(state) {
  state.rivals = Object.entries(RIVALS).map(([id, d]) => prepareRival(state, { id, name: d.name, person: d.person, color: d.color, cash: d.cash, debt: 0, stress: 0, bankrupt: false, history: [], focus: pick(state, d.likes), focusUntil: int(state, 10, 30) }));
  for (const r of state.rivals) {
    const d = RIVALS[r.id];
    const pool = Object.values(state.properties).filter((p) => p.owner === 'private' && d.likes.includes(p.district) && d.types.includes(p.type));
    let spend = d.cash * 1.6;
    while (spend > 0 && pool.length) {
      const p = pool.splice(Math.floor(range(state, 0, pool.length)), 1)[0], v = valueOf(state, p);
      if (v > spend * 1.2) { if (chance(state, 0.8)) continue; else break; }
      p.owner = r.id; spend -= v; r.debt += v * d.leverage;
    }
    r.history.push(Math.round(rivalWorth(state, r)));
  }
  return state.rivals;
}
export const rivalProperties = (state, r) => Object.values(state.properties).filter((p) => p.owner === r.id);
/** Eigenkapital der Firma. Laufende Sanierungen zählen zu Kosten, wie beim Spieler. */
export const rivalWorth = (state, r) => r.cash - r.debt + rivalProperties(state, r).reduce((a, p) => a + valueOf(state, p) + (p.works?.paid ?? 0), 0);

/** Für die Anzeige: Schwerpunkt, Stil, Verhältnis zum Spieler, umkämpftes Inserat, Baustellen. */
export function rivalPlans(state, r) {
  if (r.bankrupt) return { focus: null, text: r.taken ? 'Gehört jetzt dir.' : 'Insolvent.', relation: 'neutral', contested: null, sites: 0 };
  const lust = TIMING[r.id][state.market.phase];
  const text = r.stress > 0.6 ? 'Braucht dringend Geld und verkauft.' : lust >= 1.4 ? `Kauft aggressiv, am liebsten ${DISTRICTS[r.focus].in}.` : lust < 0.5 ? 'Hält still und wartet ab.' : `Sucht vor allem ${DISTRICTS[r.focus].in}.`;
  return { focus: r.focus, text, relation: r.regard < -15 ? 'verschnupft' : r.regard > 15 ? 'wohlgesonnen' : 'neutral', contested: state.listings.find((l) => l.rival?.id === r.id)?.propertyId ?? null, sites: rivalProperties(state, r).filter((p) => p.construction).length };
}

/** Der Spieler hat etwas bekommen, das diese Firma wollte. */
export function playerBeat(state, rivalId, propertyId) {
  const r = state.rivals.find((x) => x.id === rivalId);
  if (!r || r.bankrupt) return;
  r.regard = clamp(r.regard - 7, -50, 50);
  notify(state, 'info', `${r.person}: ${quote(state, r, 'lost')}`, propertyId);
}

export function stepRivals(state) {
  const diff = DIFFICULTY[state.difficulty].rival, worth = netWorth(state);
  for (const r of state.rivals) {
    if (r.bankrupt) { r.history.push(0); if (!r.taken && state.month - r.bankruptAt > 40 && chance(state, 0.05)) comeback(state, r); continue; }
    const d = RIVALS[r.id], own = rivalProperties(state, r), assets = own.reduce((a, p) => a + valueOf(state, p), 0);
    r.cash += own.reduce((a, p) => a + Math.max(netRent(state, p), 0) * 0.9, 0) - (r.debt * (state.market.rate + 0.021)) / 12 - d.cash * 0.0016 * state.market.cpi;
    const ltv = assets ? r.debt / assets : 0;
    r.stress = clamp(r.stress + ((ltv > 0.82 ? 0.9 : ltv > 0.7 ? 0.5 : 0.1) + (r.cash < 0 ? 0.6 : 0) - r.stress) * 0.15, 0, 1);
    // Wer Luft hat, tilgt; wer schwimmt, spart nicht
    if (r.cash > d.cash * state.market.cpi && r.debt > 0) { const pay = Math.min(r.debt, (r.cash - d.cash * state.market.cpi) * 0.05); r.cash -= pay; r.debt -= pay; }
    r.regard += (0 - r.regard) * 0.01;
    stepFocus(state, r, d);
    stepPurchases(state, r, d, diff);
    stepEstate(state, r, d, own);
    const own2 = rivalWorth(state, r); // erst jetzt, sonst fehlt im Kaufmonat das neue Haus
    if (own2 < -300_000 * state.market.cpi && (state.market.phase === 'crisis' || state.market.phase === 'cooling')) collapse(state, r);
    r.history.push(Math.round(own2));
    if (r.history.length > 361) r.history.shift();
    if (!r.behind && worth > own2 && state.player.level >= 3 && !r.bankrupt) {
      r.behind = true;
      addNews(state, [`${state.player.companyName} zieht an ${r.name} vorbei`, `${r.person} nimmt es sportlich: ${quote(state, r, 'passed')}`, 'up']);
    } else if (r.behind && worth < own2 * 0.85) r.behind = false;
  }
}

/** Alle ein bis drei Jahre ein neuer Schwerpunkt; Krall jagt Stadtprojekten hinterher. */
function stepFocus(state, r, d) {
  const hype = r.id === 'krall' && state.market.projects.find((p) => p.stage === 'rumor' && PROJECTS[p.id].boost > 0 && d.likes.includes(PROJECTS[p.id].district));
  if (hype && r.focus !== PROJECTS[hype.id].district) { r.focus = PROJECTS[hype.id].district; r.focusUntil = state.month + 30; } else if (state.month < r.focusUntil) return;
  else {
    const next = d.likes.filter((k) => k !== r.focus);
    r.focus = pick(state, next); r.focusUntil = state.month + int(state, 18, 40);
  }
  addNews(state, [...FOCUS_NEWS[r.id](DISTRICTS[r.focus].in), 'neutral'], r.focus);
}

/** Geht den Spieler das Inserat etwas an? Nur wenn er es beobachtet oder schon am Tisch saß. */
const follows = (state, l) => l.talk != null || state.watch.includes(l.propertyId);

/** Käufe: Erst Interesse anmelden (für alle sichtbar), einen Monat später zuschlagen. */
function stepPurchases(state, r, d, diff) {
  const appetite = r.stress > 0.55 ? 0 : d.appetite * diff * TIMING[r.id][state.market.phase];
  const wanted = state.listings.find((l) => l.rival?.id === r.id);
  if (wanted) {
    const p = state.properties[wanted.propertyId];
    if (state.deals.some((x) => x.propertyId === p.id) || state.month <= wanted.rival.since) return;
    const price = Math.min(wanted.ask, wanted.rival.limit);
    if (r.stress > 0.55 || price < wanted.reserve || r.cash < price * (1 - d.leverage)) { delete wanted.rival; return; }
    if (!chance(state, 0.6)) return;
    const haggled = wanted.talk?.log.length > 1;
    buy(state, r, d, wanted, price);
    if (follows(state, wanted)) { notify(state, 'bad', `${r.name} hat ${p.address} gekauft. ${r.person}: ${quote(state, r, haggled ? 'talked' : 'taken')}`, p.id); state.watch = state.watch.filter((x) => x !== p.id); }
    return;
  }
  for (const l of state.listings) {
    const p = state.properties[l.propertyId];
    if (l.private || l.closed || l.rival || p.owner !== 'private' || state.deals.some((x) => x.propertyId === p.id) || state.month <= l.since || !d.types.includes(p.type)) continue;
    const limit = Math.round(l.reserve * range(state, 1.01, 1.03 + d.limit[1] * 0.06));
    const pull = p.district === r.focus ? 2.2 : d.likes.includes(p.district) ? 1 : 0.25;
    if (r.cash < limit * (1 - d.leverage) + 50_000 || !chance(state, appetite * pull * (0.5 + l.heat))) continue;
    // Heiße, beobachtete oder angefangene Inserate: offene Bieterrunde. Alles andere geht still über die Bühne
    if (l.heat < 0.45 && !follows(state, l)) { buy(state, r, d, l, limit); break; }
    l.rival = { id: r.id, name: r.name, limit, since: state.month, seen: follows(state, l) };
    l.heat = +clamp(l.heat + 0.2, 0, 1).toFixed(2);
    if (l.talk && !l.talk.over) { l.talk.reserve = Math.min(l.talk.ask, Math.max(l.talk.reserve, limit)); l.talk.log.push({ who: 'seller', text: `Nur dass Sie es wissen: ${r.person} hat auch angerufen. Und ein Angebot gemacht.`, good: false }); }
    if (l.rival.seen) notify(state, 'info', `Bieterrunde um ${p.address}: ${r.name} will auch. Nächsten Monat kann es weg sein.`, p.id);
    break;
  }
}

function buy(state, r, d, listing, price) {
  const p = state.properties[listing.propertyId];
  state.listings = state.listings.filter((x) => x !== listing);
  p.owner = r.id; r.cash -= price * (1 - d.leverage); r.debt += price * d.leverage;
  if (price > 2_500_000 * state.market.cpi) addNews(state, [`${r.name} kauft ${p.address}`, `Kaufpreis dem Vernehmen nach rund ${eur(Math.round(price / 1e5) * 1e5)}. ${p.type === 'plot' ? 'Die Wiese wurde nicht gefragt.' : 'Die Mieter erfuhren es im Stiegenhaus.'}`, 'neutral'], p.district);
}

/** Bestand: unter Druck verkaufen, sonst sanieren und bauen. */
function stepEstate(state, r, d, own) {
  if (!own.length) return;
  const free = own.filter((p) => !p.works && !p.construction && !state.listings.some((l) => l.propertyId === p.id));
  if ((r.stress > 0.6 || r.cash < 0) && free.length && chance(state, 0.4)) {
    const p = pick(state, free);
    // Ein Teil kommt sichtbar auf den Markt: die Gelegenheit für den Spieler
    if (chance(state, 0.5)) { const l = createListing(state, p, 'distress', 4); l.seller = r.person; state.listings.push(l); addNews(state, [`${r.name} trennt sich von ${p.address}`, `Offiziell eine „Portfoliobereinigung“. Inoffiziell hat die Bank angerufen.`, 'down'], p.district); }
    else { const v = valueOf(state, p) * 0.88, back = Math.min(r.debt, v * 0.65); p.owner = 'private'; r.debt -= back; r.cash += v - back; }
    return;
  }
  if (free.length && r.stress < 0.5 && chance(state, r.id === 'heimbau' ? 0.14 : 0.09)) {
    const p = pick(state, free);
    if (p.type !== 'plot' && p.condition < 82) { const cost = p.area * 90 * fitOut(state, p.district) * state.market.buildCost; if (r.cash > cost * 2) { r.cash -= cost; p.works = { kind: 'facade', contractor: 'solid', name: 'Fassade & Stiegenhaus', monthsTotal: 4, monthsDone: 0, cost, paid: cost, atticArea: 0, delayed: 0 }; } }
  }
  const site = r.id !== 'hofstetter' && r.stress < 0.45 && !own.some((p) => p.construction) && free.find((p) => p.type === 'plot');
  if (site && chance(state, 0.03)) {
    const key = r.id === 'krall' && ['donaulaende', 'gewerbepark'].includes(site.district) ? 'office' : ZONING[site.district] >= 4 ? 'housing' : 'rowhouses';
    const b = BUILDINGS[key], floors = Math.min(b.floors[1], ZONING[site.district]), area = Math.round(buildableArea(site, floors)), cost = Math.round(area * b.cost * fitOut(state, site.district) * state.market.buildCost);
    if (r.cash > cost * 0.3) {
      r.cash -= cost * 0.3; r.debt += cost * 0.7;
      site.construction = { key, name: b.name, floors, area, cost, paid: cost, monthsTotal: b.months + Math.max(0, floors - 6), monthsDone: 0, delayed: 0 };
      site.floors = floors; site.style = b.style;
      addNews(state, [`${r.name} baut ${DISTRICTS[site.district].in}: ${b.name}`, `${floors} Stockwerke an der Adresse ${site.address}. Der Kran steht schon, die Genehmigung angeblich auch.`, 'neutral'], site.district);
    }
  }
}

function collapse(state, r) {
  const own = rivalProperties(state, r).filter((p) => !state.deals.some((x) => x.propertyId === p.id));
  r.bankrupt = true; r.bankruptAt = state.month;
  const sold = [...own].sort((a, b) => valueOf(state, a) - valueOf(state, b)).filter((p) => !p.construction && p.type !== 'plot').slice(0, 6);
  addNews(state, [`${r.name} ist insolvent`, `${sold.length === 1 ? 'Ein Objekt kommt' : sold.length ? `${sold.length} Objekte kommen` : 'Nichts davon kommt'} in den nächsten Monaten unter den Hammer. ${r.person} war für eine Stellungnahme nicht erreichbar, dafür gut gebräunt.`, 'down']);
  notify(state, 'info', `${r.name} ist pleite. Halte Kapital für die Versteigerungen bereit.`);
  state.listings = state.listings.filter((l) => !own.some((p) => p.id === l.propertyId));
  for (const l of state.listings) if (l.rival?.id === r.id) delete l.rival;
  for (const p of own) { p.owner = 'private'; p.works = null; }
  sold.forEach((p, i) => { announceAuction(state, p.id, `Insolvenz ${r.name}`, { delay: int(state, 1, 3) + i }); });
  for (const p of Object.values(state.properties)) if (p.owner === r.id) p.owner = 'private';
  r.cash = 0; r.debt = 0;
}

/** Eine Pleite ist in dieser Branche selten das letzte Wort. */
function comeback(state, r) {
  Object.assign(r, { bankrupt: false, cash: RIVALS[r.id].cash * 0.7 * state.market.cpi, debt: 0, stress: 0, behind: true, focusUntil: state.month + 6 });
  addNews(state, [`${r.person} ist zurück`, `${r.name} firmiert mit frischem Geld und altem Briefpapier. „Man lernt aus Fehlern“, heißt es. Welche, blieb offen.`, 'neutral']);
}

/** Übernahmepreis: Eigenkapital plus Aufschlag. Schulden und Kassa der Firma gehen mit über. */
export function takeoverQuote(state, rivalId) {
  const r = state.rivals.find((x) => x.id === rivalId), worth = rivalWorth(state, r), list = rivalProperties(state, r);
  const price = Math.max(500_000, Math.round((Math.max(worth, 0) * (1.25 - r.stress * 0.35)) / 10_000) * 10_000);
  return { price, need: price - Math.min(0, Math.round(r.cash)), worth, // need: Ein Minus in der Kassa ist sofort auszugleichen
    count: list.length, debt: Math.round(r.debt), cash: Math.round(r.cash), assets: Math.round(worth + r.debt - r.cash) };
}

/** Überträgt alles an den Spieler. */
export function handOver(state, r, q) {
  const list = rivalProperties(state, r), ids = new Set(list.map((p) => p.id)), total = list.reduce((a, p) => a + valueOf(state, p), 0) || 1;
  book(state, 'purchase', -q.price); book(state, 'purchase', Math.round(r.cash));
  state.listings = state.listings.filter((l) => !ids.has(l.propertyId)); state.deals = state.deals.filter((d) => !ids.has(d.propertyId));
  for (const l of state.listings) if (l.rival?.id === r.id) delete l.rival;
  for (const p of list) {
    const v = valueOf(state, p), share = v / total, debt = Math.round(r.debt * share), price = Math.round(v);
    Object.assign(p, { owner: 'player', inspected: 2, purchase: { month: state.month, price, costs: 0 }, basis: price, depreciated: 0, total: 0, sale: null, applicants: [], advertised: false, rentLevel: 1, dontRenew: false });
    p.defects.forEach((d) => { d.known = true; });
    p.tenant = TYPES[p.type].single && p.occupied && p.type !== 'plot' ? sittingTenant(state, p) : null;
    if (debt >= 1000) state.player.loans.push({ id: `K${++state.serial}`, bankId: 'hypo', propertyId: p.id, amount: debt, balance: debt, margin: 0.021, kind: 'variable', rate: state.market.rate + 0.021, type: 'annuity', months: 300, left: 300, start: state.month, fixUntil: 0, payment: annuity(debt, state.market.rate + 0.021, 300) });
  }
  Object.assign(r, { bankrupt: true, taken: true, bankruptAt: state.month, cash: 0, debt: 0 });
  return list;
}

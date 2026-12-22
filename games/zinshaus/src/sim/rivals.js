/** Konkurrenz: kauft, verkauft, wächst und geht manchmal unter. */
import { RIVALS, DIFFICULTY } from './constants.js';
import { chance, clamp, pick, range } from './rng.js';
import { valueOf, netRent } from './property.js';
import { notify, addNews } from './news.js';
import { announceAuction } from './deals.js';

export function createRivals(state) {
  const rivals = Object.entries(RIVALS).map(([id, d]) => ({ id, name: d.name, person: d.person, color: d.color, cash: d.cash, debt: 0, stress: 0, bankrupt: false, history: [] }));
  state.rivals = rivals;
  for (const r of rivals) {
    const d = RIVALS[r.id];
    const pool = Object.values(state.properties).filter((p) => p.owner === 'private' && d.likes.includes(p.district) && d.types.includes(p.type));
    let spend = d.cash * 1.6;
    while (spend > 0 && pool.length) {
      const p = pool.splice(Math.floor(range(state, 0, pool.length)), 1)[0], v = valueOf(state, p);
      if (v > spend * 1.2) { if (chance(state, 0.8)) continue; else break; }
      p.owner = r.id; spend -= v; r.debt += v * d.leverage;
    }
    r.history.push(rivalWorth(state, r));
  }
  return rivals;
}
export const rivalProperties = (state, r) => Object.values(state.properties).filter((p) => p.owner === r.id);
export const rivalWorth = (state, r) => r.cash - r.debt + rivalProperties(state, r).reduce((a, p) => a + valueOf(state, p), 0);

export function stepRivals(state) {
  const diff = DIFFICULTY[state.difficulty].rival;
  for (const r of state.rivals) {
    if (r.bankrupt) { r.history.push(0); continue; }
    const d = RIVALS[r.id], own = rivalProperties(state, r), assets = own.reduce((a, p) => a + valueOf(state, p), 0);
    r.cash += own.reduce((a, p) => a + Math.max(netRent(state, p), 0) * 0.9, 0) - (r.debt * (state.market.rate + 0.021)) / 12 - d.cash * 0.0016;
    const ltv = assets ? r.debt / assets : 0;
    r.stress = clamp(r.stress + ((ltv > 0.82 ? 0.9 : ltv > 0.7 ? 0.5 : 0.1) + (r.cash < 0 ? 0.6 : 0) - r.stress) * 0.15, 0, 1);
    // Käufe aus dem Markt: Hier schnappt dir jemand etwas weg
    const appetite = d.appetite * diff * (1 + state.market.sentiment * 0.6) * (r.stress > 0.55 ? 0 : 1);
    for (const l of [...state.listings]) {
      const p = state.properties[l.propertyId];
      if (l.private || state.deals.some((x) => x.propertyId === p.id) || state.month <= l.since || !d.types.includes(p.type)) continue;
      const price = l.reserve * range(state, 1.01, 1.06);
      if (r.cash < price * (1 - d.leverage) + 50_000 || !chance(state, appetite * (d.likes.includes(p.district) ? 1.5 : 0.35) * (0.6 + l.heat))) continue;
      state.listings = state.listings.filter((x) => x !== l);
      p.owner = r.id; r.cash -= price * (1 - d.leverage); r.debt += price * d.leverage;
      if (state.watch.includes(p.id)) { notify(state, 'bad', `${r.name} hat dir ${p.address} weggeschnappt.`, p.id); state.watch = state.watch.filter((x) => x !== p.id); }
      else if (price > 2_500_000) addNews(state, [`${r.name} kauft ${p.address}`, `Kaufpreis dem Vernehmen nach rund ${(price / 1e6).toFixed(1).replace('.', ',')} Millionen Euro.`, 'neutral'], p.district);
      break;
    }
    // Unter Druck wird verkauft, sonst sanfte Aufwertung
    if ((r.stress > 0.6 || r.cash < 0) && own.length && chance(state, 0.4)) { const p = pick(state, own), v = valueOf(state, p) * 0.88; p.owner = 'private'; r.cash += v * 0.35; r.debt = Math.max(0, r.debt - v * 0.65); }
    if (own.length && chance(state, 0.16)) { const p = pick(state, own); if (p.type !== 'plot') { p.condition = clamp(p.condition + 14, 0, 95); p.visualFresh = 1; } }
    const worth = r.cash - r.debt + assets;
    if (worth < -400_000 && state.market.phase === 'crisis') {
      r.bankrupt = true;
      addNews(state, [`${r.name} ist insolvent`, `${own.length} Objekte kommen in den nächsten Monaten unter den Hammer.`, 'down']);
      notify(state, 'info', `${r.name} ist pleite. Halte Kapital für die Versteigerungen bereit.`);
      own.slice(0, 6).forEach((p, i) => { p.owner = 'private'; const a = announceAuction(state, p.id, `Insolvenz ${r.name}`); if (a) a.month += i; });
      own.slice(6).forEach((p) => { p.owner = 'private'; });
    }
    r.history.push(Math.round(worth));
    if (r.history.length > 361) r.history.shift();
  }
}

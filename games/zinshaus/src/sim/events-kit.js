/** Werkzeug für die Ereignisse: Objekt aussuchen, Beträge skalieren, Folgen buchen, Chancen in Worte fassen. */
import { int, chance, clamp, weighted } from './rng.js';
import { book, netWorth, playerProperties } from './bank.js';
import { totalArea } from './property.js';
import { moveOut } from './tenants.js';
import { saleBlocked } from './deals.js';
import { TYPES } from './constants.js';

// ── Auswahl ──
/** Fertige eigene Objekte mit Dach, auf die f zutrifft. */
export const props = (s, f = () => true) => playerProperties(s).filter((p) => p.type !== 'plot' && !p.construction && f(p));
/** Eines davon, große Häuser etwas öfter. */
export const one = (s, f) => { const l = props(s, f); return l.length ? weighted(s, l.map((p) => [p, Math.sqrt(totalArea(p))])) : null; };
export const P = (s, c) => s.properties[c.propertyId];
export const whole = (p) => !TYPES[p.type].single;
export const isHome = (p) => ['condo', 'house', 'tenement', 'apartments'].includes(p.type);
export const isOld = (p) => p.year > 0 && p.year < 1945;
/** „im Haus Domgasse 41“, „in der Wohnung Domgasse 91/Top 3“ … */
export const where = (p) => `${{ condo: 'in der Wohnung', shop: 'im Lokal', hall: 'in der Halle', hotel: 'im Hotel', plot: 'am Grundstück' }[p.type] ?? 'im Haus'} ${p.address}`;
export const Where = (p) => { const t = where(p); return t[0].toUpperCase() + t.slice(1); };
export const isMonth = (s, ...list) => list.includes(s.month % 12); // 0 = Jänner

// ── Beträge ──
/** Rechnung für ein Haus: Grundbetrag plus €/m², mit der Inflation gerechnet. */
export const bill = (s, p, base, perM2 = 0, cap = 3000) => Math.round((base + Math.min(totalArea(p), cap) * perM2) * s.market.cpi / 100) * 100;
/** Betrag passend zur Größe der Firma: Anteil am Eigenkapital in Grenzen. */
export const firm = (s, share, min, max) => Math.round(clamp(netWorth(s) * share, min * s.market.cpi, max * s.market.cpi) / 100) * 100;
export const small = (s, x) => Math.round(x * s.market.cpi / 10) * 10;
export const pay = (s, amount, id) => book(s, 'event', -Math.round(amount), id);
export const gain = (s, amount, id) => book(s, 'event', Math.round(amount), id);
/** Hinderungsgrund, wenn das Geld nicht reicht. part: Anteil des Betrags in ctx[key]. */
export const canPay = (key = 'cost', part = 1) => (s, c) => (s.player.cash < c[key] * part ? 'Dafür fehlt dir das Geld' : null);

/** Hinderungsgrund für einen Verkauf. part: Anteil des Preises in ctx.price. */
export const canSell = (part = 1) => (s, c) => saleBlocked(s, P(s, c), c.price * part);

// ── Wirkung ──
export const rep = (s, d) => { s.player.reputation = clamp(s.player.reputation + d, 0, 100); };
export const credit = (s, d) => { s.player.credit = clamp(s.player.credit + d, 0, 100); };
export const mood = (p, d) => { p.mood = clamp(p.mood + d, 0, 100); };
export const cond = (p, d) => { p.condition = clamp(p.condition + d, 8, 100); };
export const defect = (p, id, cost, known = false) => { const old = p.defects.find((d) => d.id === id); if (!old) p.defects.push({ id, cost: Math.round(cost / 100) * 100, known }); else if (known) old.known = true; };
/** n Mietparteien ziehen aus (Einzelobjekt: der Mieter). */
export function leave(s, p, n, reason) {
  if (!p.occupied) return;
  if (TYPES[p.type].single) moveOut(s, p, reason); else p.occupied = Math.max(0, p.occupied - n);
}
/** Folge in from bis to Monaten. */
export const later = (s, from, to, id, ctx) => s.events.queue.push({ month: s.month + int(s, from, to), id, ctx });
export const raise = (s, role, share) => { const t = s.player.team[role]; if (t) t.raise = +((t.raise ?? 0) + share).toFixed(3); };

// ── Chancen ── Was in detail() steht, ist genau die Wahrscheinlichkeit, mit der run() würfelt.
export const luck = (s, p) => chance(s, p);
export const odds = (p) => (p >= 0.85 ? 'geht fast immer gut' : p >= 0.65 ? 'gute Chancen' : p >= 0.52 ? 'eher ja als nein' : p >= 0.42 ? 'halbe-halbe' : p >= 0.25 ? 'riskant' : 'sehr riskant');
/** Mit eigener Rechtsabteilung steigen die Chancen bei Ämtern und Gerichten. */
export const legal = (s, p) => (s.player.team.lawyer ? Math.min(0.95, p + 0.25) : p);
export const legalHint = (s, p) => `${odds(legal(s, p))}${s.player.team.lawyer ? ', Dr. Aydın ist dabei' : ''}`;

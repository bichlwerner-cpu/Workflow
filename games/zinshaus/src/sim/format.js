/** Zahlen- und Datumsformat (Österreich). */
import { MONTHS, START_YEAR } from './constants.js';
const nf0 = new Intl.NumberFormat('de-AT', { maximumFractionDigits: 0, useGrouping: 'always' });
const nf1 = new Intl.NumberFormat('de-AT', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat('de-AT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const group = (s) => s.replace(/\u00a0|\u202f| /g, '.');
export const num = (x) => group(nf0.format(Math.round(x)));
/** € 1.234.567, mit geschützten Leerzeichen, damit Beträge am Zeilenende nicht zerreißen */
export const eur = (x) => `${x < -0.5 ? '−' : ''}€\u00a0${num(Math.abs(x))}`;
/** +€ 1.200 / −€ 300 */
export const eurSigned = (x) => (x > 0.5 ? '+' : '') + eur(x);
/** Kurzform: € 950, € 48,2 Tsd., € 3,46 Mio. */
export function eurShort(x) {
  const a = Math.abs(x), sign = x < 0 ? '−' : '';
  if (a >= 1e6) return `${sign}€\u00a0${nf2.format(a / 1e6)}\u00a0Mio.`;
  if (a >= 1e5) return `${sign}€\u00a0${num(a / 1e3)}\u00a0Tsd.`;
  if (a >= 1e4) return `${sign}€\u00a0${nf1.format(a / 1e3)}\u00a0Tsd.`;
  return `${sign}€\u00a0${num(a)}`;
}
export const rentM2 = (x) => `€\u00a0${nf2.format(x)}`;
export const pct = (x, d = 1) => `${(d === 0 ? nf0 : d === 1 ? nf1 : nf2).format(x * 100).replace('-', '−')}\u00a0%`;
export const pctSigned = (x, d = 1) => (x > 0 ? '+' : '') + pct(x, d);
export const yearOf = (m) => START_YEAR + Math.floor(m / 12);
export const monthName = (m) => MONTHS[((m % 12) + 12) % 12];
export const dateLabel = (m) => `${monthName(m)} ${yearOf(m)}`;
export const monthsLabel = (n) => (n === 1 ? '1 Monat' : n < 24 ? `${n} Monate` : `${Math.round(n / 12)} Jahre`);
/** Im Dativ: „in 3 Monaten“, „seit 2 Jahren“ */
export const monthsDative = (n) => monthsLabel(n).replace('Monate', 'Monaten').replace('Jahre', 'Jahren');

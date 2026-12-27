/** Aufgaben: führen durch die ersten Schritte und setzen danach Meilensteine. */
import { playerProperties, netWorth, totalDebt, assetValue, portfolioNetRent, monthlyDebtService, book } from './bank.js';
import { vacancy } from './property.js';
import { notify } from './news.js';

const own = (s, f = () => true) => playerProperties(s).filter(f);
/** Stand der Zielliste. Ziele mit höherem set kennt ein älterer Spielstand noch nicht (prepareGoals). */
export const GOAL_SET = 2;
/** kind: 'guide' (Einstieg, der Reihe nach) | 'milestone'. level: wird erst ab dieser Stufe angeboten. progress → [ist, soll]. */
export const GOALS = [
  { id: 'fix-first', kind: 'guide', title: 'Bring eine Wohnung auf Vordermann', text: 'Wähle dein Objekt und starte eine Sanierung.', reward: 2000, progress: (s) => [s.player.stats.works + (own(s, (p) => p.works).length ? 1 : 0), 1] },
  { id: 'first-tenant', kind: 'guide', title: 'Finde deinen ersten Mieter', text: 'Inseriere eine leere Wohnung und such dir jemanden aus.', reward: 1500, progress: (s) => [s.player.stats.leases, 1] },
  { id: 'inspect', kind: 'guide', title: 'Schau genau hin', text: 'Besichtige ein Objekt am Markt, bevor du kaufst.', reward: 1000, progress: (s) => [s.player.stats.visits, 1] },
  { id: 'haggle', kind: 'guide', title: 'Verhandle unter dem Angebotspreis', text: 'Einige dich auf mindestens 3 % weniger als verlangt.', reward: 2500, progress: (s) => [s.player.stats.haggled, 1] },
  { id: 'buy-first', kind: 'guide', title: 'Kaufe ein Objekt', text: 'Mit Kredit oder bar. Vergiss die Nebenkosten nicht.', reward: 3000, progress: (s) => [s.player.stats.bought, 1] },
  { id: 'solid', set: 2, kind: 'guide', title: 'Mach etwas Solides daraus', text: 'Saniere ein abgewohntes Objekt, bis der Zustand „solide“ oder besser ist.', reward: 1500, progress: (s) => [s.player.stats.solid ?? 0, 1] },
  { id: 'positive', kind: 'guide', title: 'Verdiene € 1.000 im Monat', text: 'Mieten minus Kosten und Raten, ohne dein Gehalt.', reward: 3000, progress: (s) => [Math.max(0, Math.round(portfolioNetRent(s) - monthlyDebtService(s))), 1000] },
  { id: 'haggle-five', set: 2, kind: 'guide', title: 'Handle fünf Prozent herunter', text: 'Hör zu, was dein Gegenüber braucht, und bring das passende Argument.', reward: 2500, progress: (s) => [s.player.stats.haggled5 ?? 0, 1] },
  { id: 'court', set: 2, kind: 'guide', level: 2, title: 'Geh ans Bezirksgericht', text: 'Hinterleg ein Vadium und biete bei einer Versteigerung mit. Gewinnen musst du nicht.', reward: 2500, progress: (s) => [s.player.stats.courts ?? 0, 1] },
  { id: 'helper', set: 2, kind: 'guide', level: 2, title: 'Lass andere für dich arbeiten', text: 'Stell jemanden ein oder beleihe ein eigenes Haus neu.', reward: 2000, progress: (s) => [(s.player.stats.hired ?? 0) + (s.player.stats.refinanced ?? 0), 1] },
  { id: 'five', kind: 'milestone', title: 'Fünf Objekte', text: 'Besitze fünf Objekte gleichzeitig.', reward: 8000, progress: (s) => [own(s).length, 5] },
  { id: 'tenement', kind: 'milestone', title: 'Hausherr', text: 'Kaufe dein erstes ganzes Zinshaus.', reward: 20_000, progress: (s) => [own(s, (p) => p.type === 'tenement').length, 1] },
  { id: 'flip', kind: 'milestone', title: 'Guter Riecher', text: 'Verkaufe ein Objekt mit € 50.000 Gewinn.', reward: 5000, progress: (s) => [Math.max(0, Math.round(s.player.stats.bestFlip)), 50_000] },
  { id: 'hammer', kind: 'milestone', title: 'Zum Dritten!', text: 'Gewinne eine Zwangsversteigerung.', reward: 6000, progress: (s) => [s.player.stats.auctions, 1] },
  { id: 'million', kind: 'milestone', title: 'Die erste Million', text: 'Erreiche € 1.000.000 Eigenkapital.', reward: 15_000, progress: (s) => [Math.max(0, Math.round(netWorth(s))), 1_000_000] },
  { id: 'full-house', kind: 'milestone', title: 'Volles Haus', text: 'Alle Einheiten vermietet, bei mindestens 20 Einheiten.', reward: 20_000, progress: (s) => { const l = own(s, (p) => p.type !== 'plot' && !p.construction); const u = l.reduce((a, p) => a + p.units, 0); return [u >= 20 && l.every((p) => vacancy(p) === 0) ? 1 : 0, 1]; } },
  { id: 'builder', kind: 'milestone', title: 'Bauherr', text: 'Stelle einen Neubau fertig.', reward: 60_000, progress: (s) => [s.player.stats.built, 1] },
  { id: 'debtfree', kind: 'milestone', title: 'Schuldenfrei', text: 'Besitze Immobilien um € 2 Mio. ganz ohne Kredit.', reward: 50_000, progress: (s) => [totalDebt(s) < 1 ? Math.round(assetValue(s)) : 0, 2_000_000] },
  { id: 'districts', kind: 'milestone', title: 'In jedem Bezirk zu Hause', text: 'Besitze in allen sieben Bezirken ein Objekt.', reward: 100_000, progress: (s) => [new Set(own(s).map((p) => p.district)).size, 7] },
  { id: 'cash-cow', kind: 'milestone', title: '€ 50.000 im Monat', text: 'Monatlicher Überschuss nach Kosten und Raten, ohne dein Gehalt.', reward: 100_000, progress: (s) => [Math.max(0, Math.round(portfolioNetRent(s) - monthlyDebtService(s))), 50_000] },
  { id: 'number-one', kind: 'milestone', title: 'Nummer eins', text: 'Überhole alle Konkurrenten beim Eigenkapital.', reward: 250_000, progress: (s) => { const w = netWorth(s); return [s.rivals.filter((r) => w > (r.history.at(-1) ?? 0)).length, s.rivals.length]; } },
  { id: 'legend', kind: 'milestone', title: 'Legende von Marienbruck', text: 'Erreiche € 25 Mio. Eigenkapital.', reward: 0, progress: (s) => [Math.max(0, Math.round(netWorth(s))), 25_000_000] },
];

export function checkGoals(state) {
  const done = [];
  for (const g of GOALS) {
    if (state.goals.done[g.id] !== undefined) continue;
    const [a, b] = g.progress(state);
    if (a >= b) {
      state.goals.done[g.id] = state.month;
      if (g.reward && state.scenario !== 'sandbox') book(state, 'event', g.reward);
      done.push(g.id);
      notify(state, 'good', `Ziel erreicht: ${g.title}`);
    }
  }
  return done;
}
/** Ältere Spielstände: Wer schon Hausherr ist, braucht die später dazugekommenen Einstiegsziele nicht mehr. Sie gelten still als erledigt, ohne Prämie. */
export function prepareGoals(state) {
  if ((state.goals.set ?? 1) < GOAL_SET && state.player.level >= 3) for (const g of GOALS) if ((g.set ?? 1) > (state.goals.set ?? 1)) state.goals.done[g.id] ??= state.month;
  state.goals.set = GOAL_SET;
}
/** Eigenes Einzelobjekt, das leer steht und gleich vermietet werden könnte. */
const lettable = (p) => p.type !== 'plot' && p.units === 1 && !p.occupied && !p.works && !p.construction && !p.sale;
/** Das aktuelle Einstiegsziel zuerst, dann die Meilensteine nach Fortschritt. */
export const currentGoals = (state) => {
  // Ohne eigenes Objekt geht es zuerst ums Kaufen, nicht ums Sanieren und Vermieten
  const bare = !own(state).length, later = (g) => state.player.level < (g.level ?? 1) || (bare && ['fix-first', 'first-tenant', 'solid', 'positive'].includes(g.id));
  const open = GOALS.filter((g) => state.goals.done[g.id] === undefined && !later(g)).map((g) => ({ ...g, value: g.progress(state) }));
  // Steht etwas leer oder ist gerade jemand eingezogen, kommt der Mieter vor der Sanierung
  const tenant = open.find((g) => g.id === 'first-tenant');
  if (open[0]?.id === 'fix-first' && tenant && (tenant.value[0] > 0 || own(state, lettable).length)) open.sort((a, b) => (b === tenant) - (a === tenant));
  return [...open.filter((g) => g.kind === 'guide').slice(0, 1), ...open.filter((g) => g.kind === 'milestone').sort((a, b) => b.value[0] / b.value[1] - a.value[0] / a.value[1])];
};
/** Ist das aktuelle Ziel (oder das mit dieser id) schon erfüllt? Gutgeschrieben wird es beim Monatswechsel. */
export function goalDone(state, id = currentGoals(state)[0]?.id) {
  const g = GOALS.find((x) => x.id === id);
  if (!g) return false;
  const [now, target] = g.progress(state);
  return now >= target;
}

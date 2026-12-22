/** Zeitung „Marienbrucker Bote“: kurze Meldungen, neueste zuerst. */
import { FLAVOUR } from './news-content.js';
import { chance, pick } from './rng.js';

export function addNews(state, [headline, body, tone = 'neutral'], district = null) {
  state.news.unshift({ id: ++state.serial, month: state.month, headline, body, tone, district });
  if (state.news.length > 80) state.news.length = 80;
  state.fresh?.news.push(state.news[0]);
}
/** Hinweis an den Spieler (Toast). tone: good | bad | info */
export function notify(state, tone, text, propertyId = null) {
  const n = { id: ++state.serial, month: state.month, tone, text, propertyId };
  state.notices.unshift(n);
  if (state.notices.length > 60) state.notices.length = 60;
  state.fresh?.notices.push(n);
}

/** Stadtleben: In ruhigen Monaten druckt der Bote auch, was sonst niemand gefragt hat. Jede Meldung frühestens nach vier Jahren wieder. */
export function flavourNews(state) {
  if (state.fresh?.news.length || !chance(state, 0.45)) return;
  const seen = (state.flags.flavour ??= {});
  const list = FLAVOUR.filter((f, i) => !(state.month - seen[i] < 48) && (!f.when || f.when(state)));
  if (!list.length) return;
  // Meldungen mit Bezug zur Lage gehen vor
  const fitting = list.filter((f) => f.when), f = pick(state, fitting.length && chance(state, 0.6) ? fitting : list);
  seen[FLAVOUR.indexOf(f)] = state.month;
  addNews(state, [f.head, f.body, f.tone ?? 'neutral'], f.district ?? null);
}

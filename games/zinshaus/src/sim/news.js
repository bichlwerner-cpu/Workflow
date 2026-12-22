/** Zeitung „Marienbrucker Bote“: kurze Meldungen, neueste zuerst. */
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

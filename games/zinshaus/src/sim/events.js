/**
 * Ereignis-Maschine. Die Inhalte stehen in events-content.js.
 *
 * Ein Ereignis:
 * {
 *   id, title, category: 'house'|'tenant'|'market'|'city'|'office'|'rival'|'season',
 *   weight,                      // relative Häufigkeit
 *   cooldown,                    // Monate bis zur Wiederholung (Standard 18)
 *   minLevel?, once?,
 *   when(state) → ctx | null,    // ctx muss JSON-fähig sein (IDs statt Objekte)
 *   text(state, ctx) → string,
 *   choices: [{ label, detail?(state, ctx) → string, need?(state, ctx) → string|null (Hinderungsgrund), run(state, ctx) → Ergebnistext }]
 * }
 */
import { EVENTS } from './events-content.js';
import { chance, weighted, int } from './rng.js';
import { DIFFICULTY } from './constants.js';

const byId = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

export function stepEvents(state) {
  const diff = DIFFICULTY[state.difficulty].event;
  if (state.events.active.length >= 2 || state.month < 2) return;
  const owned = Object.values(state.properties).filter((p) => p.owner === 'player').length;
  if (!chance(state, Math.min(0.5, (0.17 + Math.min(owned, 12) * 0.014) * diff) * (state.player.team.manager ? 0.85 : 1))) return;
  const list = [];
  for (const e of EVENTS) {
    if (e.minLevel && state.player.level < e.minLevel) continue;
    const last = state.events.last[e.id];
    if (last !== undefined && (e.once || state.month - last < (e.cooldown ?? 18))) continue;
    const ctx = e.when ? e.when(state) : {};
    if (ctx) list.push([{ e, ctx }, e.weight ?? 1]);
  }
  if (!list.length) return;
  const { e, ctx } = weighted(state, list);
  triggerEvent(state, e.id, ctx);
}

export function triggerEvent(state, id, ctx = {}) {
  const ev = { uid: ++state.serial, id, ctx, month: state.month };
  state.events.last[id] = state.month;
  state.events.active.push(ev);
  return ev;
}

/** Für die Anzeige aufbereitet. */
export function describeEvent(state, ev) {
  const e = byId[ev.id];
  if (!e) return null;
  return {
    uid: ev.uid, id: ev.id, title: typeof e.title === 'function' ? e.title(state, ev.ctx) : e.title, category: e.category, propertyId: ev.ctx.propertyId ?? null, text: e.text(state, ev.ctx),
    choices: e.choices.map((c, index) => ({ index, label: typeof c.label === 'function' ? c.label(state, ev.ctx) : c.label, detail: c.detail ? c.detail(state, ev.ctx) : '', blocked: c.need ? c.need(state, ev.ctx) : null })),
  };
}

export function resolveEvent(state, uid, index) {
  const ev = state.events.active.find((x) => x.uid === uid);
  if (!ev) return { ok: false, error: 'Dieses Ereignis ist schon erledigt.' };
  const c = byId[ev.id]?.choices[index];
  if (!c) return { ok: false, error: 'Unbekannte Auswahl.' };
  const blocked = c.need?.(state, ev.ctx);
  if (blocked) return { ok: false, error: blocked };
  const text = c.run(state, ev.ctx) ?? '';
  state.events.active = state.events.active.filter((x) => x !== ev);
  state.events.log.unshift({ month: state.month, id: ev.id, title: typeof byId[ev.id].title === 'function' ? byId[ev.id].title(state, ev.ctx) : byId[ev.id].title, choice: index, text });
  if (state.events.log.length > 40) state.events.log.length = 40;
  return { ok: true, text };
}
export const eventCount = EVENTS.length;
export const rollMonths = (state, a, b) => int(state, a, b);

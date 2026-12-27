/**
 * Ereignis-Maschine. Die Inhalte stehen in events-content.js.
 *
 * Ein Ereignis:
 * {
 *   id, title (Text oder Funktion), category: 'house'|'tenant'|'market'|'city'|'office'|'rival'|'season',
 *   weight,                      // relative Häufigkeit; 0 = nur als Folge eines anderen Ereignisses
 *   cooldown,                    // Monate bis zur Wiederholung (Standard 24)
 *   minLevel?, maxLevel?, once?,
 *   when(state, ctx?) → ctx | null,  // ctx muss JSON-fähig sein (IDs statt Objekte). Folgeereignisse bekommen ihren alten ctx und dürfen absagen
 *   text(state, ctx) → string,
 *   choices: [{ label, show?(state, ctx) → boolean (sonst fehlt die Auswahl), detail?(state, ctx) → string, need?(state, ctx) → string|null (Hinderungsgrund),
 *              run(state, ctx) → Ergebnistext oder { text, propertyId }, wenn die Oberfläche „Haus zeigen“ anbieten soll }]
 * }
 * Mindestens eine Auswahl hat nie einen Hinderungsgrund. Bleibt ein Ereignis drei Monate liegen, gilt die letzte freie Auswahl.
 * silence?: stattdessen diese Auswahl (Index) oder 'lapse', wenn sich die Sache ohne Antwort einfach erledigt.
 * ctx.name: Mieter, um den es geht. Zieht er vorher aus, ist das Ereignis gegenstandslos.
 * ctx.propertyId: Haus, um das es geht (gehört dem Spieler, außer ctx.foreign ist gesetzt); ctx.rival: Konkurrent im Bild.
 * Die Kennung (id) bestimmt über Stichwörter das Bild in ui/illustrations.js.
 */
import { EVENTS } from './events-content.js';
import { chance, weighted } from './rng.js';
import { DIFFICULTY } from './constants.js';
import { netWorth } from './bank.js';
import { notify } from './news.js';

const byId = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
const text = (x, state, ctx) => (typeof x === 'function' ? x(state, ctx) : x);
/** Gehört das Haus, um das es geht, noch dem Spieler? (ctx.foreign: es ging nie um ein eigenes) */
const sold = (state, ctx) => ctx.propertyId && !ctx.foreign && state.properties[ctx.propertyId]?.owner !== 'player';
const gone = (state, ctx) => ctx.name && state.properties[ctx.propertyId]?.tenant?.name !== ctx.name;
const stale = (state, ctx) => sold(state, ctx) || gone(state, ctx);

export function stepEvents(state) {
  const ev = state.events;
  for (const x of [...ev.active]) {
    if (!byId[x.id] || stale(state, x.ctx)) ev.active = ev.active.filter((y) => y !== x);
    else if (state.month - x.month >= 3) {
      const silence = byId[x.id].silence, d = describeEvent(state, x);
      if (silence === 'lapse') { ev.active = ev.active.filter((y) => y !== x); notify(state, 'info', `„${d.title}“: Du hast nicht geantwortet, die Sache hat sich erledigt.`, x.ctx.propertyId ?? null); continue; }
      const c = [d.choices.find((y) => y.index === silence), ...[...d.choices].reverse()].find((y) => y && !y.blocked);
      const r = resolveEvent(state, x.uid, c.index);
      notify(state, 'info', `Du hast nicht geantwortet, also galt „${c.label}“. ${r.text}`, x.ctx.propertyId ?? null);
    }
  }
  // Folgen früherer Entscheidungen
  for (const q of [...ev.queue]) {
    if (state.month < q.month || ev.active.length >= 3) continue;
    ev.queue = ev.queue.filter((x) => x !== q);
    const e = byId[q.id], ctx = !e || stale(state, q.ctx) ? null : e.when ? e.when(state, q.ctx) : q.ctx;
    if (ctx) triggerEvent(state, q.id, ctx);
  }
  if (ev.active.length >= 2 || state.month - (state.begun ?? 0) < 2) return;
  const owned = Object.values(state.properties).filter((p) => p.owner === 'player').length, diff = DIFFICULTY[state.difficulty].event;
  if (!chance(state, Math.min(0.5, (0.2 + Math.min(owned, 12) * 0.014) * (0.6 + 0.4 * diff)))) return;
  const list = [];
  for (const e of EVENTS) {
    if (!e.weight || (e.minLevel && state.player.level < e.minLevel) || (e.maxLevel && state.player.level > e.maxLevel)) continue;
    const last = ev.last[e.id];
    if (last !== undefined && (e.once || state.month - last < (e.cooldown ?? 24))) continue;
    const ctx = e.when ? e.when(state) : {};
    // Was man noch nie erlebt hat, kommt eher dran
    if (ctx) list.push([{ e, ctx }, e.weight * (last === undefined ? 1.6 : 1)]);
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
  if (stale(state, ev.ctx)) {
    const away = !sold(state, ev.ctx);
    return { uid: ev.uid, id: ev.id, title: text(e.title, state, ev.ctx), category: e.category, propertyId: away ? ev.ctx.propertyId : null, text: away ? `${ev.ctx.name} ist inzwischen ausgezogen. Damit hat sich die Sache erledigt.` : 'Das betrifft ein Haus, das dir nicht mehr gehört. Soll sich jemand anderer darum kümmern.', choices: [{ index: 0, label: away ? 'Ablegen' : 'Weiterleiten', detail: '', blocked: null }] };
  }
  return {
    uid: ev.uid, id: ev.id, title: text(e.title, state, ev.ctx), category: e.category, propertyId: ev.ctx.propertyId ?? null, text: e.text(state, ev.ctx),
    choices: e.choices.map((c, index) => ({ c, index })).filter(({ c }) => !c.show || c.show(state, ev.ctx)).map(({ c, index }) => ({ index, label: text(c.label, state, ev.ctx), detail: c.detail ? c.detail(state, ev.ctx) : '', blocked: c.need?.(state, ev.ctx) || null })),
  };
}

/** Führt eine Auswahl aus. effect fasst zusammen, was sich dadurch sofort geändert hat. propertyId (oder null): Haus, das dabei neu auf den Tisch gekommen ist. */
export function resolveEvent(state, uid, index) {
  const ev = state.events.active.find((x) => x.uid === uid);
  if (!ev) return { ok: false, error: 'Dieses Ereignis ist schon erledigt.' };
  const done = () => { state.events.active = state.events.active.filter((x) => x !== ev); };
  if (stale(state, ev.ctx)) { const r = sold(state, ev.ctx) ? 'Weitergeleitet.' : 'Abgelegt.'; done(); return { ok: true, text: r, effect: { cash: 0, reputation: 0, credit: 0, worth: 0 } }; }
  const c = byId[ev.id]?.choices[index];
  if (!c || (c.show && !c.show(state, ev.ctx))) return { ok: false, error: 'Unbekannte Auswahl.' };
  const blocked = c.need?.(state, ev.ctx);
  if (blocked) return { ok: false, error: blocked };
  const pl = state.player, before = { cash: pl.cash, reputation: pl.reputation, credit: pl.credit, worth: netWorth(state) }, title = text(byId[ev.id].title, state, ev.ctx);
  const out = c.run(state, ev.ctx) ?? '', result = out.text ?? out;
  done();
  state.events.log.unshift({ month: state.month, id: ev.id, title, choice: index, text: result });
  if (state.events.log.length > 40) state.events.log.length = 40;
  return { ok: true, text: result, propertyId: out.propertyId ?? null, effect: { cash: Math.round(pl.cash - before.cash), reputation: Math.round(pl.reputation - before.reputation), credit: Math.round(pl.credit - before.credit), worth: Math.round(netWorth(state) - before.worth) } };
}
export const eventCount = EVENTS.length;

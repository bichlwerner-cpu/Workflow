/** Bauplan eines Hauses: lokale Koordinaten, Fassadenseiten (Straße, Hof, Feuermauer), Geschoße, stabile Zufallswerte. */
import { PALETTE } from '../env.js';
import { quadFrames } from './geo.js';

/** Stellt je Hausseite fest, wo ein Nachbar direkt anschließt: [{ a, b, id }] in Metern entlang der Fassade (von außen gesehen links → rechts). */
export function findNeighbours(houses) {
  const out = new Map(), byBlock = new Map();
  for (const h of houses) { out.set(h.id, [[], [], [], []]); if (h.attached) (byBlock.get(h.blockId) ?? byBlock.set(h.blockId, []).get(h.blockId)).push(h); }
  for (const list of byBlock.values()) for (const h of list) quadFrames(h.corners).forEach((F, i) => {
    for (const o of list) { if (o === h) continue; quadFrames(o.corners).forEach((G) => {
      if (F.nx * G.nx + F.nz * G.nz > -0.97) return;
      const s = (x, z) => [(x - F.ox) * F.tx + (z - F.oz) * F.tz, (x - F.ox) * F.nx + (z - F.oz) * F.nz], [ua, wa] = s(G.ox, G.oz), [ub, wb] = s(G.ox + G.tx * G.L, G.oz + G.tz * G.L);
      const a = Math.max(0, Math.min(ua, ub)), b = Math.min(F.L, Math.max(ua, ub));
      if (Math.abs(wa) < 0.6 && Math.abs(wb) < 0.6 && b - a > 0.8) out.get(h.id)[i].push({ a, b, id: o.id });
    }); }
  });
  return out;
}

/** Höhe des Erdgeschoßbodens: am Hang so hoch, dass bergseits kaum etwas verschwindet; talseits entsteht ein Sockelgeschoß. */
function baseHeight(plan, h) {
  const g = h.corners.map((c) => plan.heightAt(c.x, c.z)), lo = Math.min(...g), hi = Math.max(...g);
  return { base: lo + (hi - lo) * (h.attached ? 1 : 0.72) + 0.12, lo, hi };
}

export class House {
  constructor(plan, data, view, neighbours, g, c) {
    const { base, lo } = baseHeight(plan, data), cx = data.center.x, cz = data.center.z;
    Object.assign(this, { plan, data, view, g, c, base, seed: data.seed, style: view.style, floors: view.floors, district: data.district });
    this.q = data.corners.map((p) => ({ x: p.x - cx, z: p.z - cz }));
    this.skirt = lo - base - 0.9; // Unterkante der Mauern unter dem tiefsten Geländepunkt
    const fr = quadFrames(this.q), main = data.frontEdges[0];
    this.main = main; this.fronts = [0, 1, 2, 3].map((i) => data.frontEdges.includes(i));
    this.edges = fr.map((F, i) => ({ i, F, covers: neighbours[i], kind: this.fronts[i] ? 'front' : !data.attached ? 'side' : i === (main + 2) % 4 ? 'rear' : 'party' }));
    this.levels = []; this.eave = 0; this.top = 6;
    this.wall = this.pick(PALETTE.walls[data.district], 11); this.tile = this.pick(PALETTE.roofTile, 12); this.slate = this.pick(PALETTE.roofSlate, 13);
    this.moving = null; // bewegtes Teil (Kranausleger): { x, y, z }
  }
  /** Stabiler Zufall 0..1 je Haus und Zweck; unabhängig vom Bauzustand. */
  r(i, j = 0) { let h = Math.imul(this.seed ^ Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(j + 7, 0x85ebca6b), 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x27d4eb2f); h ^= h >>> 13; return (h >>> 0) / 4294967296; }
  pick(list, i, j) { return list[Math.floor(this.r(i, j) * list.length)]; }
  chance(p, i, j) { return this.r(i, j) < p; }
  /** Geschoße anlegen: Erdgeschoßhöhe, Regelgeschoß, optional niedrigeres oberstes Geschoß. */
  storeys(ground, regular, last = regular) {
    let v = 0; this.levels = [];
    for (let k = 0; k < this.floors; k++) { const h = k === 0 ? ground : k === this.floors - 1 ? last : regular; this.levels.push({ v, h }); v += h; }
    this.eave = this.top = v; return this.levels;
  }
  /** Ist der Fassadenabschnitt frei von Nachbarhäusern? */
  free(e, u0, u1) { return !e.covers.some((c) => u1 > c.a - 0.2 && u0 < c.b + 0.2); }
  ground(x, z) { return this.plan.heightAt(x + this.data.center.x, z + this.data.center.z) - this.base; }
  groundAt(F, u, w = 0) { return this.ground(F.ox + F.tx * u + F.nx * w, F.oz + F.tz * u + F.nz * w); }
}

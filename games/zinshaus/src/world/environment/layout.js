/**
 * Gemeinsame Vermessung der Umgebung: erweitert den Stadtplan um einen Randstreifen, zerlegt jede Rasterzelle in
 * Fahrbahn, Gehsteig und Innenfläche und beantwortet „Ist hier frei?“ für alles, was aufgestellt wird.
 *
 * Eine Zelle hat vier Seiten im Uhrzeigersinn (0 Nord, 1 Ost, 2 Süd, 3 West). Seite k läuft von Ecke k nach Ecke k+1,
 * also in Fahrtrichtung der Autos auf dieser Straßenhälfte (Rechtsverkehr).
 */
import { quadPoint, BRIDGE_COLS, RIVER_ROW } from '../../sim/cityplan.js';
import { noise2, fbm, smoothstep } from './kit.js';

export const MARGIN = 46; // Breite des Randstreifens rund um die Stadt
export const LIFT = 0.14; // Gehsteighöhe über der Fahrbahn
export const sub = (a, b) => ({ x: a.x - b.x, z: a.z - b.z });
export const len = (a) => Math.hypot(a.x, a.z);
export const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
export const unit = (a) => { const l = len(a) || 1; return { x: a.x / l, z: a.z / l }; };
export const along = (p, dir, t) => ({ x: p.x + dir.x * t, z: p.z + dir.z * t });
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** Halbe Fahrbahnbreite je Straßentyp; der Rest bis zur halben Straßenbreite ist Gehsteig. */
const ROAD = { alt: 2.9, villa: 3.3, lane: 4.2, street: 5.0, quay: 5.0, ring: 6.2, bridge: 5.0, exit: 3.3 };
/** Ausfallstraßen: Rasterlinie und Seite, an der sie die Stadt verlassen. */
const EXITS = [['v', 4, -1], ['v', 7, -1], ['v', 1, 8], ['v', 5, 8], ['v', 8, 8], ['h', -1, 3], ['h', 10, 4], ['h', 10, 7], ['h', -1, 7]];

export function createLayout(plan) {
  const { nodes, cols, rows, houses } = plan, top = plan.heightAt;
  const river = plan.river.level;

  // ── Knoten samt Randstreifen ──
  const grid = new Map(), key = (i, j) => `${i},${j}`;
  for (let i = -1; i <= cols + 1; i++) for (let j = -1; j <= rows + 1; j++) {
    const n = nodes[Math.min(cols, Math.max(0, i))][Math.min(rows, Math.max(0, j))];
    grid.set(key(i, j), { i, j, x: n.x + (i < 0 ? -MARGIN : i > cols ? MARGIN : 0), z: n.z + (j < 0 ? -MARGIN : j > rows ? MARGIN : 0) });
  }
  const node = (i, j) => grid.get(key(i, j));

  // ── Straßen mit Profil ──
  const districtOf = (i, j) => plan.blocks[j * cols + i] && i >= 0 && i < cols && j >= 0 && j < rows ? plan.blocks[j * cols + i] : null;
  const streets = new Map();
  const define = (id, a, b, width, kind, name, sides) => {
    const near = sides.filter(Boolean).map((x) => x.district);
    const type = kind === 'lane' ? (near.includes('altstadt') ? 'alt' : near.every((d) => d === 'neustift') ? 'villa' : 'lane') : kind;
    streets.set(id, { id, a, b, width, kind, name, type, half: width / 2, road: ROAD[type], districts: near });
  };
  for (const s of plan.streets) { const [i, j] = s.a, h = s.id[0] === 'h'; define(s.id, s.a, s.b, s.width, s.kind, s.name, h ? [districtOf(i, j - 1), districtOf(i, j)] : [districtOf(i - 1, j), districtOf(i, j)]); }
  for (const [dir, i, j] of EXITS) define(`${dir}${i}_${j}`, [i, j], dir === 'h' ? [i + 1, j] : [i, j + 1], 12, 'exit', '', []);
  // Straßenbahn: Ring samt Donaukai
  for (const s of streets.values()) s.tram = s.kind === 'ring' || (s.kind === 'quay' && s.a[1] === RIVER_ROW && s.a[0] >= plan.ring.i0 && s.a[0] < plan.ring.i1);

  /** Straßen an einem Knoten: [Nord, Ost, Süd, West] */
  const at = (i, j) => [streets.get(`v${i}_${j - 1}`), streets.get(`h${i}_${j}`), streets.get(`v${i}_${j}`), streets.get(`h${i - 1}_${j}`)];
  /** Abstand vom Knoten, ab dem die Straße gerade läuft (für beide Straßenhälften gleich). */
  const setback = (s, end) => {
    const [i, j] = end ? s.b : s.a, around = at(i, j), cross = s.id[0] === 'h' ? [around[0], around[2]] : [around[1], around[3]];
    const r = Math.max(0, ...cross.filter(Boolean).map((x) => x.road));
    return r ? r + radius(s, r) : 0;
  };
  const radius = (s) => (s.type === 'alt' ? 2.6 : s.kind === 'ring' || s.kind === 'quay' || s.kind === 'bridge' ? 5.5 : 4);

  // ── Zellen ──
  const cells = [];
  for (let j = -1; j <= rows; j++) for (let i = -1; i <= cols; i++) {
    const block = districtOf(i, j), corners = [node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)];
    const sides = [streets.get(`h${i}_${j}`), streets.get(`v${i + 1}_${j}`), streets.get(`h${i}_${j + 1}`), streets.get(`v${i}_${j}`)].map((s) => s ?? null);
    const isRiver = j === RIVER_ROW, solid = block && !isRiver;
    const edge = corners.map((c, k) => dist(c, corners[(k + 1) % 4]));
    const W = solid ? (edge[0] + edge[2]) / 2 : 0, H = solid ? (edge[1] + edge[3]) / 2 : 0;
    // Ecke k liegt zwischen Seite k−1 und Seite k
    const inset = (get) => [0, 1, 2, 3].map((k) => {
      const north = k < 2, west = k === 0 || k === 3, hs = sides[north ? 0 : 2], vs = sides[west ? 3 : 1];
      const u = (vs ? get(vs) : 0) / (W || edge[north ? 0 : 2]), v = (hs ? get(hs) : 0) / (H || edge[west ? 3 : 1]);
      return quadPoint(corners, west ? u : 1 - u, north ? v : 1 - v);
    });
    cells.push({ i, j, block, river: isRiver, inside: !!block, corners, sides, kerb: inset((s) => s.road), inner: solid ? block.corners : inset((s) => s.half) });
  }
  const cellAt = (i, j) => cells[(j + 1) * (cols + 2) + (i + 1)];

  // ── Fluss über die Stadt hinaus ──
  const bend = (d) => 70 * Math.sin(d * 0.0031) * smoothstep(0, 500, d) + d * 0.05;
  const westN = nodes[0][RIVER_ROW], westS = nodes[0][RIVER_ROW + 1], eastN = nodes[cols][RIVER_ROW], eastS = nodes[cols][RIVER_ROW + 1];
  /** Nord- und Südufer (Böschungsoberkante) an der Stelle x. */
  function banks(x) {
    const line = (list) => { for (let k = 0; k < list.length - 1; k++) if (x <= list[k + 1].x) { const t = (x - list[k].x) / (list[k + 1].x - list[k].x); return list[k].z + (list[k + 1].z - list[k].z) * t; } return list.at(-1).z; };
    const w = westN.x - x, e = x - eastN.x;
    if (w > 0) { const b = bend(w), g = Math.min(26, w * 0.05); return { n: westN.z + b - g, s: westS.z + b + g }; }
    if (e > 0) { const b = bend(e * 0.9); return { n: eastN.z + b - Math.min(26, e * 0.05), s: eastS.z + b + Math.min(26, e * 0.05) }; }
    return { n: line(plan.river.north), s: line(plan.river.south) };
  }

  // ── Gelände außerhalb ──
  /** Baugründe der Stadtprojekte vor der Stadt: dort bleibt es eben und unbewaldet. */
  const middle = (u) => { const a = node(Math.floor(u), rows), b = node(Math.floor(u) + 1, rows); return mix(a, b, u - Math.floor(u)); };
  const keep = [{ id: 'campus', ...along(middle(6.75), { x: 0, z: 1 }, 50), r: 92 }, { id: 'incinerator', ...along(middle(8.86), { x: 0, z: 1 }, 48), r: 62 }];
  const kept = (x, z, extra = 0) => keep.some((k) => Math.hypot(k.x - x, k.z - z) < k.r + extra);
  const { minX, maxX, minZ, maxZ } = plan.bounds;
  /** Abstand zum Stadtrand (0 innerhalb). */
  const outside = (x, z) => Math.hypot(Math.max(minX - MARGIN - x, 0, x - maxX - MARGIN), Math.max(minZ - MARGIN - z, 0, z - maxZ - MARGIN));
  function land(x, z) {
    const d = outside(x, z); if (d <= 0) return top(x, z);
    const b = banks(x), shore = Math.max(b.n - z, z - b.s, 0); let calm = smoothstep(10, 260, d) * smoothstep(20, 420, shore); for (const k of keep) calm *= smoothstep(k.r, k.r + 70, Math.hypot(k.x - x, k.z - z));
    const r = Math.hypot(x, z), hills = fbm(x * 0.0021 + 5, z * 0.0021 + 9, 3) * 78 - 18;
    return top(x, z) + calm * (Math.max(0, hills) + noise2(x * 0.007, z * 0.007) * 9 + smoothstep(900, 2900, r) * (z < 0 ? 150 : 90) * fbm(x * 0.0013 + 31, z * 0.0013 + 3, 3));
  }

  // ── Belegung: Häuser und vergebene Plätze in einem groben Raster ──
  const CELL = 24, buckets = new Map(), bk = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
  for (const h of houses) {
    const xs = h.corners.map((p) => p.x), zs = h.corners.map((p) => p.z);
    for (let a = Math.floor((Math.min(...xs) - 6) / CELL); a <= Math.floor((Math.max(...xs) + 6) / CELL); a++) for (let b = Math.floor((Math.min(...zs) - 6) / CELL); b <= Math.floor((Math.max(...zs) + 6) / CELL); b++) { const k = `${a},${b}`; buckets.has(k) ? buckets.get(k).push(h) : buckets.set(k, [h]); }
  }
  /** Abstand zur nächsten Hauswand, negativ im Haus. */
  function clearance(x, z) {
    let best = 99;
    for (const h of buckets.get(bk(x, z)) ?? []) {
      const q = h.corners; let inside = true, d = 1e9;
      for (let i = 0; i < 4; i++) {
        const a = q[i], b = q[(i + 1) % 4], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez, t = Math.min(1, Math.max(0, ((x - a.x) * ex + (z - a.z) * ez) / l2));
        d = Math.min(d, Math.hypot(x - a.x - ex * t, z - a.z - ez * t)); if (ex * (z - a.z) - ez * (x - a.x) < 0) inside = false;
      }
      best = Math.min(best, inside ? -d : d);
    }
    return best;
  }
  const taken = new Map(), TC = 8;
  const claim = (x, z, r) => { const k = `${Math.floor(x / TC)},${Math.floor(z / TC)}`; taken.has(k) ? taken.get(k).push([x, z, r]) : taken.set(k, [[x, z, r]]); };
  function free(x, z, r) {
    if (clearance(x, z) < r) return false;
    const a = Math.floor(x / TC), b = Math.floor(z / TC);
    for (let i = a - 2; i <= a + 2; i++) for (let k = b - 2; k <= b + 2; k++) for (const t of taken.get(`${i},${k}`) ?? []) if (Math.hypot(t[0] - x, t[1] - z) < r + t[2]) return false;
    return true;
  }

  return { plan, node, streets, at, setback, radius, cells, cellAt, banks, outside, keep, kept, land, clearance, claim, free, river, bridges: BRIDGE_COLS.map((i) => streets.get(`v${i}_${RIVER_ROW}`)), quayLine: RIVER_ROW };
}

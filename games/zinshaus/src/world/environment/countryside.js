/**
 * Alles, was draußen steht: Weingärten und Burg am Hügel, Wälder, Alleen, Dörfer mit Zwiebelturm, Vierkanthöfe, Auwald an den Ufern.
 */
import { FX } from './kit.js';
import { along, sub, unit, dist } from './layout.js';

const PLASTER = ['#f2e8d2', '#eadcb8', '#e6cfa4', '#f4f0e6', '#dfc3a4', '#d9d6c4'], TILE = ['#a5503a', '#964735', '#b5614a', '#7d4436'];

function cottage(k, w, d, h, wall, roof, barn = false) { k.use(wall, barn ? FX.wood : 0).box(0, -1.5, 0, w, h + 1.5, d, { top: false }); k.use(wall).face([[w / 2, h, d / 2], [w / 2, h, -d / 2], [w / 2, h + d * 0.42, 0]]).face([[-w / 2, h, -d / 2], [-w / 2, h, d / 2], [-w / 2, h + d * 0.42, 0]]); k.use(roof, FX.tiles).gable(0, h, 0, w, d * 0.42, d, { over: 0.5, ends: false }); if (!barn) { for (const s of [0, Math.PI]) { k.push(0, 0, 0, s); for (let i = 0; i < Math.floor(w / 3); i++) k.use('#33434f', FX.window, 1, (i * 0.31 + w * 0.17) % 1).box(-w / 2 + 1.6 + i * 2.9, 1.1, d / 2, 1, 1.3, 0.08); k.pop(); } k.use('#b5735a').box(w * 0.2, h + d * 0.18, d * 0.12, 0.7, d * 0.34, 0.7); } }
function church(k) { k.use('#f1e8d4').box(0, -1.5, 0, 16, 9.5, 8.4, { top: false }).use('#a5503a', FX.tiles).gable(0, 8, 0, 16, 5.4, 8.4, { over: 0.4 }); for (const s of [0, Math.PI]) { k.push(0, 0, 0, s); k.windows(-6.5, 6.5, 3, 4.2, 4, 1, 2.8, { arched: true, sill: false }); k.pop(); } k.use('#f1e8d4').box(-9.6, -1.5, 0, 5, 19.5, 5); k.use('#fff3d8', FX.lamp, 0.8).box(-9.6, 13, 0, 1.8, 1.8, 5.1); k.use('#6fae9a', FX.slate).lathe(-9.6, 0, [[3.7, 18], [3, 19.2], [3.3, 20.6], [2.3, 22.4], [0.9, 23.4], [1.1, 24.4], [0.06, 28]], 8).use('#e8b83a', FX.metal).beam([-9.6, 27.8, 0], [-9.6, 29.6, 0], 0.12); }

/** Kleine Burg mit Bergfried, Palas, Ringmauer und Kapelle. */
function fortress(k) {
  const pts = [[-22, -12], [-10, -20], [10, -19], [23, -8], [22, 10], [6, 19], [-14, 16], [-24, 4]], S = '#c0b49b';
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); k.push((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, ry); k.use(S, FX.stone).box(0, -9, 0, L, 14, 1.8); for (let m = 0; m < Math.floor(L / 2.2); m++) k.box(-L / 2 + 1.1 + m * 2.2, 5, -0.5, 1.2, 1, 0.7); k.pop(); if (i % 2 === 0) { k.use('#b5a88e', FX.stone).cyl(a[0], -9, a[1], 3.4, 3.1, 17.5, 10).use('#a5503a', FX.tiles).cyl(a[0], 8.5, a[1], 3.9, 0, 5, 10); } }
  k.use('#cfc3a9', FX.stone).box(-6, -2, -6, 9, 27, 9); k.box(-6, 25, -6, 10, 1.6, 10); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) k.box(-6 + (i % 2 ? s * 4.6 : -3 + i * 3), 26.6, -6 + (i % 2 ? -3 + i * 2 : s * 4.6), 1.4, 1.2, 1.4); k.use('#a5503a', FX.tiles).hip(-6, 26.6, -6, 7.4, 6.5, 7.4); k.use('#c8402f').beam([-6, 33, -6], [-6, 38.5, -6], 0.16).face([[-6, 36.4, -6], [-2.6, 36.8, -6], [-2.6, 38.2, -6], [-6, 38.4, -6]]).face([[-6, 38.4, -6], [-2.6, 38.2, -6], [-2.6, 36.8, -6], [-6, 36.4, -6]]);
  k.push(8, 0, -8, -0.25); k.use('#e6d5b2').box(0, -3, 0, 22, 14.5, 9.5).use('#964735', FX.tiles).hip(0, 11.5, 0, 22, 6.4, 9.5, 14, 0.5); for (const s of [0, Math.PI]) { k.push(0, 0, 0, s); k.windows(-10, 10, 6.8, 4.75, 7, 1.1, 1.9); k.windows(-10, 10, 2.2, 4.75, 7, 1, 1.5); k.pop(); } k.pop(); k.push(6, 0, 9, 0.5, 0.62); church(k); k.pop();
}

/** Zeilen eines Weingartens: a→b Reihenrichtung, folgt dem Hang. */
function vineyard(x, c, dir, rows, length) {
  const { k, layout, rng } = x, n = { x: -dir.z, z: dir.x }, H = layout.land; let count = 0;
  for (let r = 0; r < rows; r++) {
    const o = along(c, n, (r - rows / 2) * 2.9), seg = Math.ceil(length / 9); let prev = null;
    for (let i = 0; i <= seg; i++) {
      const p = along(o, dir, (i / seg - 0.5) * length), y = H(p.x, p.z), ok = layout.clearance(p.x, p.z) > 4 && !insideCity(layout, p); if (!ok) { prev = null; continue; }
      if (prev) { const a = prev, w = 0.42, h = 1.55; k.use(['#5f7f36', '#6a8a3c', '#587634'][r % 3], FX.leaf, 1, (r * 0.13 + rng() * 0.2) % 1); const v = (q, s, t) => [q.x + n.x * s * w, q.y + t, q.z + n.z * s * w], f = [0.55, 0.55, 1.05, 1.05]; k.face([v(a, 1, -0.2), v({ ...p, y }, 1, -0.2), v({ ...p, y }, 0.5, h), v(a, 0.5, h)], f); k.face([v({ ...p, y }, -1, -0.2), v(a, -1, -0.2), v(a, -0.5, h), v({ ...p, y }, -0.5, h)], f); k.face([v(a, 0.5, h), v({ ...p, y }, 0.5, h), v({ ...p, y }, -0.5, h), v(a, -0.5, h)]); count++; }
      prev = { ...p, y };
    }
  }
  return count;
}
const insideCity = (layout, p) => p.x > layout.node(0, 0).x - 9 && p.z > layout.node(0, 0).z - 9;

export const HILL = { x: -462, z: -352 };

export function buildCountryside(x, land) {
  const { k, trees, layout, rng } = x, H = layout.land, plant = (kind, px, pz, s, sink = 0.2) => trees.add(kind, px, H(px, pz) - sink * s, pz, s, rng.range(0.9, 1.15));
  // Burg auf der Kuppe
  k.at(HILL.x, H(HILL.x, HILL.z) - 0.5, HILL.z, 0.4, () => fortress(k)); layout.claim(HILL.x, HILL.z, 28);
  // Weingärten rund um den Hügel, Reihen in Falllinie
  const plots = [];
  for (let a = 0; a < 12; a++) for (let r = 0; r < 3; r++) { const t = -Math.PI * 1.46 + (a / 11) * Math.PI * 1.6 + r * 0.13, d = 82 + r * 66, c = { x: -440 + Math.cos(t) * d * 1.1, z: -330 + Math.sin(t) * d }; if (c.x > -330 && c.z > -330) continue; if (H(c.x, c.z) < 1.5 || insideCity(layout, c)) continue; const down = unit({ x: c.x + 440, z: c.z + 330 }); plots.push(c); vineyard(x, c, r === 1 ? { x: -down.z, z: down.x } : down, 15 + (a % 3), 46 + (a % 2) * 8); }
  // Wald: enge Bäume am Stadtrand, nach außen größere Kronen in weiterem Abstand
  const pace = (r) => 9.5 + Math.max(0, r - 470) * 0.021;
  for (let z = -1800; z < 1800; ) {
    const row = pace(Math.abs(z)); z += row;
    for (let px = -1900; px < 1900; ) {
      const far = Math.hypot(px, z), step = pace(far), qx = px + rng.range(-0.4, 0.4) * step, qz = z + rng.range(-0.4, 0.4) * row, s = (step / 9.5) ** 0.92 * rng.range(0.95, 1.4); px += step;
      if (far > 1850 || layout.outside(qx, qz) < 16 || land.forest(qx, qz) < 0.3 + rng() * 0.4 || nearTrack(land, qx, qz) || layout.kept(qx, qz, 6)) continue;
      const y = H(qx, qz); trees.add(rng.chance(y > 45 ? 0.6 : 0.3) ? 'nadelwald' : 'laubwald', qx, y - 1.2 * s, qz, s, rng.range(1.0, 1.25) / Math.sqrt(s), rng.range(0.88, 1.1));
    }
  }
  // Alleen und Baumgruppen an den Feldern
  for (const r of land.roads) for (let i = 3; i < Math.min(62, r.points.length - 1); i++) { const p = r.points[i], d = unit(sub(r.points[i + 1], p)); for (const s of [-1, 1]) if (rng.chance(0.62)) { const t = along(p, { x: -d.z, z: d.x }, s * 7.5); plant(i < 16 ? 'linde' : 'laubwald', t.x, t.z, i < 16 ? 0.95 : 0.8); } }
  for (let i = 0; i < 330; i++) { const a = rng() * Math.PI * 2, d = rng.range(470, 1250), px = Math.cos(a) * d, pz = Math.sin(a) * d, b = layout.banks(px); if (layout.outside(px, pz) < 24 || (pz > b.n - 20 && pz < b.s + 20) || land.roadGap(px, pz) < 14 || nearTrack(land, px, pz) || layout.kept(px, pz, 14)) continue; const n = rng.int(1, 4); for (let t = 0; t < n; t++) plant('laubwald', px + rng.range(-9, 9), pz + rng.range(-9, 9), rng.range(0.5, 0.95)); }
  // Auwald an den Ufern
  for (let px = -1500; px < 1500; px += 13) { const cx = px + rng.range(-5, 5); if (cx > layout.node(0, 5).x - 26 && cx < layout.node(10, 5).x + 26) continue; const b = layout.banks(cx); for (const z of [b.n - rng.range(2, 30), b.s + rng.range(2, 30)]) if (rng.chance(0.8)) Math.abs(cx) < 640 ? plant(rng.pick(['pappel', 'birke', 'linde']), cx, z, rng.range(0.85, 1.25)) : plant('laubwald', cx, z, rng.range(0.8, 1.2)); }
  // Dörfer und Höfe
  for (const s of land.spots) {
    if (s.farm) { k.push(s.x, H(s.x, s.z), s.z, s.turn); const wall = rng.pick(PLASTER), roof = rng.pick(TILE); for (let i = 0; i < 4; i++) { k.push(Math.sin((i * Math.PI) / 2) * 12, 0, Math.cos((i * Math.PI) / 2) * 12, (i * Math.PI) / 2); cottage(k, 31, 7.5, 5, i % 2 ? '#8a6a48' : wall, roof, i % 2 === 1); k.pop(); } k.use('#c9ccc4', FX.metal).cyl(24, 0, 6, 2.6, 2.6, 11, 10).cyl(24, 11, 6, 2.6, 0.2, 1.4, 10); k.pop(); for (let i = 0; i < 5; i++) plant('laubwald', s.x + rng.range(-34, 34), s.z + (rng.chance(0.5) ? 27 : -27), 0.7); continue; }
    const pts = s.road.points, c = pts[s.at], d = unit(sub(pts[s.at + 1], pts[s.at - 1])), n = { x: -d.z, z: d.x }, m = along(c, n, 27); k.at(m.x, H(m.x, m.z), m.z, Math.atan2(-d.z, d.x), () => church(k));
    for (let i = Math.max(2, s.at - 5); i <= s.at + 5; i++) for (const side of [-1, 1]) for (let row = 0; row < (Math.abs(i - s.at) < 3 ? 2 : 1); row++) { const p = pts[i], q = unit(sub(pts[i + 1], p)), o = along(along(p, { x: -q.z, z: q.x }, side * (13 + row * 21)), q, rng.range(-3, 3)); if (dist(o, m) < 15 || layout.outside(o.x, o.z) < 12) continue; k.at(o.x, H(o.x, o.z), o.z, Math.atan2(-q.z, q.x) + (rng.chance(0.25) ? Math.PI / 2 : 0) + rng.range(-0.08, 0.08), () => cottage(k, rng.range(9, 14), rng.range(7, 8.5), rng.range(3.2, 5.6), rng.pick(PLASTER), rng.pick(TILE))); if (rng.chance(0.6)) plant('linde', o.x + rng.range(-9, 9), o.z + side * 9, 0.8); }
  }
}
const nearTrack = (land, x, z) => land.track.some((p) => Math.abs(p.x - x) < 24 && Math.hypot(p.x - x, p.z - z) < 13);

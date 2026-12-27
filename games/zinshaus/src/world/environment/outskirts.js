/**
 * Südlicher Stadtrand: Kleingärten an der letzten Gasse, dahinter Feldweg, Riemenparzellen, Hecken, Strohballen und ein Marterl.
 * Äcker und Wege sind nur gemalt (terrain.js), gebaut wird wenig und aus vorhandenen Bausteinen. Eigene Zufallsfolge,
 * damit im übrigen Umland alles an seinem Platz bleibt.
 */
import { quadPoint } from '../../sim/cityplan.js';
import { makeRng } from '../../sim/rng.js';
import { FX } from './kit.js';
import { along, sub, unit, mix, dist, MARGIN } from './layout.js';

const CROPS = ['#d3b765', '#a9b85a', '#7f9f49', '#8fb158', '#6f9446', '#9c8260', '#d2c65e', '#b7c274', '#c3ac58'], EARTH = '#8d7152';

/** Fluren am Stadtrand: { fields: [{ pts, tone, rows }], paths: [[Punkte]], balks: [[a, b]] }. pts = [Stadtseite links, rechts, außen rechts, links] */
export function edgeFields(layout, land) {
  const rng = makeRng(2027), { minX, maxX } = layout.plan.bounds, fields = [], balks = [], lane = [], { cols, rows } = layout.plan;
  const edge = (x) => { let i = -1; while (i < cols && layout.node(i + 1, rows + 1).x < x) i++; const a = layout.node(i, rows + 1), b = layout.node(Math.min(cols + 1, i + 1), rows + 1); return a.z + (b.z - a.z) * Math.min(1, Math.max(0, (x - a.x) / (b.x - a.x || 1))); };
  const open = (x, z) => land.forest(x, z) < 0.02 && !land.spots.some((s) => Math.hypot(s.x - x, s.z - z) < s.r + 10);
  let last = '';
  const flur = (x0, x1, place) => { // Gruppen gleich tiefer Parzellen, dazwischen ein Rain
    for (let u = x0; u < x1; ) {
      const n = rng.int(3, 6), depth = rng.range(78, 132);
      for (let s = 0; s < n && u < x1; s++) {
        const w = rng.range(9, 23), pts = [[u, 0], [u + w, 0], [u + w, depth], [u, depth]].map(([a, b]) => place(a, b)), tone = rng.pick(CROPS.filter((c) => c !== last)); u += w;
        if (pts.every((p) => open(p.x, p.z)) && open((pts[0].x + pts[2].x) / 2, (pts[0].z + pts[2].z) / 2)) { fields.push({ pts, tone: rng.chance(0.14) ? EARTH : tone, rows: Math.max(3, Math.round(w / 2.6)) }); last = tone; }
      }
      balks.push([place(u + 2, 0), place(u + 2, depth)]); u += 4;
    }
  };
  flur(minX - 70, maxX + 30, (u, d) => ({ x: u + Math.sin(d * 0.012) * 9, z: edge(u) + 8 + d }));
  flur(Math.max(layout.banks(maxX + 90).s + 46, 176), layout.plan.bounds.maxZ + 34, (v, d) => ({ x: layout.node(cols + 1, rows).x + 8 + d, z: v + Math.sin(d * 0.014) * 8 }));
  for (let x = minX - 70; x <= maxX + MARGIN; x += 14) lane.push({ x, z: edge(x) + 4 + Math.sin(x * 0.05) * 0.8 });
  return { fields, balks, paths: [lane] };
}

/** Streuobstwiese auf dem Baugrund eines Stadtprojekts; verschwindet, sobald gebaut wird. */
export function orchard(x, spot, land = x.layout.land) {
  const rng = makeRng(Math.round(spot.r * 31)), { trees, props } = x, r = spot.r - 12;
  for (let a = -r; a <= r; a += 13) for (let b = -r; b <= r; b += 13) { const p = { x: spot.x + a + rng.range(-1.6, 1.6), z: spot.z + b * 0.86 + rng.range(-1.6, 1.6) }; if (Math.hypot(a, b) > r || rng.chance(0.2) || blocked(x, p, 3)) continue; trees.add(rng.chance(0.86) ? 'obst' : 'busch', p.x, land(p.x, p.z) - 0.1, p.z, rng.range(0.95, 1.45), rng.range(0.9, 1.1)); }
  for (const s of [-1, 1]) { const p = { x: spot.x + s * r * 0.45, z: spot.z - 6 }; if (!blocked(x, p, 2)) props.add('bank', p.x, land(p.x, p.z), p.z, s); }
}
/** Straße, Gehsteig oder Haus im Weg? */
const blocked = (x, p, r) => { const { layout } = x; if (!layout.free(p.x, p.z, r)) return true; for (const s of layout.streets.values()) { const a = layout.node(...s.a), b = layout.node(...s.b), d = sub(b, a), t = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (d.x * d.x + d.z * d.z))); if (Math.hypot(a.x + d.x * t - p.x, a.z + d.z * t - p.z) < s.half + r) return true; } return false; };

/** Hecke von a nach b, folgt dem Gelände. */
function hedge(k, H, a, b, h, w, tone, lift = 0) {
  const n = Math.max(1, Math.ceil(dist(a, b) / 6)), d = unit(sub(b, a)), side = (p, s, y) => [p.x - d.z * s, H(p.x, p.z) + lift + y, p.z + d.x * s];
  for (let i = 0; i < n; i++) { const p = mix(a, b, i / n), q = mix(a, b, (i + 1) / n), v = w / 2, top = h * (0.9 + 0.2 * ((i * 0.618) % 1)); k.use(tone, FX.leaf, 1, (i * 0.37) % 1); k.face([side(p, v, -0.3), side(p, v * 0.75, top), side(q, v * 0.75, top), side(q, v, -0.3)]).face([side(q, -v, -0.3), side(q, -v * 0.75, top), side(p, -v * 0.75, top), side(p, -v, -0.3)]).face([side(p, v * 0.75, top), side(p, -v * 0.75, top), side(q, -v * 0.75, top), side(q, v * 0.75, top)]); }
  for (const [p, s] of [[a, 1], [b, -1]]) k.face([side(p, s * w / 2, -0.3), side(p, -s * w / 2, -0.3), side(p, -s * w * 0.38, h * 0.95), side(p, s * w * 0.38, h * 0.95)]);
}

/** Kleingartenanlage in der Randzelle: Mittelweg, Hecken, Hütten, Beete, Obstbäume. */
function allotments(x, rural, cell, rng) {
  const { k, trees, layout } = x, H = layout.plan.heightAt, q = cell.inner, P = (u, v) => quadPoint(q, u, v), W = dist(q[0], q[1]), a = unit(sub(q[1], q[0])), ry = Math.atan2(-a.z, a.x), n = Math.max(3, Math.round(W / 11.5)), green = ['#57803c', '#648a42', '#4f7440'];
  const row = (v0, v1) => {
    for (let i = 0; i < n; i++) {
      const u0 = (i + 0.06) / n, u1 = (i + 0.94) / n, U = (t) => u0 + (u1 - u0) * t, V = (t) => v0 + (v1 - v0) * t, flip = rng.chance(0.5), hut = P(U(flip ? 0.7 : 0.3), V(0.78));
      hedge(k, H, P((i + 1) / n, v0), P((i + 1) / n, v1), 1.15, 0.6, green[i % 3], 0.05);
      if (layout.free(hut.x, hut.z, 2.4)) { layout.claim(hut.x, hut.z, 2.6); const w = rng.range(3.2, 4.8), h = rng.range(2, 2.5), roof = rng.pick(['#7d4436', '#4d565f', '#a5503a']); k.at(hut.x, H(hut.x, hut.z), hut.z, ry + (v1 < v0 ? 0 : Math.PI), () => { k.use(rng.pick(['#8a6a48', '#6f7f6a', '#a34a3a', '#c9a24a', '#5f7f8f', '#e4dcc6']), FX.wood).box(0, -0.3, 0, w, h + 0.3, 3, { top: false }); k.use(roof, FX.tiles).gable(0, h, 0, w, 1, 3, { over: 0.3 }); k.use('#4a3a2c').box(0, 0, 1.52, 0.8, 1.8, 0.05).use('#dfe8ea').box(w * 0.3, 1, 1.52, 0.6, 0.6, 0.05); }); }
      const t = P(U(flip ? 0.24 : 0.76), V(0.7)); if (layout.free(t.x, t.z, 1.4)) { layout.claim(t.x, t.z, 1.6); trees.add('obst', t.x, H(t.x, t.z), t.z, rng.range(0.7, 1), 1); }
      for (let b = 0; b < 4; b++) { const p = P(U(0.5), V(0.1 + b * 0.115)); if (layout.free(p.x, p.z, 1.2)) rural.use(rng.pick(['#5f8a42', '#6f9a45', '#7a5a3a', '#8a6b45', '#8f9c4a']), FX.leaf, 1, rng()).at(p.x, 0, p.z, ry, () => rural.box(0, H(p.x, p.z), 0, (W / n) * 0.62, rng.range(0.2, 0.5), 1.3)); }
      if (rng.chance(0.3)) { const p = P(U(0.5), V(0.52)); k.at(p.x, H(p.x, p.z), p.z, 0, () => k.use('#c9cdd0', FX.metal).cyl(0, 0, 0, 0.09, 0.07, 5.2, 5).use(rng.pick(['#c23a2f', '#1f4fa3']), 0).box(0.75, 4.2, 0, 1.4, 0.8, 0.04)); } // ohne Fahnenmast kein Kleingartenverein
    }
  };
  row(0.47, 0.08); row(0.55, 0.94); for (const v of [0.05, 0.965]) hedge(k, H, P(0.01, v), P(0.99, v), 1.25, 0.7, green[0], 0.05);
  const way = [P(0, 0.485), P(1, 0.485), P(1, 0.535), P(0, 0.535)]; rural.use('#b9a883', FX.stone).face(way.map((p) => [p.x, H(p.x, p.z) + 0.1, p.z]).reverse());
}

/** x.k = Netz mit Schatten (Hütten, Hecken), rural = Netz ohne Schatten für das Umland. */
export function buildOutskirts(x, rural, land) {
  const { layout, trees } = x, rng = makeRng(815), H = layout.land, { fields, balks, paths: [lane] } = edgeFields(layout, land), ok = (p, r) => land.roadGap(p.x, p.z) > r && !layout.kept(p.x, p.z, 2) && layout.clearance(p.x, p.z) > 4;
  for (const i of [0, 1, 3]) allotments(x, rural, layout.cellAt(i, layout.plan.rows), rng);
  // Raine: abwechselnd Hecke, Hecke mit Bäumen oder nur Gebüsch
  balks.forEach(([a, b], n) => {
    const L = dist(a, b), d = unit(sub(b, a)); for (let t = 4; t < L - 8; t += 15) { const p = along(a, d, t), q = along(a, d, Math.min(L, t + 13)); if (!ok(p, 9) || !ok(q, 9)) continue; if (n % 3 !== 2) hedge(rural, H, p, q, rng.range(1.4, 2.2), 1.7, rng.pick(['#5b8240', '#54783a', '#668a45'])); if (rng.chance(n % 3 === 2 ? 0.95 : 0.4)) trees.add(rng.pick(['busch', 'obst', 'birke', 'linde']), p.x, H(p.x, p.z) - 0.2, p.z, rng.range(0.8, 1.15), 1); }
  });
  // Pappeln am Feldweg, Ballen auf den Stoppelfeldern
  for (let i = 2; i < lane.length - 2; i++) { const p = { x: lane[i].x, z: lane[i].z + 3.4 }; if (ok(p, 10) && Math.sin(i * 0.42) > -0.35) trees.add(i % 9 < 6 ? 'pappel' : 'linde', p.x, H(p.x, p.z) - 0.2, p.z, rng.range(0.7, 0.95), rng.range(0.9, 1.15)); }
  for (const f of fields) if (f.tone === CROPS[0] || f.tone === CROPS[8]) for (let i = 0; i < 4; i++) { const p = mix(mix(f.pts[0], f.pts[1], rng.range(0.25, 0.75)), mix(f.pts[3], f.pts[2], 0.5), 0.12 + i * 0.22); if (ok(p, 9)) rural.at(p.x, H(p.x, p.z) - 0.05, p.z, rng() * 3, () => rural.push(0, 0.75, -0.6, 0, 1, Math.PI / 2).use('#d9bf74', FX.wood).cyl(0, 0, 0, 0.75, 0.75, 1.25, 9).pop()); }
  // Marterl an der Wegkreuzung
  const c = lane.find((p) => p.x > layout.node(3, 0).x && ok(p, 12)); if (c) rural.at(c.x + 4, H(c.x, c.z), c.z - 2.6, Math.PI, () => { rural.use('#f1ead8').box(0, -0.4, 0, 0.8, 2.4, 0.8).box(0, 1.9, 0, 1.15, 1.1, 1.05).use('#4a6a9a').box(0, 2.1, 0.54, 0.65, 0.7, 0.04).use('#a5503a', FX.tiles).hip(0, 3, 0, 1.4, 0.8, 1.3).use('#2b2b2b').box(0, 3.7, 0, 0.06, 0.7, 0.06).box(0, 4.1, 0, 0.34, 0.06, 0.06); });
}

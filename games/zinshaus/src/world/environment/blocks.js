/**
 * Innenflächen der Blöcke: Höfe der Blockrandbebauung, Villengärten, Wohnzeilen-Wiesen, Gewerbehöfe, Stadtgarten
 * und der grüne Randstreifen rund um die Stadt. `x` bündelt die Werkzeuge: { g Boden, k großer, d kleiner Baukasten, trees, props, layout, rng }.
 */
import { quadPoint } from '../../sim/cityplan.js';
import { SURF } from './materials.js';
import { FX, TAU } from './kit.js';
import { LIFT, dist, mix, unit, sub, along } from './layout.js';
import { CAR_COLORS } from './props.js';

const GRASS = '#6d8a49', LAWN = '#74924c', YARD = '#a59c8d', GRAVEL = '#c9b793', ASPHALT = '#6a6d71', CONCRETE = '#a7a59e';
const uv = (q, list) => list.map(([u, v]) => quadPoint(q, u, v));
/** Rechteck mit runden Ecken in Blockkoordinaten; r in Metern. */
function rounded(q, u0, v0, u1, v1, r = 1.5) {
  const W = dist(quadPoint(q, 0, 0.5), quadPoint(q, 1, 0.5)), H = dist(quadPoint(q, 0.5, 0), quadPoint(q, 0.5, 1)), ru = Math.min(r / W, (u1 - u0) / 2.01), rv = Math.min(r / H, (v1 - v0) / 2.01), out = [];
  for (const [cu, cv, a0] of [[u1 - ru, v0 + rv, -90], [u1 - ru, v1 - rv, 0], [u0 + ru, v1 - rv, 90], [u0 + ru, v0 + rv, 180]]) for (let i = 0; i <= 3; i++) { const a = ((a0 + i * 30) * Math.PI) / 180; out.push([cu + Math.cos(a) * ru, cv + Math.sin(a) * rv]); }
  return uv(q, out);
}
const oval = (q, u, v, ru, rv, n = 14, wob = 0) => uv(q, Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, w = 1 + wob * Math.sin(a * 3 + u * 40); return [u + Math.cos(a) * ru * w, v + Math.sin(a) * rv * w]; }));
/** Achse eines Vierecks: Drehung, sodass lokales x nach Osten im Block zeigt. */
export const turnOf = (q) => { const d = sub(quadPoint(q, 1, 0.5), quadPoint(q, 0, 0.5)); return Math.atan2(-d.z, d.x); };

/** Hecke entlang einer Linie, folgt dem Gelände. */
function hedge(x, a, b, h = 1.3, w = 0.8, tone = '#5b8240') {
  const n = Math.max(1, Math.ceil(dist(a, b) / 4)), H = x.layout.plan.heightAt, d = unit(sub(b, a));
  for (let i = 0; i < n; i++) {
    const p = mix(a, b, i / n), q = mix(a, b, (i + 1) / n), y0 = H(p.x, p.z) + LIFT, y1 = H(q.x, q.z) + LIFT, s = (o, t) => ({ x: o.x - d.z * t, z: o.z + d.x * t }), k = x.k; k.use(tone, FX.leaf, 1, (i * 0.37) % 1);
    const [pl, pr, ql, qr] = [s(p, -w / 2), s(p, w / 2), s(q, -w / 2), s(q, w / 2)], v = (o, y, t) => [o.x, y + t, o.z], f = [0.7, 0.7, 1, 1];
    k.face([v(qr, y1, -0.2), v(pr, y0, -0.2), v(pr, y0, h), v(qr, y1, h)].reverse(), [1, 1, 0.7, 0.7]); k.face([v(pl, y0, -0.2), v(ql, y1, -0.2), v(ql, y1, h), v(pl, y0, h)].reverse(), [1, 1, 0.7, 0.7]); k.face([v(pr, y0, h), v(qr, y1, h), v(ql, y1, h), v(pl, y0, h)]);
    if (i === 0) k.face([v(pl, y0, -0.2), v(pr, y0, -0.2), v(pr, y0, h), v(pl, y0, h)], f); if (i === n - 1) k.face([v(qr, y1, -0.2), v(ql, y1, -0.2), v(ql, y1, h), v(qr, y1, h)], f);
  }
}
/** Schuppen mit Pultdach. */
function shed(x, p, ry, w, d, h, wall, roof) { const y = x.layout.plan.heightAt(p.x, p.z) + LIFT; x.k.at(p.x, y, p.z, ry, () => { x.k.use(wall, FX.wood).box(0, -0.3, 0, w, h + 0.3, d, { top: false }); x.k.use(roof, FX.tiles).gable(0, h, 0, w, 0.9, d, { over: 0.25 }); x.k.use('#4a3a2c').box(0, 0, d / 2 + 0.02, 0.8, 1.8, 0.05); }); }
const tree = (x, kind, p, s = 1, r = 1.6) => { if (!x.layout.free(p.x, p.z, r * s)) return false; x.layout.claim(p.x, p.z, r * s); x.trees.add(kind, p.x, x.layout.plan.heightAt(p.x, p.z) + LIFT, p.z, s, 0.9 + x.rng() * 0.25); return true; };
const put = (x, kind, p, ry = 0, color, r = 0.8, scale = 1) => { if (r && !x.layout.free(p.x, p.z, r)) return false; if (r) x.layout.claim(p.x, p.z, r); x.props.add(kind, p.x, x.layout.plan.heightAt(p.x, p.z) + LIFT, p.z, ry, color, scale); return true; };
/** Autoreihe auf einem Parkplatz: q = Stellfläche, Buchten quer zu u. Rückgabe: Vieleck wird selbst belegt. */
export function parkingRow(x, a, b, depth, fill = 0.75, truck = 0) {
  const { rng } = x, d = unit(sub(b, a)), L = dist(a, b), n = Math.floor(L / 2.6), nx = -d.z, nz = d.x, ry = Math.atan2(-nz, nx);
  for (let i = 0; i < n; i++) { const c = along(a, d, (i + 0.5) * 2.6 + (L - n * 2.6) / 2), p = { x: c.x + (nx * depth) / 2, z: c.z + (nz * depth) / 2 }; if (rng() < fill && x.layout.free(p.x, p.z, 1.0)) { x.layout.claim(p.x, p.z, 1.2); x.props.add(rng.chance(0.08 + truck) ? 'bus' : rng.chance(0.3) ? 'kombi' : 'auto', p.x, x.layout.plan.heightAt(p.x, p.z) + LIFT, p.z, ry + (rng.chance(0.4) ? Math.PI : 0), rng.pick(CAR_COLORS)); } }
}
export const frameOf = (a, b) => { const d = unit(sub(b, a)); return { x: a.x, z: a.z, ux: d.x, uz: d.z }; };

// ── Höfe hinter der Blockrandbebauung ──
function courtyard(x, cell) {
  const { g, k, rng, props } = x, q = cell.block.corners, W = dist(q[0], q[1]), H = dist(q[0], q[3]), du = 13.7 / W, dv = 13.7 / H, C = uv(q, [[du, dv], [1 - du, dv], [1 - du, 1 - dv], [du, 1 - dv]]), ry = turnOf(q), w = W * (1 - 2 * du), h = H * (1 - 2 * dv);
  const kind = cell.block.district === 'altstadt' ? rng.pick(['garten', 'garten', 'hof', 'hof']) : cell.block.district === 'bahnhof' ? rng.pick(['park', 'hof', 'garten', 'park']) : rng.pick(['garten', 'garten', 'hof', 'park']);
  g.set('#9b9384', SURF.yard).poly(q, LIFT, { holes: [C], max: 14 });
  const at = (u, v) => quadPoint(C, u, v), yard = (holes) => g.set(kind === 'park' ? ASPHALT : YARD, kind === 'park' ? SURF.junction : SURF.yard).poly(C, LIFT, { holes, max: 14, shade: 0.94 });
  if (kind === 'garten') {
    const beds = w > 40 ? [[0.07, 0.1, 0.45, 0.9], [0.55, 0.1, 0.93, 0.9]] : [[0.1, 0.1, 0.9, 0.42], [0.1, 0.58, 0.9, 0.9]], lawns = beds.map((b) => rounded(C, ...b, 2.2)); yard(lawns); g.set(LAWN, SURF.grass); lawns.forEach((l) => { g.poly(l, LIFT + 0.05, { max: 14 }); x.g.set('#c4bcab', SURF.kerb).curb([...l, l[0]].reverse(), LIFT + 0.05, 0.1); g.set(LAWN, SURF.grass); });
    for (const b of beds) { const n = rng.int(1, 3); for (let i = 0; i < n; i++) tree(x, rng.pick(['linde', 'kastanie', 'birke', 'obst']), at(b[0] + (b[2] - b[0]) * rng.range(0.2, 0.8), b[1] + (b[3] - b[1]) * rng.range(0.2, 0.8)), rng.range(0.62, 0.95), 2.2); for (let i = 0; i < 3; i++) tree(x, 'busch', at(b[0] + (b[2] - b[0]) * rng(), rng.chance(0.5) ? b[1] + 0.03 : b[3] - 0.03), rng.range(0.7, 1.2), 0.9); }
    const m = at(0.5, 0.5); if (rng.chance(0.4) && x.layout.free(m.x, m.z, 1.2)) { x.layout.claim(m.x, m.z, 1.6); k.use('#b9b2a4', FX.stone).lathe(m.x, m.z, [[1.5, LIFT], [1.5, 0.75], [1.25, 0.75], [1.25, 0.45]], 10).use('#5fa0ad', FX.pool).cyl(m.x, 0.5, m.z, 1.26, 1.26, 0.06, 10); k.use('#b9b2a4', FX.stone).lathe(m.x, m.z, [[0.3, 0.4], [0.18, 1.3], [0.6, 1.5], [0.6, 1.6]], 8); }
    put(x, 'bank', at(0.5, 0.2), ry + Math.PI / 2, undefined, 0.9); put(x, 'bank', at(0.5, 0.8), ry + Math.PI / 2, undefined, 0.9);
  } else if (kind === 'hof') {
    const ring = oval(C, 0.5, 0.5, 2.4 / w, 2.4 / h, 12); yard([ring]); g.set('#7a6a52', SURF.gravel).poly(ring, LIFT + 0.02); tree(x, rng.pick(['kastanie', 'linde']), at(0.5, 0.5), rng.range(0.95, 1.2), 2.4);
    for (let i = 0; i < 3; i++) put(x, 'waesche', at(rng.range(0.15, 0.85), rng.pick([0.2, 0.8])), ry + rng.range(-0.2, 0.2), undefined, 1.8);
    if (rng.chance(0.7)) { const p = at(rng.pick([0.14, 0.86]), rng.pick([0.2, 0.8])); if (x.layout.free(p.x, p.z, 2)) { x.layout.claim(p.x, p.z, 2.4); shed(x, p, ry, 4.4, 2.8, 2.2, '#8a6a48', '#8f4a38'); } }
    for (let i = 0; i < 4; i++) tree(x, rng.pick(['obst', 'busch', 'busch']), at(rng.pick([0.08, 0.92, rng()]), rng.pick([0.1, 0.9])), rng.range(0.7, 1), 1.1);
  } else {
    yard([]); parkingRow(x, at(0.06, 0.03), at(0.94, 0.03), 5, 0.62, 0.1); parkingRow(x, at(0.94, 0.97), at(0.06, 0.97), 5, 0.62, 0.1);
    for (const u of [0.18, 0.5, 0.82]) if (h > 24) tree(x, 'linde', at(u, 0.5), rng.range(0.6, 0.85), 1.6);
  }
  for (let i = 0, u = rng.range(0.1, 0.4); i < 4; i++) put(x, 'tonne', at(u + i * (1.4 / w), 0.035), ry, ['#4d5357', '#b23a2c', '#e0b040', '#4f7a4a'][i], 0.5);
  for (let i = 0; i < 5; i++) put(x, 'rad', at(0.97, 0.3 + i * (0.75 / h)), ry + 0.1, rng.pick(CAR_COLORS), 0.3);
  props.add('laterne', ...pt(at(0.5, 0.32), LIFT), ry, undefined, 0.75);
}
const pt = (p, y) => [p.x, y, p.z];

// ── Villengärten ──
function gardens(x, cell) {
  const { g, k, rng, layout } = x, q = cell.block.corners, H = layout.plan.heightAt, houses = layout.plan.houses.filter((h) => h.blockId === cell.block.id), holes = [], extra = [];
  for (const h of houses) {
    // Zufahrt von der Straße zum Haus: gerades Stück in Blockkoordinaten
    const north = h.frontEdges[0] === 0, a = north ? h.corners[0] : h.corners[3], b = north ? h.corners[1] : h.corners[2], side = rng.chance(0.5) ? 0.2 : 0.8, m = mix(a, b, side), n = mix(q[north ? 0 : 3], q[north ? 1 : 2], proj(q[north ? 0 : 3], q[north ? 1 : 2], m)), d = unit(sub(b, a)), wide = 1.6;
    const path = [along(n, d, -wide), along(n, d, wide), along(m, d, wide), along(m, d, -wide)];
    holes.push(inset(path, 0.06)); extra.push([holes.at(-1), rng.chance(0.6) ? GRAVEL : '#b0a898', rng.chance(0.6) ? SURF.gravel : SURF.yard]);
    const car = mix(n, m, 0.52); if (rng.chance(0.75) && dist(n, m) > 5.4) { const dd = unit(sub(m, n)); layout.claim(car.x, car.z, 1.5); x.props.add(rng.pick(['auto', 'kombi']), car.x, H(car.x, car.z) + LIFT, car.z, Math.atan2(-dd.z, dd.x), rng.pick(CAR_COLORS)); }
    layout.claim(m.x, m.z, 1); layout.claim(n.x, n.z, 1.4); layout.claim(car.x, car.z, 1.6);
    // Terrasse oder Schwimmbecken auf der Gartenseite
    const inner = mix(north ? h.corners[3] : h.corners[0], north ? h.corners[2] : h.corners[1], 0.5), c = quadPoint(q, h.center.x < cell.block.center.x ? 0.24 : 0.76, 0.5), to = unit(sub(c, inner)), pc = along(inner, to, 5.2);
    if (rng.chance(0.42) && layout.clearance(pc.x, pc.z) > 2.6 && H(pc.x, pc.z) < 60) {
      // Am Hang als gemauerte Terrasse: Oberkante auf Höhe der Bergseite
      const ry = turnOf(q), c = Math.cos(ry), t = Math.sin(ry), feet = [[-4.2, -2.5], [4.2, -2.5], [4.2, 2.5], [-4.2, 2.5]].map(([a, b]) => H(pc.x + a * c + b * t, pc.z - a * t + b * c)), y = Math.max(...feet) + LIFT, drop = y - Math.min(...feet);
      if (drop < 2.4) { layout.claim(pc.x, pc.z, 3.6); k.at(pc.x, y, pc.z, ry, () => { k.use('#d8d2c4', FX.stone).box(0, -drop - 0.4, 0, 8.4, drop + 0.5, 5); k.use('#4fb3c4', FX.pool).box(-0.8, 0.08, 0, 5.4, 0.05, 3.3); }); x.props.add('cafe', pc.x + 3.1 * c + 1.2 * t, y + 0.1, pc.z - 3.1 * t + 1.2 * c, rng() * 6, rng.pick(['#c94f3d', '#e0b040', '#4f7a9a'])); }
    }
  }
  g.set(GRASS, SURF.grass).poly(q, LIFT, { holes, max: 9 }); for (const [p, tone, s] of extra) g.set(tone, s).poly(p, LIFT, { max: 6 });
  // Hecken an der Straße (mit Lücken bei Zufahrten) und zwischen den Parzellen
  const line = (a, b, h, w) => { const L = dist(a, b), n = Math.ceil(L / 3.2); let from = null; for (let i = 0; i <= n; i++) { const p = mix(a, b, i / n), ok = i < n && holes.every((o) => !near(o, mix(a, b, (i + 0.5) / n), 2.0)); if (ok && from === null) from = p; if (!ok && from !== null) { if (dist(from, p) > 1) hedge(x, from, p, h, w, rng.pick(['#57803c', '#648a42', '#4f7440'])); from = null; } } };
  const e = 0.012; for (const [a, b] of [[[e, e], [1 - e, e]], [[1 - e, e], [1 - e, 1 - e]], [[1 - e, 1 - e], [e, 1 - e]], [[e, 1 - e], [e, e]]]) line(quadPoint(q, ...a), quadPoint(q, ...b), 1.25, 0.8);
  line(quadPoint(q, 0.5, 0.03), quadPoint(q, 0.5, 0.97), 1.5, 0.9); line(quadPoint(q, 0.03, 0.5), quadPoint(q, 0.97, 0.5), 1.4, 0.9);
  for (let i = 0; i < 26; i++) tree(x, rng.pick(['obst', 'obst', 'obst', 'birke', 'linde', 'fichte', 'busch', 'busch', 'kastanie']), quadPoint(q, rng.range(0.05, 0.95), rng.range(0.05, 0.95)), rng.range(0.7, 1.05), 1.7);
  if (rng.chance(0.8)) { const p = quadPoint(q, rng.pick([0.44, 0.56]), rng.pick([0.44, 0.56])); if (layout.free(p.x, p.z, 2)) { layout.claim(p.x, p.z, 2.2); shed(x, p, turnOf(q), 3.4, 2.6, 2.1, rng.pick(['#8a6a48', '#6f7f6a', '#a34a3a']), '#7d4436'); } }
}
const proj = (a, b, p) => { const d = sub(b, a); return Math.min(0.97, Math.max(0.03, ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (d.x * d.x + d.z * d.z))); };
const inset = (q, t) => { const c = { x: q.reduce((s, p) => s + p.x, 0) / q.length, z: q.reduce((s, p) => s + p.z, 0) / q.length }; return q.map((p) => mix(p, c, t / Math.max(1, dist(p, c)))); };
const near = (q, p, r) => { const c = { x: q.reduce((s, v) => s + v.x, 0) / q.length, z: q.reduce((s, v) => s + v.z, 0) / q.length }; return Math.min(dist(c, p), ...q.map((v, i) => { const w = q[(i + 1) % q.length]; return dist(mix(v, w, proj01(v, w, p)), p); })) < r; };
const proj01 = (a, b, p) => { const d = sub(b, a); return Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (d.x * d.x + d.z * d.z || 1))); };

// ── Donaulände: gepflegte Freiflächen zwischen Neubauten ──
function riverside(x, cell) {
  const { g, rng } = x, q = cell.block.corners, W = dist(q[0], q[1]), fr = frameOf(q[0], q[1]), beds = []; for (let i = 0; i < 3; i++) beds.push(rounded(q, 0.03 + i * 0.33, 0.865, 0.29 + i * 0.33, 0.965, 1.2)); beds.push(rounded(q, 0.03, 0.025, 0.46, 0.105, 1), rounded(q, 0.54, 0.025, 0.97, 0.105, 1));
  g.set('#bdb8ad', SURF.square).poly(q, LIFT, { holes: beds, frame: fr }); beds.forEach((b) => { g.set(LAWN, SURF.grass).poly(b, LIFT + 0.18); g.set('#d6d1c4', SURF.kerb).curb([...b, b[0]].reverse(), LIFT + 0.18, 0.2); });
  const ry = turnOf(q); for (const [n, v, kinds] of [[8, 0.915, ['birke', 'birke', 'linde', 'busch']], [7, 0.065, ['birke', 'busch', 'obst']]]) for (let i = 0; i < n; i++) tree(x, rng.pick(kinds), quadPoint(q, (i + 0.5 + rng.range(-0.2, 0.2)) / n, v), rng.range(0.7, 0.95), 1.4);
  for (let i = 0; i < 5; i++) put(x, 'bank', quadPoint(q, 0.1 + i * 0.2, 0.845), ry + Math.PI, undefined, 0.6);
  for (const u of [0.31, 0.65]) { const p = quadPoint(q, u, 0.985); x.props.add('leuchte', p.x, LIFT, p.z, ry + Math.PI, undefined, 0.62); }
  for (let i = 0; i < 6; i++) put(x, 'rad', quadPoint(q, 0.49 + i * (0.8 / W), 0.13), ry + Math.PI / 2, rng.pick(CAR_COLORS), 0.3);
}

// ── Südfeld: Wiesen zwischen den Zeilen, Wege, Spielplatz, Stellplätze ──
function slabs(x, cell) {
  const { g, k, d, rng, layout } = x, q = cell.block.corners, ry = turnOf(q), P = (u, v) => quadPoint(q, u, v), W = dist(q[0], q[1]), H = dist(q[0], q[3]);
  const paths = uv(q, [[0.02, 0.33], [0.66, 0.33], [0.7, 0.02], [0.735, 0.02], [0.735, 0.98], [0.7, 0.98], [0.66, 0.665], [0.02, 0.665], [0.02, 0.63], [0.31, 0.63], [0.31, 0.365], [0.02, 0.365]]), play = rounded(q, 0.4, 0.41, 0.6, 0.58, 2);
  g.set(GRASS, SURF.grass).poly(q, LIFT, { holes: [paths, rounded(q, 0.06, 0.4, 0.27, 0.59, 2)] }); g.set('#a9a69d', SURF.yard).poly(paths, LIFT, { holes: [play] });
  g.set(LAWN, SURF.meadow).poly(rounded(q, 0.06, 0.4, 0.27, 0.59, 2), LIFT); g.set('#dcc48d', SURF.sand).poly(play, LIFT + 0.02); g.set('#c46a4a', SURF.kerb).curb([...play, play[0]].reverse(), LIFT + 0.12, 0.3);
  // Spielplatz: Rutschenturm, Schaukel, Wippe
  const c = P(0.46, 0.5), e = P(0.55, 0.48); for (const p of [c, e]) layout.claim(p.x, p.z, 3);
  k.at(c.x, LIFT, c.z, ry + 0.3, () => { k.use('#c9803a', FX.wood); for (const [a, b] of [[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]) k.box(a, 0, b, 0.14, 2.9, 0.14); k.box(0, 1.5, 0, 1.8, 0.12, 1.8, { bottom: true }); k.use('#b8322a').hip(0, 2.9, 0, 2.2, 1, 2.2); k.use('#e0b040').face([[0.8, 1.55, 0.35], [0.8, 1.55, -0.35], [3.6, 0.25, -0.35], [3.6, 0.25, 0.35]].reverse()).face([[0.8, 1.5, 0.35], [0.8, 1.5, -0.35], [3.6, 0.2, -0.35], [3.6, 0.2, 0.35]]); });
  d.at(e.x, LIFT, e.z, ry + 1.4, () => { d.use('#2f5f8f', FX.metal).beam([-1.8, 0, -0.8], [-1.5, 2.3, 0], 0.09).beam([-1.8, 0, 0.8], [-1.5, 2.3, 0], 0.09).beam([1.8, 0, -0.8], [1.5, 2.3, 0], 0.09).beam([1.8, 0, 0.8], [1.5, 2.3, 0], 0.09).beam([-1.5, 2.3, 0], [1.5, 2.3, 0], 0.09); for (const s of [-0.7, 0.7]) d.use('#777').beam([s - 0.2, 2.3, 0], [s - 0.2, 0.5, 0.25], 0.03).beam([s + 0.2, 2.3, 0], [s + 0.2, 0.5, 0.25], 0.03).use('#222').box(s, 0.46, 0.25, 0.5, 0.06, 0.2); });
  for (let i = 0; i < 16; i++) tree(x, rng.pick(['linde', 'birke', 'birke', 'kastanie', 'pappel', 'fichte', 'busch', 'busch']), P(rng.range(0.03, 0.97), rng.range(0.3, 0.7)), rng.range(0.75, 1.15), 2);
  for (const v of [0.02, 0.98]) for (let i = 0; i < 5; i++) tree(x, 'busch', P(0.1 + i * 0.12, v), rng.range(0.7, 1), 0.8);
  for (let i = 0; i < 2; i++) put(x, 'waesche', P(0.12 + i * 0.09, 0.46), ry, undefined, 1.6);
  for (const [u, v, t] of [[0.42, 0.37, 0], [0.52, 0.62, Math.PI], [0.33, 0.5, Math.PI / 2], [0.72, 0.4, Math.PI / 2]]) put(x, 'bank', P(u, v), ry + t, undefined, 0.6);
  for (const [u, v] of [[0.305, 0.35], [0.305, 0.645], [0.7, 0.35], [0.7, 0.65]]) { const p = P(u, v); x.props.add('leuchte', p.x, LIFT, p.z, ry + Math.PI / 2, undefined, 0.6); }
  for (let i = 0; i < 4; i++) put(x, 'tonne', P(0.655 + (i % 2) * (1.5 / W), 0.36 + Math.floor(i / 2) * (1.2 / H)), ry, ['#4d5357', '#b23a2c', '#e0b040', '#4f7a4a'][i], 0.5);
}

// ── Gewerbepark ──
function yards(x, cell) {
  const { g, rng, layout } = x, q = cell.block.corners, ry = turnOf(q), P = (u, v) => quadPoint(q, u, v), strips = [rounded(q, 0.005, 0.01, 0.48, 0.05, 1), rounded(q, 0.52, 0.01, 0.995, 0.05, 1), rounded(q, 0.005, 0.95, 0.48, 0.99, 1), rounded(q, 0.52, 0.95, 0.995, 0.99, 1)];
  g.set(CONCRETE, SURF.concrete).poly(q, LIFT, { holes: strips }); strips.forEach((s) => { g.set(GRASS, SURF.grass).poly(s, LIFT + 0.12); g.set('#c4c0b6', SURF.kerb).curb([...s, s[0]].reverse(), LIFT + 0.12, 0.14); });
  for (const [u0, u1, v] of [[0.02, 0.46, 0.03], [0.54, 0.98, 0.03], [0.02, 0.46, 0.97], [0.54, 0.98, 0.97]]) for (let i = 0; i < 4; i++) tree(x, rng.pick(['birke', 'linde', 'busch', 'busch']), P(u0 + ((u1 - u0) * (i + rng() * 0.8)) / 4, v), rng.range(0.6, 0.85), 1);
  // Stellplätze, wo zwischen den Gebäuden Platz bleibt
  for (const [a, b] of [[[0.5, 0.94], [0.98, 0.94]], [[0.98, 0.06], [0.5, 0.06]], [[0.63, 0.1], [0.63, 0.9]], [[0.5, 0.3], [0.5, 0.62]], [[0.03, 0.62], [0.42, 0.62]]]) parkingRow(x, P(...a), P(...b), 5, 0.6, 0.12);
  for (let i = 0; i < 26; i++) {
    const p = P(rng.range(0.08, 0.92), rng.range(0.1, 0.9)), r = i < 9 ? 5 : 3.6; if (!layout.free(p.x, p.z, r)) continue; const t = ry + rng.pick([0, Math.PI / 2, Math.PI]); layout.claim(p.x, p.z, r);
    if (i < 9) x.props.add('lkw', p.x, LIFT, p.z, t, rng.pick(['#b23a2c', '#2f5f8f', '#e0b040', '#4f7a4a', '#d8d8d4'])); else { const c = rng.pick(['#a8452f', '#2f5f7f', '#4a6f55', '#b98a34', '#8a8f92']); x.props.add('container', p.x, LIFT, p.z, t, c); if (rng.chance(0.4)) x.props.add('container', p.x, LIFT + 2.6, p.z, t + 0.03, rng.pick(['#a8452f', '#2f5f7f', '#b98a34'])); }
  }
  for (const [u, v] of [[0.5, 0.08], [0.5, 0.92]]) { const p = P(u, v); if (layout.clearance(p.x, p.z) > 1) x.props.add('leuchte', p.x, LIFT, p.z, ry + (v < 0.5 ? 0 : Math.PI)); }
}

// ── Stadtgarten (Josefigrund) ──
function cityPark(x, cell) {
  const { g, k, d, rng, layout } = x, q = cell.block.corners, H = layout.plan.heightAt, ry = turnOf(q), P = (u, v) => quadPoint(q, u, v), ring = (r) => oval(q, 0.5, 0.52, r, r * 1.08, 22);
  const outer = rounded(q, 0.02, 0.02, 0.98, 0.98, 4), lawns = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const pts = []; for (let i = 0; i <= 7; i++) { const t = ((i / 7) * 0.86 + 0.07) * (Math.PI / 2), r = 0.235, u = Math.cos(t) * r, v = Math.sin(t) * r * 1.08; pts.push([0.5 + a * u, 0.52 + b * v]); } const e = [[0.5 + a * 0.03, b < 0 ? 0.055 : 0.945], [0.5 + a * 0.38, b < 0 ? 0.055 : 0.945], [0.5 + a * 0.445, b < 0 ? 0.12 : 0.88], [0.5 + a * 0.445, 0.52 + b * 0.035]]; return uv(q, [...pts, ...e]); });
  g.set('#76934e', SURF.grass).poly(q, LIFT, { holes: [outer], max: 9 }); g.set(GRAVEL, SURF.gravel).poly(outer, LIFT, { holes: [...lawns, ring(0.165)], max: 9 }); lawns.forEach((l) => g.set(LAWN, SURF.grass).poly(l, LIFT + 0.04, { max: 9 }));
  const c = P(0.5, 0.52), y = H(c.x, c.z) + LIFT; g.set('#d8cba8', SURF.gravel).poly(ring(0.165), LIFT);
  // Musikpavillon
  layout.claim(c.x, c.z, 6); k.at(c.x, y, c.z, ry, () => {
    k.use('#c4bba9', FX.stone).cyl(0, -0.4, 0, 4.6, 4.6, 1.1, 8, { smooth: false }).use('#a98f6d', FX.wood).cyl(0, 0.66, 0, 4.4, 4.4, 0.06, 8, { smooth: false }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, p = [Math.cos(a) * 4, Math.sin(a) * 4], b = ((i + 1) / 8) * TAU, r = [Math.cos(b) * 4, Math.sin(b) * 4]; k.use('#f1ece0').cyl(p[0], 0.7, p[1], 0.11, 0.09, 3.1, 6, { cap: false }); k.beam([p[0], 3.7, p[1]], [r[0], 3.7, r[1]], 0.16, 0.3); if (i !== 1) d.use('#3f5a50', FX.metal).beam([p[0], 1.6, p[1]], [r[0], 1.6, r[1]], 0.07).beam([p[0], 1.0, p[1]], [r[0], 1.0, r[1]], 0.05); }
    k.use('#6fae9a', FX.slate).lathe(0, 0, [[4.9, 3.75], [3.4, 4.7], [1.2, 5.5], [0.9, 6.1], [0, 6.9]], 8, { smooth: false }).use('#e0b040', FX.metal).cyl(0, 6.8, 0, 0.09, 0.02, 0.9, 5); k.use('#ffe2a0', FX.lamp).ball(0, 3.4, 0, 0.22, 6, 4);
  });
  for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU, p = P(0.5 + Math.cos(a) * 0.2, 0.52 + Math.sin(a) * 0.215); if (i % 10 > 1) d.use(['#c8402f', '#e8b030', '#d98aa0', '#f1ece0'][i % 4], FX.matte).ball(p.x, H(p.x, p.z) + LIFT + 0.1, p.z, 0.34, 5, 3, 0.8); }
  for (let i = 0; i < 46; i++) { const u = rng.range(0.05, 0.95), v = rng.range(0.06, 0.94); if (Math.hypot(u - 0.5, v - 0.52) < 0.27 || Math.abs(u - 0.5) < 0.05 || Math.abs(v - 0.52) < 0.05) continue; tree(x, rng.pick(['linde', 'kastanie', 'kastanie', 'birke', 'fichte', 'busch', 'obst']), P(u, v), rng.range(0.85, 1.25), 2.1); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.13, p = P(0.5 + Math.cos(a) * 0.252, 0.52 + Math.sin(a) * 0.272); put(x, 'bank', p, -a + Math.PI * 1.5, undefined, 0.4); }
  for (const [u, v] of [[0.47, 0.1], [0.53, 0.3], [0.47, 0.76], [0.53, 0.92], [0.12, 0.49], [0.3, 0.55], [0.7, 0.49], [0.9, 0.55]]) { const p = P(u, v); x.props.add('laterne', p.x, H(p.x, p.z) + LIFT, p.z, 0); }
}

/** Randstreifen: Wiesen, Kleingärten, Sportplatz, Auwald am Fluss. `skip(i, j)` lässt Plätze für Projekte frei. */
function border(x, cell, reserved) {
  const { g, k, rng, layout } = x, H = layout.plan.heightAt, q = cell.inner, { i, j } = cell, P = (u, v) => quadPoint(q, u, v), W = dist(q[0], q[1]), D = dist(q[0], q[3]), ry = turnOf(q);
  if (cell.river) return;
  const hill = H(q[0].x, q[0].z) > 2.5 || H(q[2].x, q[2].z) > 2.5, sport = i === -1 && j === 6, plots = (j === -1 && (i === 5 || i === 6 || i === 8)) || (i === 10 && (j === 2 || j === 6)), fill = (holes = []) => {
    g.set('#76934e', SURF.meadow).poly(q, 0.06, { holes, max: 10 });
    // Außenkante als Schürze ins Gelände gezogen
    for (const [out, a, b] of [[j === -1, 0, 1], [i === 10, 1, 2], [j === 8, 2, 3], [i === -1, 3, 0]]) if (out) g.skirt(q[a], q[b], 0.06, 2.5);
  };
  if (reserved.has(`${i},${j}`)) { fill(); return; }
  if (sport) {
    const field = uv(q, [[0.14, 0.06], [0.88, 0.06], [0.88, 0.94], [0.14, 0.94]]), c = P(0.51, 0.5), a = P(0.51, 0), d = unit(sub(P(0.51, 1), a)), w = dist(field[0], field[1]), h = dist(field[0], field[3]); fill([field]); g.set('#65873f', SURF.court).poly(field, 0.06, { frame: { x: c.x, z: c.z, ux: d.x, uz: d.z, w: h / 2, h: w / 2 } });
    for (const s of [0.09, 0.91]) { const p = P(0.51, s); k.at(p.x, 0.06, p.z, Math.atan2(d.x, d.z), () => k.use('#f4f4f0').box(-2.4, 0, 0, 0.12, 2, 0.12).box(2.4, 0, 0, 0.12, 2, 0.12).box(0, 1.95, 0, 4.9, 0.12, 0.12, { bottom: true })); } layout.claim(c.x, c.z, 24);
  } else if (plots) {
    // Kleingärten mit Hütten und Beeten
    fill(); const nu = Math.max(2, Math.round(W / 13)), nv = 2; for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const u = (a + 0.5) / nu, v = 0.24 + b * 0.5, p = P(u, v); if (!layout.free(p.x, p.z, 3)) continue; layout.claim(p.x, p.z, 2.2); shed(x, p, ry + rng.pick([0, Math.PI]), rng.range(3.4, 4.6), 3, 2.2, rng.pick(['#8a6a48', '#6f7f6a', '#a34a3a', '#c9a24a', '#5f7f8f']), rng.pick(['#7d4436', '#4d565f'])); tree(x, 'obst', P(u + 0.3 / nu, v + 0.12), rng.range(0.7, 0.95), 1.2); for (let r = 0; r < 3; r++) { const s = P(u - 0.3 / nu, v + 0.05 + r * 0.05); x.d.use(rng.pick(['#5f8a42', '#6f9a45', '#7a5a3a']), FX.leaf, 1, rng()).at(s.x, 0.05, s.z, ry, () => x.d.box(0, 0, 0, 3, 0.35, 0.7)); } }
    for (let a = 0; a <= nu; a++) hedge(x, P(a / nu, 0.04), P(a / nu, 0.96), 1.1, 0.6);
  } else fill();
  const wet = j === 4 || j === 6, n = hill ? 5 : wet && !sport ? 14 : 9; for (let t = 0; t < n; t++) tree(x, wet ? rng.pick(['pappel', 'birke', 'linde', 'busch']) : rng.pick(['linde', 'birke', 'obst', 'busch', 'busch', 'fichte', 'kastanie']), P(rng(), hill ? rng.range(0.1, 0.9) : rng()), rng.range(0.8, 1.2), 2);
}

export function buildBlocks(x, reserved) {
  const kinds = { altstadt: courtyard, josefigrund: courtyard, bahnhof: courtyard, neustift: gardens, donaulaende: riverside, suedfeld: slabs, gewerbepark: yards };
  for (const cell of x.layout.cells) {
    if (!cell.inside) border(x, cell, reserved);
    else if (cell.block.kind === 'build') kinds[cell.block.district](x, cell);
    else if (cell.block.kind === 'park') cityPark(x, cell);
  }
  // Unterboden: schließt haarfeine Fugen zwischen den Flächen
  x.g.set('#7c776c', SURF.kerb); for (const cell of x.layout.cells) if (cell.inside && !cell.river) x.g.patch(cell.corners, -0.35, 4);
}
export { tree, put, hedge, shed, rounded, oval, uv };

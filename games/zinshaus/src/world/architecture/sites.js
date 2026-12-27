/** Unbebaute Gründe, Neubau-Baustellen in Phasen, Gerüste und Baustelleneinrichtung bei Sanierungen. */
import { K } from './kinds.js';
import { makeFrame, shiftFrame, offsetQuad, subQuad, inQuad, quadFrames, shade, FACE } from './geo.js';
import { rail, SIDES, spot } from './parts.js';
import { tarpRoof } from './roofs.js';
import { isComposed, composition, towerShape } from './neubau.js';

const rotOf = (F) => Math.atan2(F.tz, F.tx);
function board(H, F, u, y, sign, { w = 3.2, h = 1.0, color = '#1d3f94', out = 0.1 } = {}) {
  const { g } = H; g.set(K.PLAIN, '#6b5a45'); for (const s of [-1, 1]) g.box(F, u + (s * w) / 2.6 - 0.06, u + (s * w) / 2.6 + 0.06, H.skirt, y + h, out - 0.14, out - 0.02); g.box(F, u - w / 2, u + w / 2, y, y + h, out - 0.04, out, SIDES | FACE.TOP | FACE.BACK); g.set(K.SIGN, color, { a: 144 + sign, b: 1, layer: 1 }); g.sign(F, u - w / 2, u + w / 2, y, y + h, out + 0.01);
}
/** Bauzaun: Bretterwand zur Straße, Gitter an den übrigen freien Seiten. */
function hoarding(H, { solid = '#c8b48e', gate = true } = {}) {
  const { g } = H; for (const e of H.edges) {
    const F = e.F, L = F.L, front = e.kind === 'front'; if (front) { const n = Math.round(L / 2.4), s = L / n; for (let k = 0; k < n; k++) { if (gate && e.i === H.main && k === n - 2) { rail(H, F, k * s, (k + 1) * s, 0, 2.0, -0.1, '#8d9499', K.FENCE); continue; } g.set(K.WOOD, shade(solid, 0.92 + 0.14 * H.r(300 + e.i, k)), { a: 0, seed: k * 13 }); g.box(F, k * s + 0.02, (k + 1) * s - 0.02, -0.3, 2.05, -0.16, -0.08, FACE.FRONT | FACE.BACK | FACE.TOP | FACE.LEFT | FACE.RIGHT); } }
    else if (e.kind === 'party') { if (!e.covers.length) rail(H, F, 0, L, 0, 1.9, -0.1, '#8d9499', K.FENCE); } else { H.c.level = 0; rail(H, F, 0, L, 0, 1.9, -0.1, '#8d9499', K.FENCE); }
  }
}
function mound(H, x, z, r, h, color, kind = K.DIRT, a = 60) { const { g } = H, k = H.r(310, Math.round(x)); g.set(kind, color, { a, seed: k * 255 }); g.lathe(x, z, [[r, -0.05], [r * 0.72, h * 0.55], [r * 0.3, h * 0.94], [0, h]], 9, k * 6, k * 6 + 6.2832); }

export function plot(H) {
  const { g } = H; H.levels = []; H.eave = 0; H.top = 5; H.foot = 0; const q = offsetQuad(H.q, -0.05); g.set(K.DIRT, '#8b7a5c', { a: 235, seed: H.seed & 255 }); g.cap(q, 0.03); hoarding(H);
  const F = H.edges[H.main].F; board(H, F, F.L * 0.3, 2.3, 0, { w: 4.2, h: 1.25 });
  for (let i = 0; i < 3; i++) { const p = inQuad(H.q, 0.2 + 0.6 * H.r(311, i), 0.25 + 0.5 * H.r(312, i)); mound(H, p.x, p.z, 1.4 + H.r(313, i) * 1.5, 0.6 + H.r(314, i) * 0.8, i ? '#9a8566' : '#8a857b', K.DIRT, i ? 120 : 40); }
  g.level = 1; for (let i = 0; i < 22; i++) { const p = inQuad(H.q, 0.06 + 0.88 * H.r(315, i), 0.08 + 0.84 * H.r(316, i)), s = 0.35 + 0.7 * H.r(317, i); g.set(K.HEDGE, H.r(318, i) > 0.4 ? '#7d9a4a' : '#a39a52', { seed: i * 11 }); g.lathe(p.x, p.z, [[s * 0.5, 0], [s, s * 0.45], [s * 0.6, s * 1.05], [0, s * 1.3]], 6); }
  for (let i = 0; i < 12; i++) { const p = inQuad(H.q, 0.1 + 0.8 * H.r(319, i), 0.15 + 0.7 * H.r(320, i)), s = 0.3 + 0.5 * H.r(321, i); g.set(i % 3 ? K.BRICK : K.CONCRETE, i % 3 ? '#a1654d' : '#a5a29a'); g.block(p.x, -0.08, p.z, s * 1.5, s * 0.6, s, H.r(322, i) * 3); } g.level = 0;
}

/** Baucontainer, Bagger, Paletten. */
function siteHuts(H, q, n = 2) { const { g } = H; for (let i = 0; i < n; i++) { const p = inQuad(q, 0.14 + 0.02 * i, 0.16), F = quadFrames(q)[0], rot = rotOf(F); g.set(K.CORR, i % 2 ? '#e3e5e4' : '#3f7bb0'); g.block(p.x, i * 2.6, p.z, 6, 2.5, 2.4, rot); g.set(K.PLAIN, '#5a6167'); g.block(p.x, i * 2.6 + 2.5, p.z, 6.1, 0.1, 2.5, rot); } }
function digger(H, x, z, rot, color = '#e0a11f') {
  const { g } = H, c = Math.cos(rot), s = Math.sin(rot), P = (a, y, b) => [x + c * a - s * b, y, z + s * a + c * b]; g.set(K.PLAIN, '#33302c'); for (const b of [-0.95, 0.95]) { const p = P(0, 0, b); g.block(p[0], 0, p[2], 3.2, 0.75, 0.5, rot); } g.set(K.METAL, color); let p = P(-0.4, 0, 0); g.block(p[0], 0.8, p[2], 2.6, 1.1, 2.1, rot); p = P(0.45, 0, 0.55); g.set(K.GLASSRAIL, '#9fb8c0'); g.block(p[0], 1.9, p[2], 1.2, 1.15, 1.0, rot); g.set(K.METAL, color); g.beam(P(0.7, 1.7, -0.3), P(3.2, 4.0, -0.3), 0.17); g.beam(P(3.2, 4.0, -0.3), P(5.0, 2.0, -0.3), 0.13); p = P(5.0, 0, -0.3); g.set(K.METAL, '#54504a'); g.block(p[0], 1.1, p[2], 0.8, 0.95, 1.0, rot);
}
/** Kranmast; der Ausleger ist eine eigene, drehbare Instanz (crane). */
function mast(H, x, z, height) { const { g, c } = H, w = 1.5; c.level = 0; for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2, F = { tx: Math.cos(a), tz: Math.sin(a), nx: -Math.sin(a), nz: Math.cos(a), L: w }; F.ox = x + F.nx * (w / 2) - F.tx * (w / 2); F.oz = z + F.nz * (w / 2) - F.tz * (w / 2); c.set(K.LATTICE, '#e0a11f', { a: w * 20, b: 200 }); c.panel(F, 0, w, 0, height, 0); } g.set(K.CONCRETE, '#aeaaa1'); g.block(x, -0.2, z, 3.4, 0.75, 3.4); H.moving = { x, y: height, z }; } // die Dachhöhe H.top bleibt die des Hauses
/** Drehteil des Krans in eigenen Koordinaten (Drehachse im Ursprung). */
export function craneTop(g, c) {
  g.set(K.METAL, '#e0a11f'); g.block(0, 0, 0, 1.9, 0.5, 1.9); g.set(K.GLASSRAIL, '#a9c0c6'); g.block(1.1, -1.4, 1.35, 1.3, 1.7, 1.1); g.set(K.METAL, '#e0a11f'); g.block(1.1, 0.3, 1.35, 1.4, 0.12, 1.2);
  c.set(K.LATTICE, '#e0a11f', { a: 24, b: 200 }); const strip = (x0, x1, z) => { const pts = [[x0, 0.5, z], [x1, 0.5, z], [x1, 1.7, z], [x0, 1.7, z]]; c.fan(pts.map(([x, y]) => [x, y, z, y - 0.5, Math.abs(x)]), 0, 0, 1); }; for (const z of [-0.55, 0.55]) { strip(0, 26, z); strip(-9, 0, z); }
  g.beam([-9, 1.7, 0], [26, 1.7, 0], 0.09); for (const z of [-0.55, 0.55]) g.beam([-9, 0.5, z], [26, 0.5, z], 0.07); c.set(K.LATTICE, '#e0a11f', { a: 22, b: 200 }); for (const z of [-0.5, 0.5]) c.fan([[-0.55, 0.5, z, 0, 0], [0.55, 0.5, z, 1.1, 0], [0.55, 6, z, 1.1, 5.5], [-0.55, 6, z, 0, 5.5]], 0, 0, 1);
  g.set(K.METAL, '#5b6064'); g.beam([0, 6, 0], [17, 1.7, 0], 0.035); g.beam([0, 6, 0], [-8, 1.7, 0], 0.035); g.set(K.CONCRETE, '#8f8b84'); g.block(-8, -0.9, 0, 2.2, 1.5, 1.2); g.set(K.METAL, '#5b6064'); g.block(15, 0.2, 0, 1.2, 0.3, 1.2); g.beam([15, 0.2, 0], [15, -7, 0], 0.03); g.set(K.METAL, '#d9a520'); g.block(15, -7.6, 0, 0.4, 0.6, 0.4); g.set(K.CONCRETE, '#b9b5ab'); g.block(15, -8.6, 0, 2.6, 0.22, 1.2); for (const s of [-1, 1]) { g.set(K.METAL, '#5b6064'); g.beam([15, -7.5, 0], [15 + s * 1.2, -8.4, 0], 0.02); }
}

/** Rohbau: Stahlbetonskelett der Geschoße a..b. */
function skeleton(H, q, from, to, top = false) {
  const { g } = H, F = quadFrames(q), nx = Math.max(2, Math.round(F[2].L / 5.5)), nz = Math.max(2, Math.round(F[1].L / 5.5));
  for (let j = from; j <= to; j++) { const { v, h } = H.levels[j], slab = offsetQuad(q, 0.15); g.set(K.CONCRETE, '#b7b4ac', { seed: j }); quadFrames(slab).forEach((S) => g.wall(S, 0, S.L, v + h - 0.3, v + h)); g.cap(slab, v + h); g.ao = 0.55; g.cap(slab, v + h - 0.3, false); g.ao = 1;
    for (let a = 0; a <= nx; a++) for (let b = 0; b <= nz; b++) { if (a > 0 && a < nx && b > 0 && b < nz && (a + b) % 2) continue; const p = inQuad(q, 0.03 + (0.94 * a) / nx, 0.03 + (0.94 * b) / nz); g.block(p.x, v, p.z, 0.45, h - 0.3, 0.45, rotOf(F[2]), SIDES | FACE.BACK); } const core = subQuad(q, 0.38, 0.62, 0.36, 0.66); g.set(K.CONCRETE, '#a5a29a'); g.volume(core, v, v + h, { top: j === to }); }
  if (!top) return; const y = H.levels[to].v + H.levels[to].h; g.set(K.WOOD, '#d8b25a', { a: 0 }); // Schalung, Bewehrung, Schutzgeländer
  for (let i = 0; i < 6; i++) { const p = inQuad(q, 0.12 + 0.15 * i, i % 2 ? 0.2 : 0.8); g.block(p.x, y, p.z, 1.6, 1.5, 0.12, i); } quadFrames(offsetQuad(q, 0.1)).forEach((S) => rail(H, S, 0, S.L, y, 1.05, 0, '#d9702b', K.RAILPLAIN)); g.level = 1; g.set(K.METAL, '#8a4a2c'); for (let a = 0; a <= nx; a++) for (const b of [0.04, 0.96]) { const p = inQuad(q, 0.03 + (0.94 * a) / nx, b); for (const d of [-0.12, 0.12]) g.beam([p.x + d, y, p.z], [p.x + d, y + 1.3, p.z + d], 0.02); } g.level = 0;
}
/** Rohbau des Wohnturms: runde, leicht verdrehte Decken auf eingerückten Stützen, rund um einen Betonkern. */
function roundSkeleton(H, from, to, top) {
  const { g } = H, { N, ring, plain } = towerShape(H), core = subQuad(H.q, 0.4, 0.6, 0.38, 0.62), deck = H.levels[to].v + H.levels[to].h;
  for (let j = from; j <= to; j++) { const { v, h } = H.levels[j], y = v + h, slab = ring(j + 1, 0.05); g.set(K.CONCRETE, '#b7b4ac', { seed: j }); g.loop(slab, y - 0.3, y); g.cap(slab, y); g.ao = 0.55; g.cap(slab, y - 0.3, false); g.ao = 1;
    const posts = plain(2.4); for (let i = 0; i < N; i += 2) { const p = posts[i]; g.block(p.x, v, p.z, 0.45, h - 0.3, 0.45, Math.atan2(p.z, p.x), SIDES | FACE.BACK); } g.set(K.CONCRETE, '#a5a29a'); g.volume(core, v, y, { top: false }); }
  if (!top) return; const up = plain(2.4); g.set(K.CONCRETE, '#a5a29a'); g.volume(core, deck, deck + 2.2); g.set(K.WOOD, '#d8b25a', { a: 0 }); // der Kern eilt voraus; Schalung, Bewehrung, Schutzgeländer
  for (let i = 1; i < N; i += 5) { const p = plain(4.2)[i]; g.block(p.x, deck, p.z, 1.6, 1.5, 0.12, i); }
  H.c.set(K.RAILPLAIN, '#d9702b', { a: 40, b: 1.05 * 20 }); H.c.loop(ring(to + 1, 0.15), deck, deck + 1.05, deck); g.level = 1; g.set(K.METAL, '#8a4a2c'); for (let i = 0; i < N; i += 2) { const p = up[i]; for (const d of [-0.12, 0.12]) g.beam([p.x + d, deck, p.z], [p.x + d, deck + 1.3, p.z + d], 0.02); } g.level = 0;
}
/** Klettergerüst des Wohnturms: ein Ring aus Netzfeldern knapp vor den Decken, mit Laufstegen und Halterungen am Bau. */
function ringScaffold(H, from, to) {
  const { g } = H, { N, ring } = towerShape(H), out = ring((from + to) / 2, -0.95), wall = ring((from + to) / 2, 0.4), y0 = H.levels[from].v, y1 = H.levels[to].v + H.levels[to].h + 1, rows = Math.max(2, Math.round((y1 - y0) / 2)), rh = (y1 - y0) / rows;
  for (let i = 0; i < N; i++) {
    const F = makeFrame(out[(i + 1) % N].x, out[(i + 1) % N].z, out[i].x, out[i].z), L = F.L; g.set(K.METAL, '#9fa6aa'); g.box(F, -0.05, 0.05, y0 - 0.3, y1 + 0.2, -0.05, 0.05, SIDES | FACE.BACK);
    g.set(K.WOOD, '#c79f63', { a: 1, seed: i * 9 }); for (let r = 0; r <= rows; r++) g.box(F, 0, L, y0 + r * rh - 0.08, y0 + r * rh, -0.9, -0.04, FACE.FRONT | FACE.TOP | FACE.BOTTOM | FACE.BACK);
    g.level = 1; g.set(K.METAL, '#aab0b3'); for (let r = 1; r <= rows; r++) g.box(F, 0, L, y0 + r * rh - 1.05, y0 + r * rh - 1, -0.02, 0.03, FACE.FRONT | FACE.TOP); g.level = 0;
    if (i % 4 === 0) { g.set(K.METAL, '#7d8489'); for (const j of [from, to]) { const y = H.levels[j].v - 0.15; g.beam([wall[i].x, y, wall[i].z], [out[i].x, y, out[i].z], 0.09); } }
    if (H.r(335, i) < 0.72) { const cut = H.r(336, i) < 0.3 ? rh : 0; g.set(K.NET, '#3f8f5a', { seed: i * 7 }); g.wall(F, 0.03, L - 0.03, y0 + 0.05, y1 - cut, 0.06); }
  }
}
/** Baukörper des Rohbaus je Stil: [[Viereck, höchstes Geschoß], …], passend zur späteren Fassade. */
function massing(H) {
  const f = H.floors; if (H.style === 'tower') return [[offsetQuad(H.q, -0.5), towerShape(H).podium]]; if (H.style === 'office') return [[offsetQuad(H.q, -1.9), f]];
  if (!isComposed(H)) return [[offsetQuad(H.q, H.edges.map((e) => (e.kind === 'party' ? -0.1 : -0.5))), f]]; const m = composition(H); H.spot = m.spot; return [[offsetQuad(m.bars[0], -0.5), f], [offsetQuad(m.bars[1], -0.5), f], [m.link, m.low]];
}
/** Neubau: finish(H, floors) zeichnet die fertige Fassade für die unteren Geschoße. */
export function construction(H, finish) {
  const { g } = H, t = H.view.construction.progress, floors = H.view.construction.floors, q = H.q, stage = constructionStage(H.view); H.top = 6;
  if (stage.phase === 'pit') {
    H.levels = []; H.foot = 0; g.set(K.DIRT, '#8a7150', { a: 30, seed: H.seed & 255 }); g.cap(q, 0.03); const pq = subQuad(q, 0.14, 0.86, 0.22, 0.86), a = pq[3], b = pq[2], d = pq[0], w = Math.hypot(b.x - a.x, b.z - a.z), h = Math.hypot(d.x - a.x, d.z - a.z);
    g.set(K.PIT, '#7a5c3c', { a: w, b: h, layer: 1 }); g.fan([[a.x, 0.06, a.z, 0, 0], [b.x, 0.06, b.z, Math.round(w), 0], [pq[1].x, 0.06, pq[1].z, Math.round(w), Math.round(h)], [d.x, 0.06, d.z, 0, Math.round(h)]], 0, 1, 0); g.set(K.METAL, '#7d7f80'); quadFrames(pq).forEach((F) => g.box(F, 0, F.L, -0.1, 0.55, -0.02, 0.16, 63));
    const m = inQuad(q, 0.9, 0.12), m2 = inQuad(q, 0.08, 0.7); mound(H, m.x, m.z, 2.4, 1.9, '#8a6a45', K.DIRT, 20); mound(H, m2.x, m2.z, 1.7, 1.3, '#94744c', K.DIRT, 20); const p = inQuad(q, 0.62, 0.13); digger(H, p.x, p.z, 2.4); siteHuts(H, q, 1); hoarding(H, { solid: '#e4e1d8' });
  } else {
    if (stage.done > 0) { H.floors = stage.done; finish(H, stage.done); } const crown = H.top;
    H.floors = floors; if (H.style === 'office') H.storeys(4.7, 3.55); else if (H.style === 'tower') H.storeys(4.8, 3.25); else H.storeys(3.9, 3.15);
    g.level = 0; H.c.level = 0; if (!stage.done) { g.set(K.CONCRETE, '#aaa79f'); g.cap(q, 0.05); quadFrames(q).forEach((F) => g.wall(F, 0, F.L, H.skirt, 0.05)); hoarding(H, { solid: '#e4e1d8' }); }
    if (stage.raw > stage.done) for (const [m, limit] of massing(H)) if (Math.min(stage.raw, limit) > stage.done) skeleton(H, m, stage.done, Math.min(stage.raw, limit) - 1, stage.raw < limit);
    const base = H.style === 'tower' ? towerShape(H).podium : floors; if (stage.raw > base && stage.raw > stage.done) roundSkeleton(H, Math.max(base, stage.done), stage.raw - 1, stage.raw < floors);
    const deck = H.levels[stage.raw - 1]; H.top = stage.done < floors ? deck.v + deck.h : crown; // Oberkante der letzten Decke; der Kran zählt nicht mit
    if (t < 0.9) { const tall = H.levels[floors - 1].v + H.levels[floors - 1].h + 9, round = H.style === 'tower', inside = round || H.data.attached, p = round ? inQuad(q, 0.93, 0.9) : inside ? inQuad(q, 0.5, 0.86) : g.at(H.edges[(H.main + 1) % 4].F, 3, 0, 2.2); inside ? mast(H, p.x, p.z, tall) : mast(H, p[0], p[2], tall); }
    if (stage.done >= base && stage.done < floors) ringScaffold(H, Math.max(base, stage.done - 1), Math.min(stage.raw, stage.done + 1) - 1);
    else if (stage.done > 0 && stage.done < floors) scaffold(H, { from: Math.max(0, H.levels[stage.done - 1].v - 0.2), to: H.levels[Math.min(floors - 1, stage.done + 1)].v, net: 0.5, stand: true });
  }
  const F = H.edges[H.main].F; if (!stage.done) board(H, F, Math.min(4, F.L * 0.3), 2.35, 3, { w: 4.4, h: 1.2, out: 0.35 });
}
/** Bauphasen aus dem Fortschritt; der Schlüssel entscheidet, wann neu gebaut wird. */
export function constructionStage(view) {
  const { progress: t, floors } = view.construction; if (t < 0.14) return { phase: 'pit', key: 'pit' };
  const raw = Math.max(1, Math.min(floors, Math.ceil(((t - 0.12) / 0.48) * floors))), done = Math.max(0, Math.min(raw, Math.floor(((t - 0.46) / 0.46) * floors))); return { phase: 'frame', raw, done, key: `${raw}/${done}/${t < 0.9}` };
}

/** Fassadengerüst mit Laufstegen, Diagonalen und grünem Schutznetz. net: Anteil der verhängten Felder. */
function scaffold(H, { from = 0, to = H.eave + 1, net = 0.85, sides = H.edges.filter((e) => e.kind === 'front' || (e.kind === 'side' && H.floors > 1)), stand = false, netColor = '#3f8f5a' } = {}) {
  const { g } = H; for (const e of sides) {
    const F = shiftFrame(e.F, 0, H.style === 'tower' ? 0.2 : 0.35), L = F.L, n = Math.max(2, Math.round(L / 2.57)), s = L / n, d = 1.05, low = Math.min(H.groundAt(F, 0), H.groundAt(F, L)) - 0.1, rows = Math.max(1, Math.round((to - from) / 2)), rh = (to - from) / rows, bottom = stand ? from : low;
    g.set(K.METAL, '#9fa6aa'); for (let k = 0; k <= n; k++) for (const w of [0.08, d]) { if (w < 0.5 && k % 2) continue; g.box(F, k * s - 0.045, k * s + 0.045, bottom, to + 1.0, w - 0.045, w + 0.045, SIDES); }
    for (let r = 1; r <= rows; r++) { const y = from + r * rh; g.set(K.WOOD, '#c79f63', { a: 1, seed: r * 9 }); g.box(F, 0, L, y - 0.08, y, 0.1, d - 0.02, FACE.FRONT | FACE.TOP | FACE.BOTTOM); g.level = 1; g.set(K.METAL, '#aab0b3'); g.box(F, 0, L, y + 0.95, y + 1.0, d - 0.02, d + 0.03, FACE.FRONT | FACE.TOP); g.box(F, 0, L, y + 0.5, y + 0.55, d - 0.02, d + 0.03, FACE.FRONT | FACE.TOP); g.set(K.WOOD, '#d2ad74', { a: 1 }); g.box(F, 0, L, y, y + 0.16, d - 0.02, d + 0.02, FACE.FRONT); g.level = 0; }
    g.level = 1; g.set(K.METAL, '#a2a9ad'); for (let r = 0; r < rows; r++) for (let k = r % 3; k < n; k += 3) g.beam(g.at(F, k * s, from + r * rh, d + 0.05), g.at(F, (k + 1) * s, from + (r + 1) * rh, d + 0.05), 0.03); g.level = 0;
    for (let k = 0; k < n; k++) { if (H.r(330 + e.i, k) > net) continue; const cut = H.r(340 + e.i, k) < 0.25 ? 1 : 0; g.set(K.NET, netColor, { seed: k * 7 }); g.wall(F, k * s + 0.03, (k + 1) * s - 0.03, from + (from < 1 ? 2.3 : 0.05), to + 0.95 - cut * rh, d + 0.09); }
    if (from < 1) { g.set(K.WOOD, '#d8b25a', { a: 1 }); g.box(F, 0, L, 2.55, 2.68, d, d + 1.1, FACE.FRONT | FACE.TOP | FACE.BOTTOM); }
  }
}
/** Schuttmulde mit Rutsche für Arbeiten im Inneren. */
function skip(H) {
  const { g } = H, F = H.edges[H.main].F, u = Math.min(F.L - 2.6, F.L * 0.78), p = spot(g, F, u, 2.4), y = H.groundAt(F, u, 2.4); g.set(K.METAL, '#d98a1f'); g.block(p[0], y + 0.1, p[1], 3.6, 1.25, 1.7, rotOf(F)); g.set(K.DIRT, '#a39a8a', { a: 0 }); g.block(p[0], y + 1.2, p[1], 3.2, 0.35, 1.3, rotOf(F));
  const top = H.levels[Math.max(0, H.floors - 1)].v + 0.6; g.set(K.PLAIN, '#d9b52a'); for (let v = y + 1.6; v < top; v += 1.1) { const [x, z] = spot(g, F, u, 0.55); g.lathe(x, z, [[0.24, v], [0.36, v + 1.05]], 8); }
}
/** Dachausbau: Planen über den Sparren, auf Flachdächern ein Holzriegelbau. */
function roofWorks(H) {
  const { g } = H; if (H.pitched) { for (const e of H.edges) if (e.kind === 'front' || e.i === H.main) tarpRoof(H, e.i); return; }
  const q = offsetQuad(H.q, -3.2), y0 = H.top - 1, y1 = y0 + 2.8; for (const F of quadFrames(q)) { const n = Math.max(2, Math.round(F.L / 1.6)); g.set(K.WOOD, '#d2a868', { a: 1 }); for (const y of [y0, y1]) g.box(F, 0, F.L, y, y + 0.16, -0.16, 0, 63); for (let k = 0; k < n; k++) { const u = (k * F.L) / n; g.set(K.WOOD, '#d2a868'); g.box(F, u, u + 0.12, y0, y1, -0.14, -0.02, SIDES | FACE.BACK); if (H.r(352 + F.L, k) < 0.4) { g.set(K.NET, '#e3e6e6', { seed: k * 5 }); g.wall(F, u, u + F.L / n, y0 + 0.1, y1, 0.02); } } } H.top = y1;
}
const FACADE_WORKS = ['facade', 'insulation', 'full'], ROOF_WORKS = ['attic', 'solar'];
export function works(H) {
  const { kind, progress } = H.view.works; if (FACADE_WORKS.includes(kind)) { scaffold(H, { net: progress > 0.75 ? 0.45 : 0.9 }); if (kind === 'full') skip(H); }
  else if (ROOF_WORKS.includes(kind)) { if (kind === 'attic') roofWorks(H); scaffold(H, { from: Math.max(0, H.eave - 3.6), to: H.eave + 1.2, net: 0.35, sides: H.edges.filter((e) => e.i === H.main) }); if (kind === 'attic') skip(H); }
  else skip(H);
}
/** Zeichenschritte je Baufortschritt der Sanierung. */
export const worksStage = (view) => (view.works ? `${view.works.kind}${FACADE_WORKS.includes(view.works.kind) ? view.works.progress > 0.75 : ''}` : '');

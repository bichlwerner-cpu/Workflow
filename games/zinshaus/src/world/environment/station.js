/**
 * Hauptbahnhof: Empfangsgebäude mit Uhrturm am Bahnhofplatz, gläserne Bogenhalle auf gemauertem Unterbau, Hochbahn auf
 * Stahlbögen über der Josefigasse nach Osten, Bahndamm ins Umland, stehende Züge.
 */
import { quadPoint } from '../../sim/cityplan.js';
import { Ground } from './ground.js';
import { SURF } from './materials.js';
import { FX } from './kit.js';
import { LIFT, along, dist, sub, unit } from './layout.js';
import { turnOf, tree, put, parkingRow, rounded } from './blocks.js';

export const DECK = 6.4; // Höhe der Gleise über der Straße

/** Personenwagen entlang x; Länge L, Unterkante y = 0 auf der Schiene. */
export function coach(k, L, body, stripe, cab = 0) {
  k.use('#2b2f33').box(0, 0.35, 0, L - 1.4, 0.55, 2.3); k.use(body).box(0, 0.85, 0, L, 2.55, 2.86).use(stripe).box(0, 1.15, 0, L + 0.02, 0.35, 2.9, { top: false }); k.use('#c9cdd0').box(0, 3.4, 0, L - 0.3, 0.35, 2.4, { taper: 0.94 });
  const n = Math.floor(L / 2.1); for (const s of [1, -1]) { k.push(0, 0, 0, s > 0 ? 0 : Math.PI); for (let i = 0; i < n; i++) { const x = (i + 0.5) * (L / n) - L / 2; k.use('#33434f', FX.window, 1, (i * 0.37 + 0.05) % 0.6).face([[x - 0.72, 1.85, 1.45], [x + 0.72, 1.85, 1.45], [x + 0.72, 2.85, 1.45], [x - 0.72, 2.85, 1.45]]); } k.pop(); }
  for (const s of [1, -1]) if (cab === s || cab === 2) k.use('#2b3740', FX.glass).box(s * (L / 2 + 0.01), 1.9, 0, 0.04, 1.0, 2.3).use('#fff3d0', FX.lamp).box(s * (L / 2 + 0.03), 1.25, 0.85, 0.05, 0.18, 0.3).box(s * (L / 2 + 0.03), 1.25, -0.85, 0.05, 0.18, 0.3);
}
/** Zug auf einem Streckenzug aus Punkten { x, y, z }; start in Metern. */
export function train(k, path, start, coaches, L, body, stripe) {
  const at = (t) => { let r = t; for (let i = 0; i < path.length - 1; i++) { const l = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z); if (r <= l || i === path.length - 2) { const f = r / l; return { x: path[i].x + (path[i + 1].x - path[i].x) * f, y: path[i].y + (path[i + 1].y - path[i].y) * f, z: path[i].z + (path[i + 1].z - path[i].z) * f }; } r -= l; } return path.at(-1); };
  for (let i = 0; i < coaches; i++) { const a = at(start + i * (L + 0.5) + 1.5), b = at(start + i * (L + 0.5) + L - 1.5), m = [(a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2]; k.push(...m, Math.atan2(-(b.z - a.z), b.x - a.x), 1, 0, Math.atan2(b.y - a.y, dist(a, b))); coach(k, L, body, stripe, i === 0 ? -1 : i === coaches - 1 ? 1 : 0); k.pop(); }
}

/** Weiche Kurve (Catmull-Rom) durch Stützpunkte, alle `step` Meter ein Punkt. */
export function curve(knots, step = 6) {
  const pts = [];
  for (let i = 0; i < knots.length - 1; i++) {
    const p0 = knots[Math.max(0, i - 1)], p1 = knots[i], p2 = knots[i + 1], p3 = knots[Math.min(knots.length - 1, i + 2)], n = Math.max(2, Math.ceil(dist(p1, p2) / step)), scale = Math.min(dist(p1, p2), 24) / 2, m1 = unit(sub(p2, p0)), m2 = unit(sub(p3, p1));
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t, f = (c) => (2 * t3 - 3 * t2 + 1) * p1[c] + (t3 - 2 * t2 + t) * m1[c] * scale + (-2 * t3 + 3 * t2) * p2[c] + (t3 - t2) * m2[c] * scale; pts.push({ x: f('x'), z: f('z') }); }
  }
  pts.push({ x: knots.at(-1).x, z: knots.at(-1).z }); return pts;
}
/** Ergänzt Strecke s, Querrichtung n und Gleishöhe y; ab `edge` Metern fällt die Trasse auf den Bahndamm ab. */
export function trace(layout, pts, edge) {
  let s = 0; return pts.map((p, i) => { if (i) s += dist(pts[i - 1], p); const u = unit(sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)])); return { x: p.x, z: p.z, s, n: { x: -u.z, z: u.x }, y: Math.max(1.1, DECK + 0.3 - Math.max(0, s - edge) * 0.028) + layout.land(p.x, p.z) }; });
}
/**
 * Hochbahn und Bahndamm entlang einer Trasse: bis `stop` Meter Tragwerk auf Rahmen, danach Damm.
 * from = Beginn des sichtbaren Tragwerks, steel = Farbe, concrete = glatter Betonträger statt Stahl.
 */
export function viaduct(k, d, deck, layout, line, { from = 0, stop, steel, concrete = false, posts = 5.05, upTo = 1e9 }) {
  const HALF = 4.1, side = (p, o, y) => [p.x + p.n.x * o, y, p.z + p.n.z * o], fx = concrete ? FX.stone : FX.metal;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], elevated = a.s < stop, w = elevated ? HALF : 4.4; if (a.s > upTo) break;
    deck.set('#8b8177', SURF.ballast); for (const o of [-2, 2]) { const v = (p, t) => { deck.h = () => p.y; return deck.vert(p.x + p.n.x * (o + t), p.z + p.n.z * (o + t), 0, t, p.s, 0, 0); }; deck.quad(v(a, -2.1), v(b, -2.1), v(b, 2.1), v(a, 2.1)); }
    if (elevated && a.s >= from) {
      for (const s of [1, -1]) { k.use(steel, fx).beam(side(a, s * w, a.y - 0.35), side(b, s * w, b.y - 0.35), 0.4, concrete ? 1.1 : 1.5); d.use(concrete ? '#7d878b' : '#3f5a50', FX.metal).beam(side(a, s * w, a.y + 1.15), side(b, s * w, b.y + 1.15), 0.08).beam(side(a, s * w, a.y + 0.2), side(a, s * w, a.y + 1.15), 0.08); }
      k.use(concrete ? steel : '#4b5553').face([side(a, -w, a.y - 0.5), side(b, -w, b.y - 0.5), side(b, w, b.y - 0.5), side(a, w, a.y - 0.5)]);
    } else if (!elevated) {
      k.use('#76934e'); for (const s of [1, -1]) { const f = [side(a, s * w, a.y - 0.05), side(b, s * w, b.y - 0.05), side(b, s * (w + 2.2 + b.y * 0.5), layout.land(b.x, b.z) - 0.6), side(a, s * (w + 2.2 + a.y * 0.5), layout.land(a.x, a.z) - 0.6)]; k.face(s > 0 ? f.reverse() : f); }
    }
  }
  // Rahmen mit Streben, Füße auf den Gehsteigen
  let last = -99; for (const p of line) {
    if (p.s < from || p.s > Math.min(stop, upTo) || p.s - last < (concrete ? 16 : 11.5)) continue; last = p.s; const y = p.y - 1.1, base = layout.land(p.x, p.z);
    for (const s of [1, -1]) { k.use(steel, fx).beam(side(p, s * posts, base - 0.3), side(p, s * posts, y), concrete ? 0.8 : 0.42); if (concrete) continue; k.beam(side(p, s * posts, y - 1.9), side(p, s * (posts - 2.1), y), 0.24); k.use('#b9ad97', FX.stone).push(p.x + p.n.x * s * posts, base, p.z + p.n.z * s * posts).box(0, 0, 0, 0.95, 0.7, 0.95).pop(); }
    k.use(steel, fx).beam(side(p, -posts - 0.2, y), side(p, posts + 0.2, y), concrete ? 0.9 : 0.4, concrete ? 0.8 : 0.55);
  }
}
/** Trasse der Fernbahn: aus der Halle in die Josefigasse, dann über den Stadtrand hinaus zum Horizont. */
export function railRoute(layout) {
  const block = layout.plan.blocks.find((b) => b.kind === 'station'), q = block.corners, a = layout.node(9, 2), b = layout.node(10, 2), out = unit(sub(b, a)), hall = quadPoint(q, 0.18, 0.74), exit = quadPoint(q, 0.74, 0.745);
  const pts = curve([hall, exit, along(a, out, 9), along(a, out, 22), b, along(b, out, 46)]), base = Math.atan2(out.z, out.x); let p = pts.at(-1);
  for (let t = 0; t < 2400; t += 24) { const ang = base - 0.35 * Math.min(1, t / 700) + 0.12 * Math.sin(t * 0.004); p = { x: p.x + Math.cos(ang) * 24, z: p.z + Math.sin(ang) * 24 }; pts.push(p); }
  const near = pts.reduce((best, o, i) => (dist(o, b) < dist(pts[best], b) ? i : best), 0), first = trace(layout, pts, 0), line = trace(layout, pts, first[near].s);
  line.edge = first[near].s; line.hall = dist(hall, exit); return line;
}

/** Gleisachse im Abstand o von der Trassenmitte. */
export const track = (line, o) => line.map((p) => ({ x: p.x + p.n.x * o, y: p.y + 0.05, z: p.z + p.n.z * o }));

export function buildStation(x, block, line) {
  const { g, k, d, layout, rng, props } = x, q = block.corners, ry = turnOf(q), P = (u, v) => quadPoint(q, u, v), W = dist(q[0], q[1]);
  // Vorplatz im Norden: Busbahnhof und Grün
  const green = rounded(q, 0.24, 0.2, 0.72, 0.33, 2); g.set('#b5b0a4', SURF.square).poly(q, LIFT, { holes: [green], frame: { x: q[0].x, z: q[0].z, ux: Math.cos(ry), uz: -Math.sin(ry) } }); g.set('#7a9a4e', SURF.grass).poly(green, LIFT + 0.16); g.set('#d0cabd', SURF.kerb).curb([...green, green[0]].reverse(), LIFT + 0.16, 0.2);
  // ── Unterbau und Halle ──
  const c = P(0.5, 0.74), len = W * 0.5, wide = 26, hx = -W * 0.03, arcs = 7;
  for (let a = -W * 0.5; a <= W * 0.42; a += 4) for (let b = -13; b <= 13; b += 4) layout.claim(c.x + Math.cos(ry) * a + Math.sin(ry) * b, c.z - Math.sin(ry) * a + Math.cos(ry) * b, 3);
  k.push(c.x, LIFT, c.z, ry); d.push(c.x, LIFT, c.z, ry);
  for (const s of [1, -1]) for (let i = 0; i < arcs; i++) { const w = len / arcs, px = hx - len / 2 + (i + 0.5) * w; k.push(px, 0, (s * wide) / 2, s > 0 ? 0 : Math.PI); k.use('#c79a72', FX.brick).archWall(0, 0, 0, w, DECK, 0.7, w * 0.62, 4.6, { seg: 6, back: false, top: false }); k.use('#2d3236', FX.window, 1, (i * 0.21) % 0.6).face([[-w * 0.33, 0, -0.5], [w * 0.33, 0, -0.5], [w * 0.33, 4.7, -0.5], [-w * 0.33, 4.7, -0.5]]); k.use('#e9dcc2').box(0, 3.3, -0.4, w * 0.64, 0.12, 0.2); k.pop(); }
  k.use('#a7a196', FX.stone).box(hx, DECK - 0.5, 0, len, 0.7, wide + 0.8, { bottom: true }); k.use('#c79a72', FX.brick).push(hx + len / 2, 0, 0, Math.PI / 2).box(0, 0, 0, wide, DECK, 0.5).pop();
  // Bahnsteige neben den zwei Gleisen
  for (const z of [-7.3, 7.3]) { k.use('#cfc9bc', FX.stone).box(hx, DECK + 0.2, z, len, 0.75, 5.8); k.use('#f1ece0').box(hx, DECK + 0.95, z > 0 ? 4.7 : -4.7, len, 0.02, 0.18); for (let i = 0; i < 4; i++) d.use('#a5703f', FX.wood).box(hx - len * 0.36 + i * len * 0.24, DECK + 1.35, z, 2, 0.08, 0.5, { bottom: true }).use('#3f4a4d', FX.metal).box(hx - len * 0.36 + i * len * 0.24, DECK + 0.95, z, 0.1, 0.42, 0.4); }
  // Eiserne Bogenbinder und Glasdach
  const seg = 14, ribs = 8, rad = 12.7, rise = 15.2, base = DECK + 0.4, arc = (t, e = 0) => { const a = Math.PI * t; return [Math.cos(a) * (rad + e), base + 2.2 + Math.sin(a) * (rise - 2.2 + e)]; }, shell = [];
  for (let r = 0; r <= ribs; r++) { const px = hx - len / 2 + (r / ribs) * len, bold = r === 0 || r === ribs; k.use(bold ? '#4f7466' : '#5d8375', FX.metal); for (let i = 0; i < seg; i++) { const [z0, y0] = arc(i / seg), [z1, y1] = arc((i + 1) / seg); k.beam([px, y0, z0], [px, y1, z1], bold ? 0.6 : 0.3, bold ? 0.75 : 0.4); } for (const s of [1, -1]) k.box(px, base - 0.4, s * rad, bold ? 0.7 : 0.4, 2.8, 0.5); }
  for (let i = 1; i < seg; i += 1) { const [z, y] = arc(i / seg); d.use('#5d8375', FX.metal).beam([hx - len / 2, y, z], [hx + len / 2, y, z], i % 2 ? 0.1 : 0.2); }
  x.glass.push(c.x, LIFT, c.z, ry); x.glass.use('#bcd3da'); for (let r = 0; r < ribs; r++) for (let i = 0; i < seg; i++) { const x0 = hx - len / 2 + (r / ribs) * len, x1 = x0 + len / ribs, [z0, y0] = arc(i / seg, 0.12), [z1, y1] = arc((i + 1) / seg, 0.12); if (i === seg / 2 - 1 || i === seg / 2) { shell.push([x0, x1, z0, y0, z1, y1]); continue; } x.glass.face([[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]].reverse()); }
  for (const px of [hx - len / 2, hx + len / 2]) for (let i = 1; i < seg - 1; i++) { const [z0, y0] = arc(i / seg), [z1, y1] = arc((i + 1) / seg), low = base + 7.2; if (Math.min(y0, y1) > low) x.glass.face([[px, low, z0], [px, low, z1], [px, y1, z1], [px, y0, z0]]); } x.glass.pop();
  // Firstlaterne
  k.use('#5a6a66', FX.metal); for (const [x0, x1, z0, y0, z1, y1] of shell) k.face([[x0, y0 + 0.9, z0], [x1, y0 + 0.9, z0], [x1, y1 + 0.9, z1], [x0, y1 + 0.9, z1]]); for (const s of [1, -1]) { const [z, y] = arc(0.5 - s / seg, 0.12); k.use('#33434f', FX.window, 1, 0.3).face((s > 0 ? [[hx - len / 2, y, z], [hx + len / 2, y, z], [hx + len / 2, y + 0.9, z], [hx - len / 2, y + 0.9, z]] : [[hx + len / 2, y, z], [hx - len / 2, y, z], [hx - len / 2, y + 0.9, z], [hx + len / 2, y + 0.9, z]])); }
  // ── Empfangsgebäude ──
  const bx = hx - len / 2 - 6.2, bw = 11.4, bl = 28; k.use('#e2cfa6').box(bx, 0, 0, bw, 14, bl).use('#d2c2a2', FX.stone).box(bx, 0, 0, bw + 0.5, 1.2, bl + 0.5).use('#f1e6cf').box(bx, 6.2, 0, bw + 0.5, 0.4, bl + 0.5, { bottom: true }).box(bx, 13.8, 0, bw + 1.1, 0.55, bl + 1.1, { bottom: true });
  k.use('#6fae9a', FX.slate); for (const s of [1, -1]) k.push(bx, 14.3, s * 9.9, Math.PI / 2).hip(0, 0, 0, 8, 4.4, bw, 3, 0.3).pop();
  k.push(bx, 0, 0, -Math.PI / 2); k.windows(-bl / 2 + 1, -6, 7.4, bw / 2, 4, 1.4, 3.6, { arched: true }); k.windows(6, bl / 2 - 1, 7.4, bw / 2, 4, 1.4, 3.6, { arched: true }); k.windows(-bl / 2 + 1, -6, 2, bw / 2, 4, 1.5, 2.8); k.windows(6, bl / 2 - 1, 2, bw / 2, 4, 1.5, 2.8);
  // Mittelrisalit mit großem Bogenfenster
  k.use('#ead9b4').box(0, 0, bw / 2 + 0.8, 11.4, 16.4, 1.8); k.use('#c9b896', FX.stone).push(0, 0, bw / 2 + 1.75).archWall(0, 0, 0, 10, 13.4, 0.5, 7.4, 12, { seg: 12, back: false }).pop(); k.use('#4a6070', FX.window, 1, 0.12).face([[-3.7, 3.6, bw / 2 + 1.74], [3.7, 3.6, bw / 2 + 1.74], [3.7, 8.4, bw / 2 + 1.74], [2.6, 10.9, bw / 2 + 1.74], [0, 12, bw / 2 + 1.74], [-2.6, 10.9, bw / 2 + 1.74], [-3.7, 8.4, bw / 2 + 1.74]]);
  k.use('#f1e6cf'); for (const m of [-2.2, -0.75, 0.75, 2.2]) k.box(m, 0, bw / 2 + 1.8, 0.2, 11, 0.16); for (const y of [3.5, 6, 8.4]) k.box(0, y, bw / 2 + 1.8, 7.4, 0.24, 0.18, { bottom: true }); k.use('#5b4030', FX.wood); for (const m of [-1.5, 0, 1.5]) k.box(m, 0.1, bw / 2 + 1.72, 1.2, 2.9, 0.12); k.use('#f1e6cf').box(0, 16.2, bw / 2 + 0.8, 12.4, 0.5, 2.6, { bottom: true });
  k.use('#ffe7b8', FX.lamp, 0.6).push(0, 14.8, bw / 2 + 1.72, 0, 1, Math.PI / 2).cyl(0, 0, 0, 0.95, 0.95, 0.12, 16).pop(); k.pop();
  k.use('#4d565f', FX.slate).push(bx, 16.7, 0, Math.PI / 2).hip(0, 0, 0, 12, 3.6, bw + 1, 6, 0.4).pop();
  // Uhrturm an der Nordecke
  const tz = -bl / 2 + 2.6; k.use('#e2cfa6').box(bx - 1.6, 0, tz, 6, 25, 6); for (const y of [13.9, 20.2, 24.8]) k.use('#f1e6cf').box(bx - 1.6, y, tz, 6.9, 0.45, 6.9, { bottom: true }); for (let f = 0; f < 4; f++) { k.push(bx - 1.6, 0, tz, (f * Math.PI) / 2); k.use('#fff3d8', FX.lamp, 0.9).push(0, 22.6, 3, 0, 1, Math.PI / 2).cyl(0, 0, 0, 1.75, 1.75, 0.1, 18).pop(); k.use('#23262a').beam([0, 22.6, 3.16], [0.75, 23.1, 3.16], 0.18, 0.05).beam([0, 22.6, 3.16], [-0.25, 24, 3.16], 0.13, 0.05); k.windows(-1.4, 1.4, 15.6, 3, 2, 0.8, 3.4, { arched: true, sill: false }); k.pop(); }
  k.use('#6fae9a', FX.slate).lathe(bx - 1.6, tz, [[4.4, 25.2], [3.6, 26.4], [1.7, 29], [1.5, 30.6], [1.9, 31], [0.1, 35]], 4, { smooth: false, start: Math.PI / 4 }).use('#e8b83a', FX.metal).beam([bx - 1.6, 34.8, tz], [bx - 1.6, 37, tz], 0.12); k.pop(); d.pop();
  // ── Hochbahn ──
  const deck = new Ground(() => 0), stop = line.edge + 34, side = (p, o, y) => [p.x + p.n.x * o, y, p.z + p.n.z * o]; viaduct(k, d, deck, layout, line, { from: line.hall, stop, steel: '#54786b', upTo: 1700 });
  let last = -99; for (const p of line) { if (p.s < stop + 8 || p.s > 1100 || p.s - last < 46) continue; last = p.s; d.use('#6d767b', FX.metal).beam(side(p, 5, layout.land(p.x, p.z)), side(p, 5, p.y + 6.6), 0.2).beam(side(p, 5, p.y + 6), side(p, -3, p.y + 6), 0.12); }
  train(k, track(line, -2), 2, 4, 19, '#b8322a', '#f1ece0'); train(k, track(line, 2), 260, 7, 21, '#e8e6e0', '#b8322a');
  // Buslinien, Radständer, Bäume
  const bus = (u, v, c) => { const p = P(u, v); layout.claim(p.x, p.z, 5); k.at(p.x, LIFT, p.z, ry, () => { k.use('#1d1f22'); for (const a of [-3.6, 3.4]) for (const s of [1, -1]) k.push(a, 0.48, s * 1.2, 0, 1, (s * Math.PI) / 2).cyl(0, -0.2, 0, 0.48, 0.48, 0.2, 8).pop(); k.use(c).box(0, 0.35, 0, 12, 2.7, 2.5).use('#d9dcde').box(0, 3.05, 0, 11.4, 0.18, 2.2); k.use('#2b3740', FX.glass, 1, 0.8).box(0, 1.35, 0, 12.05, 1.15, 2.54, { top: false }); k.use('#ffb03a', FX.lamp).box(6.04, 2.65, 0, 0.03, 0.28, 1.5); }); };
  bus(0.34, 0.12, '#c8402f'); bus(0.56, 0.12, '#c8402f'); bus(0.76, 0.12, '#e8e6e0');
  for (const u of [0.28, 0.4, 0.52, 0.66]) tree(x, 'linde', P(u, 0.265), 0.85, 1.6); for (const u of [0.05, 0.14]) tree(x, 'kastanie', P(u, 0.12), 0.75, 1.5);
  parkingRow(x, P(0.8, 0.22), P(0.98, 0.22), 5, 0.8, 0.1); for (let i = 0; i < 9; i++) put(x, 'rad', P(0.24 + i * 0.01, 0.385), ry + Math.PI / 2, rng.pick(['#c94f3d', '#2f5f8f', '#3a3f45', '#e0b040']), 0.2); for (const [u, v] of [[0.05, 0.05], [0.25, 0.17], [0.48, 0.17], [0.72, 0.17], [0.96, 0.05]]) { const p = P(u, v); props.add('leuchte', p.x, LIFT, p.z, ry); }
  return deck;
}

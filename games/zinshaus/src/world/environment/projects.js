/**
 * Stadtprojekte im Raum: Baustelle und fertiges Werk für S-Bahn, Uferpromenade, Stadtpark, Campus, autofreie Altstadt,
 * Müllverbrennung und Seilbahn. Körper entstehen erst, wenn ein Projekt sie braucht; Bäume und Laternen liegen als
 * markierte Einträge in der Streuung bereit und werden nur ein- oder ausgeblendet.
 */
import * as THREE from 'three';
import { quadPoint } from '../../sim/cityplan.js';
import { SURF } from './materials.js';
import { Kit, FX, TAU } from './kit.js';
import { Ground } from './ground.js';
import { LIFT, along, dist, mix, sub, unit } from './layout.js';
import { turnOf, tree, put, rounded, uv } from './blocks.js';
import { curve, trace, viaduct, train, track, DECK } from './station.js';
import { quayPoint, WALL, LEDGE } from './river.js';
import { HILL } from './countryside.js';
import { orchard } from './outskirts.js';

const STEPS = 6; // so viele sichtbare Bauabschnitte

// ── Baustellenteile ──
function fence(k, pts) { for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], L = dist(a, b), n = Math.max(1, Math.round(L / 2.6)), ry = Math.atan2(-(b.z - a.z), b.x - a.x); for (let t = 0; t < n; t++) { if (i === 0 && Math.abs(t - n / 2) < 2) continue; const p = mix(a, b, (t + 0.5) / n); k.at(p.x, LIFT, p.z, ry, () => k.use(t % 5 === 2 ? '#c8402f' : '#e9e6dc').box(0, 0, 0, (L / n) * 0.98, 2, 0.08).use('#8a8f92', FX.metal).box(L / n / 2, 0, 0, 0.09, 2.15, 0.12)); } } }
function digger(k, p, ry, y = LIFT) { k.at(p.x, y, p.z, ry, () => { k.use('#2a2c2e').box(0, 0, 1, 3.4, 0.8, 0.6).box(0, 0, -1, 3.4, 0.8, 0.6).use('#e8a82a').box(-0.3, 0.8, 0, 2.9, 1.1, 2.2).use('#2b3740', FX.glass).box(0.5, 1.9, 0.5, 1.2, 1.1, 1).use('#e8a82a').beam([1, 1.6, -0.4], [3.4, 3.8, -0.4], 0.42).beam([3.4, 3.8, -0.4], [5.0, 1.6, -0.4], 0.32).use('#4a4f52', FX.metal).box(5.0, 0.8, -0.4, 0.8, 0.9, 1.1); }); }
function heap(k, p, r, tone = '#9a7f5a') { k.use(tone).lathe(p.x, p.z, [[r, LIFT - 0.1], [r * 0.72, LIFT + r * 0.32], [r * 0.3, LIFT + r * 0.52], [0, LIFT + r * 0.56]], 9); }
function hut(k, p, ry, tall = 1) { k.at(p.x, LIFT, p.z, ry, () => { for (let i = 0; i < tall; i++) { k.use(i ? '#e9e6dc' : '#3f6f9a').box(0, i * 2.7, 0, 6, 2.6, 2.5); k.windows(-2.6, 1.2, i * 2.7 + 1, 1.25, 2, 1, 1, { sill: false }); } }); }
function mast(k, p, h) { k.at(p.x, LIFT, p.z, 0, () => { k.use('#b9b2a4', FX.stone).box(0, 0, 0, 4.4, 0.9, 4.4).use('#e8b030', FX.metal); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box(a * 0.8, 0.9, b * 0.8, 0.2, h - 0.9, 0.2); const n = Math.round(h / 3); for (let i = 0; i < n; i++) { const y0 = 0.9 + (i / n) * (h - 0.9), y1 = 0.9 + ((i + 1) / n) * (h - 0.9), s = i % 2 ? 1 : -1; k.beam([-0.8 * s, y0, 0.8], [0.8 * s, y1, 0.8], 0.1).beam([-0.8 * s, y0, -0.8], [0.8 * s, y1, -0.8], 0.1).beam([0.8, y0, -0.8 * s], [0.8, y1, 0.8 * s], 0.1).beam([-0.8, y0, -0.8 * s], [-0.8, y1, 0.8 * s], 0.1); } }); }
/** Ausleger des Turmkrans, dreht sich um den Mast. */
function jib(reach) { const k = new Kit(), c = '#e8b030'; k.use(c, FX.metal).box(0, 0, 0, 2, 1.2, 2).beam([-9, 1, -0.7], [reach, 1, -0.7], 0.2).beam([-9, 1, 0.7], [reach, 1, 0.7], 0.2).beam([-9, 1.1, 0], [reach - 2, 2.3, 0], 0.2).beam([0, 1, 0], [0, 7, 0], 0.4).beam([0, 7, 0], [reach * 0.7, 2.2, 0], 0.09).beam([0, 7, 0], [-8, 1.2, 0], 0.09); for (let i = 0; i < reach / 2.2; i++) k.beam([i * 2.2, 1, i % 2 ? 0.7 : -0.7], [i * 2.2 + 1.1, 2.2, 0], 0.08).beam([i * 2.2 + 1.1, 2.2, 0], [i * 2.2 + 2.2, 1, i % 2 ? -0.7 : 0.7], 0.08); k.use('#8a8f92', FX.stone).box(-8, -0.6, 0, 2.4, 2.4, 1.8).use('#e9e6dc').box(1.4, -1.3, 1.1, 1.3, 1.6, 1.2).use('#33383b').beam([reach * 0.62, 1, 0], [reach * 0.62, -9, 0], 0.07).box(reach * 0.62, -10.2, 0, 2.6, 1, 1.4); return k.build(); }
/** Rohbau aus Decken und Stützen; share 0..1 = Anteil der fertigen Geschoße. */
function shell(k, x, z, w, d, floors, h, share) { const n = Math.max(0, Math.round(floors * share)); k.use('#b8b4aa', FX.stone).box(x, 0, z, w, 0.4, d); for (let f = 0; f < n; f++) { const y = 0.4 + f * h; for (let a = 0; a <= Math.round(w / 6); a++) for (let b = 0; b <= Math.round(d / 6); b++) k.use('#a8a398', FX.stone).box(x - w / 2 + 0.4 + (a / Math.round(w / 6)) * (w - 0.8), y, z - d / 2 + 0.4 + (b / Math.round(d / 6)) * (d - 0.8), 0.45, h - 0.3, 0.45, { top: false }); k.use('#c4c0b6', FX.stone).box(x, y + h - 0.3, z, w, 0.3, d, { bottom: true }); if (f < n - 1) k.use('#c98f5f', FX.brick).box(x, y, z, w - 1.4, h - 0.3, d - 1.4, { top: false }); } if (n) { k.use('#8d9396', FX.metal); for (let f = 0; f <= n; f++) k.box(x, 0.4 + f * h, z + d / 2 + 1, w, 0.1, 1.1, { bottom: true }); for (let a = 0; a <= Math.round(w / 3); a++) k.box(x - w / 2 + a * (w / Math.round(w / 3)), 0, z + d / 2 + 1.5, 0.09, n * h + 1.4, 0.09); } }
/** Bautafel, solange nur geredet wird. */
function board(k, p, ry, y = LIFT) { k.at(p.x, y, p.z, ry, () => { k.use('#8a6a48', FX.wood).box(-2, 0, 0, 0.2, 4.4, 0.2).box(2, 0, 0, 0.2, 4.4, 0.2).use('#f4f1e8').box(0, 1.6, 0.12, 5, 2.9, 0.12, { bottom: true }); k.use('#2f5f7f').box(0, 3.8, 0.2, 4.6, 0.5, 0.04).use('#9fc3d6').box(-0.7, 2.0, 0.2, 3, 1.6, 0.04).use('#6d8a49').box(-0.7, 1.9, 0.22, 3, 0.4, 0.04).use('#d8a24a').box(-0.9, 2.2, 0.23, 1.2, 1.0, 0.04); k.use('#8a8f92'); for (let i = 0; i < 4; i++) k.box(1.7, 2.1 + i * 0.4, 0.2, 1, 0.16, 0.04); }); }
/** Glasbau mit Fensterbändern: Körper um (x, z), Unterkante 0. */
function pavilion(k, x, z, w, d, floors, h, tone, roof = '#7f9a5c') { k.use(tone).box(x, 0, z, w - 0.5, floors * h, d - 0.5, { top: false }); for (let f = 0; f <= floors; f++) k.use('#eceae2').box(x, f * h - (f ? 0.22 : 0), z, w + 0.5, 0.44, d + 0.5, { bottom: f > 0 }); k.use(roof, roof === '#7f9a5c' ? FX.leaf : 0, 1, 0.5).box(x, floors * h + 0.2, z, w - 0.8, 0.14, d - 0.8); for (const [W, D, ry] of [[w, d, 0], [w, d, Math.PI], [d, w, Math.PI / 2], [d, w, -Math.PI / 2]]) k.at(x, 0, z, ry, () => { const n = Math.round(W / 2.4); for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const a = -W / 2 + 0.25 + (i / n) * (W - 0.5), b = a + (W - 0.5) / n - 0.16; k.use('#4d6b7c', FX.window, 1, (i * 0.137 + f * 0.31 + W * 0.07) % 1).face([[a, f * h + 0.5, D / 2 - 0.2], [b, f * h + 0.5, D / 2 - 0.2], [b, (f + 1) * h - 0.3, D / 2 - 0.2], [a, (f + 1) * h - 0.3, D / 2 - 0.2]]); } }); }

export function createProjects(x, mats, { rail, fair, glow }) {
  const { layout, scatter, rng } = x, { plan } = layout, H = plan.heightAt, group = new THREE.Group(), states = {}, moving = new Set(); group.name = 'stadtprojekte';
  const block = (id) => plan.blocks.find((b) => b.id === id);
  /** Markiert alles, was in fn aufgestellt wird. */
  const tagged = (tag, fn) => { scatter.tag = tag; fn(); scatter.tag = ''; };
  /** Rechteckiges Baufeld: lokale Meter (a nach Osten, b nach Süden) → Weltpunkt. */
  const field = (c, ry) => { const ux = { x: Math.cos(ry), z: -Math.sin(ry) }, uz = { x: Math.sin(ry), z: Math.cos(ry) }; return (a, b) => along(along(c, ux, a), uz, b); };
  const rect = (F, w, d) => [F(-w / 2, -d / 2), F(w / 2, -d / 2), F(w / 2, d / 2), F(-w / 2, d / 2)];
  const spin = (geometry, p, y, speed, start) => ({ geometry, p, y, speed, start });
  const parkQuad = fair.south, defs = {};

  // ── S-Bahn: Hochbahnhof über dem Busbahnhof, Trasse über der Ostbahngasse, draußen Anschluss an die Fernbahn ──
  defs.sbahn = (() => {
    const q = block('B8_1').corners, P = (u, v) => quadPoint(q, u, v), a = layout.node(9, 1), b = layout.node(10, 1), out = unit(sub(b, a)), join = rail.findIndex((p) => p.s > rail.edge + 230), J = rail[join], west = P(0.2, 0.1), east = P(0.93, 0.095);
    const pts = curve([west, east, along(a, out, 12), along(a, out, 26), b, along(b, out, 50), along(along({ x: J.x, z: J.z }, J.n, -26), unit(sub(rail[join - 4], J)), 60), along({ x: J.x, z: J.z }, J.n, -7)]);
    const near = pts.reduce((best, o, i) => (dist(o, b) < dist(pts[best], b) ? i : best), 0), first = trace(layout, pts, 0), line = trace(layout, pts, first[near].s), edge = first[near].s, L = dist(west, east), ry = Math.atan2(-(east.z - west.z), east.x - west.x), c = mix(west, east, 0.5);
    for (const p of line) if (layout.outside(p.x, p.z) > 0 && p.s % 12 < 7) x.layout.keep.push({ x: p.x, z: p.z, r: 9 });
    const sign = P(0.5, 0.36);
    return {
      line, sign: () => [sign, turnOf(q)],
      lights: [{ x: c.x, z: c.z, r: 26, power: 0.55, color: '210,230,255' }],
      build(m, share) {
        const { k, d, deck } = m, full = share >= 1, reach = full ? 1e9 : Math.max(0, (share - 0.35) / 0.6) * (edge + 60);
        if (full) viaduct(k, d, deck, layout, line, { from: 0, stop: edge + 34, steel: '#c9ccca', concrete: true });
        else { const posts = line.filter((p) => p.s < edge && p.s / edge < share * 1.9); viaduct(k, d, deck, layout, line, { from: 0, stop: edge + 34, steel: '#c9ccca', concrete: true, upTo: reach }); let last = -99; for (const p of posts) { if (p.s < reach || p.s - last < 16) continue; last = p.s; for (const s of [1, -1]) k.use('#b9bcba', FX.stone).beam([p.x + p.n.x * 5.05 * s, -0.3, p.z + p.n.z * 5.05 * s], [p.x + p.n.x * 5.05 * s, p.y - 1.1, p.z + p.n.z * 5.05 * s], 0.8); } }
        k.push(c.x, 0, c.z, ry); d.push(c.x, 0, c.z, ry); const y = DECK + 0.3;
        if (share > 0.6) for (const s of [1, -1]) k.use('#d3d3cc', FX.stone).box(0, y - 0.6, s * 5.9, L - 6, 1.6, 3.4, { bottom: true }).use('#f4f1e8').box(0, y + 1, s * 4.45, L - 6, 0.02, 0.2);
        if (full) {
          // Geschwungenes Dach, Stiegen, Aufzug, Stele
          for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const u0 = i / 6, u1 = (i + 1) / 6, R = (u) => [s * (8.2 - u * 7.0), y + 3.5 + Math.sin(u * 2.2) * 1.8]; const [z0, y0] = R(u0), [z1, y1] = R(u1), f = [[-L / 2 + 2, y0, z0], [L / 2 - 2, y0, z0], [L / 2 - 2, y1, z1], [-L / 2 + 2, y1, z1]]; k.use(i < 4 ? '#f1f1ec' : '#4d6b7c', i < 4 ? 0 : FX.glass).face(s > 0 ? f : [...f].reverse()); k.use('#dfe2e0').face(s > 0 ? [...f].reverse() : f); }
          for (let i = 0; i <= 6; i++) for (const s of [1, -1]) k.use('#7d878b', FX.metal).beam([-L / 2 + 3 + (i / 6) * (L - 6), y + 1, s * 7], [-L / 2 + 3 + (i / 6) * (L - 6), y + 4.3, s * 6.6], 0.2);
          for (const s of [1, -1]) { for (let i = 0; i < 16; i++) k.use('#c4c4bc', FX.stone).box(-L / 2 - 1.5 + i * 0.62 - 6, 0, s * 6.2, 0.62, LIFT + (i + 1) * 0.45, 2.2); k.use('#2f6fa8').box(L / 2 - 6, 0, s * 9, 3, y + 5.4, 2.8).use('#4d6b7c', FX.window, 1, 0.1).box(L / 2 - 6, 0.6, s * 9, 2.4, y + 4, 2.95, { top: false }); k.use('#fff6e0', FX.lamp).box(0, y + 4.9, s * 5.6, L - 12, 0.1, 0.3, { bottom: true }); }
          k.use('#e9e6dc').box(-L / 2 - 9, 0, 5.4, 0.4, 7.4, 2.4).use('#2f6fa8', FX.lamp, 0.5).box(-L / 2 - 9, 5, 5.4, 0.5, 2, 2);
        } else if (share > 0.15) k.use('#e8b030', FX.metal).box(-L * 0.3, 0, 7.6, 0.4, 8, 0.4).box(L * 0.1, 0, 7.6, 0.4, 8, 0.4).box(-L * 0.1, 7.8, 7.6, L * 0.4 + 0.4, 0.4, 0.4);
        k.pop(); d.pop();
        if (full) train(k, track(line, -2), 9, 4, 18, '#f1f1ec', '#2f6fa8'); else { fence(k, [P(0.18, 0.02), P(0.98, 0.02), P(0.98, 0.19), P(0.18, 0.19)]); digger(k, P(0.3, 0.15), 0.4); hut(k, P(0.88, 0.05), ry, 2); mast(k, P(0.6, 0.17), 30); m.spin.push(spin(jib(26), P(0.6, 0.17), 30, 0.16, 1)); }
      },
    };
  })();

  // ── Uferpromenade: breites Holzdeck am Wasser zwischen den Brücken, mit Lichtern, Bäumen und Pavillon ──
  defs.promenade = (() => {
    const P = (u, off) => quayPoint(layout, 0, u, off), y = LEDGE.y + 0.3, runs = [[6.12, 7.88], [8.13, 8.98]], w = 11.5, outer = (u) => WALL + w + Math.sin(u * 7.5) * 1.6, face = (u) => { const a = P(u, WALL), b = P(u + 0.02, WALL); return Math.atan2(-(b.z - a.z), b.x - a.x); };
    return {
      sign: () => [P(7.5, 6.4), 0], lights: runs.flatMap(([a, b]) => Array.from({ length: Math.round((b - a) * 7) }, (_, i) => ({ ...P(a + (i + 0.5) / 7, WALL + 6), r: 12, power: 0.16 }))),
      plant() {
        for (const [a, b] of runs) for (let i = 0, n = Math.round((b - a) * 7); i < n; i++) { const u = a + ((i + 0.5) / n) * (b - a), p = P(u, outer(u) - 0.8), t = P(u + 0.05, WALL + 3), s = P(u + 0.02, outer(u) - 2.4); x.props.add('laterne', p.x, y, p.z, face(u), undefined, 0.8); if (i % 2) x.trees.add('birke', t.x, y + 0.5, t.z, 0.62, 1); else x.props.add('kuebel', t.x, y, t.z, 0, '#ffffff', 1.3); x.props.add('bank', s.x, y, s.z, face(u)); }
        for (let i = 0; i < 8; i++) { const p = P(7.2 + (i % 4) * 0.055, WALL + 5 + (i > 3 ? 3.4 : 0)); x.props.add('cafe', p.x, y, p.z, rng() * 6, i % 2 ? '#2f7f8f' : '#e8b030'); }
      },
      build(m, share) {
        const { k, d, g } = m; g.h = () => 0;
        for (const [a, b] of runs) {
          const n = Math.round((b - a) * 16), end = a + (b - a) * Math.max(0, (share - 0.25) / 0.75), at = (i) => a + ((b - a) * i) / n; g.set('#a98a62', SURF.deck);
          for (let i = 0; i < n; i++) {
            const u = at(i), v = at(i + 1), p = P(u, outer(u)), r = P(v, outer(v)), s = i * 4.6, e = (i + 1) * 4.6; if (i % 2 === 0 && u < a + (b - a) * share * 2.2) for (const o of [2.5, 7, outer(u) - WALL - 0.6]) { const c = P(u, WALL + o); k.use('#5d4a3a', FX.wood).cyl(c.x, -8, c.z, 0.28, 0.28, 8 + y - 0.3, 6, { cap: false }); }
            if (v > end + 1e-6) continue;
            g.quad(...[[u, WALL - 0.05, 0, s], [v, WALL - 0.05, 0, e], [v, outer(v), outer(v) - WALL, e], [u, outer(u), outer(u) - WALL, s]].map(([uu, off, la, lb]) => { const c = P(uu, off); return g.vert(c.x, c.z, y, lb, la); }));
            k.use('#6d5640', FX.wood).face([[p.x, y - 0.5, p.z], [r.x, y - 0.5, r.z], [r.x, y, r.z], [p.x, y, p.z]]); if (share >= 1) { d.use('#e9e4d8', FX.metal).beam([p.x, y + 1.05, p.z], [r.x, y + 1.05, r.z], 0.09).beam([p.x, y + 0.6, p.z], [r.x, y + 0.6, r.z], 0.05).beam([p.x, y, p.z], [p.x, y + 1.05, p.z], 0.08); d.use('#ffd9a0', FX.lamp).beam([p.x, y - 0.12, p.z + 0.06], [r.x, y - 0.12, r.z + 0.06], 0.08); }
          }
        }
        if (share >= 1) { const c = P(6.62, WALL + 6), ry = face(6.62); k.at(c.x, y, c.z, ry, () => { k.use('#e9e4d8').box(0, 0, 0, 13, 0.25, 7); for (const a of [-5.6, -1.9, 1.9, 5.6]) for (const b of [-2.8, 2.8]) k.use('#a5703f', FX.wood).box(a, 0.25, b, 0.24, 3.2, 0.24); k.use('#4d6b7c', FX.window, 1, 0.08).box(-1.5, 0.25, -0.6, 7.6, 2.7, 3.6).use('#7f9a5c', FX.leaf, 1, 0.4).box(0, 3.75, 0, 14, 0.2, 8).use('#e9e4d8').box(0, 3.4, 0, 14.4, 0.36, 8.4, { bottom: true }); }); for (let i = 0; i < 40; i++) { const u = 7.1 + (i / 40) * 0.75, p = P(u, WALL + 9.4); d.use(['#ffd27a', '#ffb35c', '#fff0c0'][i % 3], FX.bulbs, 1, (i % 5) / 5).box(p.x, y + 3.7 - Math.abs(Math.sin((i / 8) * Math.PI)) * 0.7, p.z, 0.2, 0.2, 0.2); } }
        else { const p = P(7.45, WALL + 19), ry = face(7.45); k.at(p.x, layout.river, p.z, ry, () => { k.use('#4d5861').box(0, -0.5, 0, 26, 1.9, 11).use('#e8b030', FX.metal).box(-6, 1.4, 0, 5, 3.4, 4.4).use('#2b3740', FX.glass).box(-4.6, 2.6, 0, 2.4, 1.6, 3.8).use('#e8b030', FX.metal).beam([-5, 4.6, 1], [9, 19, 0], 0.5).beam([-5, 4.6, -1], [9, 19, 0], 0.5).use('#33383b').beam([9, 19, 0], [9, 8, 0], 0.08).use('#a98a62', FX.wood); for (let i = 0; i < 5; i++) k.box(5 + i * 1.1, 1.4, 1.5, 0.9, 0.5, 6); }); }
      },
    };
  })();

  // ── Stadtpark: Teich mit Steg, Wiesen, Beete und alte Bäume auf der Brache neben dem Jahrmarkt ──
  defs.stadtpark = (() => {
    const q = parkQuad, P = (u, v) => quadPoint(q, u, v), ry = turnOf(q), W = dist(q[0], q[1]), D = dist(q[0], q[3]), pond = uv(q, Array.from({ length: 26 }, (_, i) => { const a = (i / 26) * TAU, r = 1 + 0.2 * Math.sin(a * 2 + 0.6) + 0.1 * Math.sin(a * 3 + 2); return [0.42 + (Math.cos(a) * r * 11.5) / W, 0.5 + (Math.sin(a) * r * 6.6) / D]; })), c = P(0.42, 0.5);
    const lawns = [rounded(q, 0.02, 0.05, 0.19, 0.95, 3), rounded(q, 0.66, 0.05, 0.98, 0.44, 3), rounded(q, 0.66, 0.56, 0.98, 0.95, 3)], shore = pond.map((p) => along(p, unit(sub(p, c)), 1.6));
    return {
      sign: () => [P(0.5, 0.9), ry], lights: [{ ...c, r: 20, power: 0.4 }],
      before() { for (let i = 0; i < 9; i++) put(x, rng.chance(0.7) ? 'auto' : 'kombi', P(0.12 + i * 0.05, 0.2), ry + Math.PI / 2, rng.pick(['#8e9499', '#7c1f1f', '#2f4d73', '#d3c7a6']), 1); for (let i = 0; i < 3; i++) put(x, 'container', P(0.72 + i * 0.09, 0.72), ry + 1.57, ['#8a8f92', '#a8452f', '#4a6f55'][i], 2.4); for (let i = 0; i < 5; i++) tree(x, 'busch', P(rng.range(0.05, 0.95), 0.94), 0.9, 1); },
      plant() {
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2, p = along(c, { x: Math.cos(a), z: Math.sin(a) * 0.66 }, 17.5); if (i % 4 !== 1) tree(x, rng.pick(['linde', 'kastanie', 'birke', 'busch']), p, rng.range(0.8, 1.1), 1.4); }
        for (const [u, v, t] of [[0.07, 0.25, 'kastanie'], [0.13, 0.6, 'linde'], [0.06, 0.85, 'birke'], [0.72, 0.2, 'linde'], [0.83, 0.3, 'kastanie'], [0.94, 0.18, 'obst'], [0.72, 0.78, 'obst'], [0.82, 0.72, 'birke'], [0.93, 0.84, 'linde'], [0.9, 0.62, 'busch'], [0.68, 0.9, 'busch']]) tree(x, t, P(u, v), rng.range(0.85, 1.1), 1.2);
        for (const [u, v, t] of [[0.235, 0.35, 0.5], [0.24, 0.66, 0.5], [0.625, 0.3, -0.5], [0.625, 0.7, -0.5], [0.42, 0.95, 1]]) x.props.add('bank', P(u, v).x, LIFT + 0.05, P(u, v).z, ry + t * Math.PI); for (const [u, v] of [[0.22, 0.05], [0.64, 0.5], [0.22, 0.95], [0.98, 0.5], [0.42, 0.04]]) { const p = P(u, v); x.props.add('laterne', p.x, LIFT + 0.05, p.z, ry); }
      },
      build(m, share) {
        const { k, d, g } = m;
        if (share < 1) { g.set('#94795a', SURF.gravel).poly(q, LIFT + 0.07); fence(k, rect(field(P(0.5, 0.5), ry), W - 1, D - 1)); digger(k, P(0.3, 0.4), 0.8); digger(k, P(0.62, 0.7), 2.6); heap(k, P(0.8, 0.3), 5 * (1.1 - share * 0.6)); heap(k, P(0.88, 0.6), 3.6); if (share > 0.4) g.set('#7a6248', SURF.gravel).poly(pond, LIFT + 0.14); hut(k, P(0.12, 0.82), ry); return; }
        g.set('#cdbb95', SURF.gravel).poly(q, LIFT + 0.05, { holes: [...lawns, shore] }); lawns.forEach((l) => { g.set('#74924c', SURF.grass).poly(l, LIFT + 0.2); g.set('#c9c2b2', SURF.kerb).curb([...l, l[0]].reverse(), LIFT + 0.2, 0.2); }); g.set('#6d8a49', SURF.meadow).poly(shore, LIFT + 0.12, { holes: [pond] }); g.set('#6f7f6a', SURF.kerb).curb([...pond, pond[0]], LIFT + 0.12, 0.6);
        k.use('#4d8f9a', FX.pool).lid(pond.map((p) => [p.x, p.z]), LIFT - 0.12 + 0.2); for (let i = 0; i < pond.length; i += 2) k.use(i % 4 ? '#8f8a7e' : '#a39d8f', FX.stone).ball(pond[i].x, LIFT + 0.1, pond[i].z, 0.4 + (i % 5) * 0.09, 6, 4, 0.7); for (const [u, v] of [[0.37, 0.42], [0.46, 0.6], [0.5, 0.42]]) { const p = P(u, v); d.use('#5f8a42').cyl(p.x, LIFT + 0.09, p.z, 0.7, 0.7, 0.02, 8).use('#f1d9e4').ball(p.x + 0.2, LIFT + 0.18, p.z, 0.16, 5, 3); }
        // Holzbrücke über die Taille des Teichs, Rosenlaube
        k.at(c.x, LIFT, c.z, ry + Math.PI / 2, () => { for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12, a = -8.4 + t * 16.8; k.use('#a5703f', FX.wood).box(a, 0.15 + Math.sin(t * Math.PI) * 1.1, 0, 1.44, 0.16, 2.2, { bottom: true }); } for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { const f = (t) => [-8.4 + t * 16.8, 1.15 + Math.sin(t * Math.PI) * 1.1, s * 1.05]; k.use('#f1ece0').beam(f(i / 8), f((i + 1) / 8), 0.12).beam(f(i / 8), [f(i / 8)[0], f(i / 8)[1] - 1, s * 1.05], 0.1); } });
        const r = P(0.82, 0.5); k.at(r.x, LIFT, r.z, ry, () => { for (let i = 0; i < 6; i++) { k.use('#f1ece0').box(-6 + i * 2.4, 0, 1.3, 0.14, 2.8, 0.14).box(-6 + i * 2.4, 0, -1.3, 0.14, 2.8, 0.14).box(-6 + i * 2.4, 2.8, 0, 0.14, 0.14, 3.2); } k.use('#7a9a4e', FX.leaf, 1, 0.3).box(0, 2.94, 0, 13, 0.3, 3).use('#d98aa0'); for (let i = 0; i < 18; i++) k.ball(-6 + i * 0.7, 3.2, (i % 3) - 1, 0.24, 5, 3); });
      },
    };
  })();

  // ── Campus: zwei Glasriegel, runder Hörsaal, Bibliotheksturm um eine Wiese ──
  defs.campus = (() => {
    const c = layout.keep.find((s) => s.id === 'campus'), ry = turnOf([layout.node(6, 8), layout.node(7, 8), layout.node(7, 8), layout.node(6, 8)]), F = field(c, ry), all = rect(F, 132, 74), R = (a0, b0, a1, b1, r = 3) => rounded([F(a0, b0), F(a1, b0), F(a1, b1), F(a0, b1)], 0, 0, 1, 1, r), greens = [R(-62, -33, -30, -6), R(-22, -33, 30, -8, 6), R(38, -33, 62, -10), R(-62, 29, 62, 34, 2)];
    return {
      sign: () => [F(-20, -34), ry + Math.PI], lights: [-40, 0, 40].map((a) => ({ ...F(a, -4), r: 26, power: 0.42, color: '255,214,160' })),
      before() { orchard(x, c); },
      plant() {
        for (let i = 0; i < 18; i++) { const p = F(rng.range(-60, 60), rng.range(-32, -10)); if ([greens[0], greens[1], greens[2]].some((g) => inside(g, p))) tree(x, rng.pick(['birke', 'linde', 'linde', 'busch']), p, rng.range(0.7, 1.05), 2.2); } for (let i = 0; i < 12; i++) tree(x, 'birke', F(-58 + i * 10.4, 31.5), 0.85, 1.2);
        for (const a of [-26, 0, 34]) for (const b of [-32, -4]) { const p = F(a, b); x.props.add('leuchte', p.x, LIFT, p.z, ry, undefined, 0.62); } for (let i = 0; i < 6; i++) { const p = F(-18 + i * 8.6, -5.4); x.props.add('bank', p.x, LIFT, p.z, ry + Math.PI); } for (let i = 0; i < 14; i++) { const p = F(38 + i * 0.8, -6.5); x.props.add('rad', p.x, LIFT, p.z, ry + Math.PI / 2, rng.pick(['#c94f3d', '#2f5f8f', '#e0b040', '#4f7a4a'])); }
      },
      build(m, share) {
        const { k, g } = m; g.h = layout.land;
        if (share < 1) {
          g.set('#a08763', SURF.gravel).poly(all, LIFT + 0.02); fence(k, all); k.push(c.x, LIFT, c.z, ry); shell(k, -14, 14, 66, 16, 4, 4, Math.min(1, share * 1.4)); shell(k, 42, 8, 16, 38, 6, 4, Math.max(0, Math.min(1, share * 1.5 - 0.3))); k.use('#b8b4aa', FX.stone).cyl(-50, 0, 8, 11, 11, 0.6 + 8 * share, 20, { cap: share > 0.8 }); k.pop();
          digger(k, F(-30, -18), 0.6); digger(k, F(12, -20), 2.2); heap(k, F(-5, -26), 6); heap(k, F(22, -22), 4.4, '#b9a27a'); hut(k, F(-55, -30), ry, 2); hut(k, F(-48, -30), ry, 2); mast(k, F(26, 4), 40); m.spin.push(spin(jib(38), F(26, 4), 40, 0.12, 0.4)); mast(k, F(-36, 27), 32); m.spin.push(spin(jib(30), F(-36, 27), 32, -0.15, 2)); return;
        }
        g.set('#c4bfb2', SURF.square).poly(all, LIFT, { holes: greens, frame: { ...F(0, 0), ux: Math.cos(ry), uz: -Math.sin(ry) } }); g.set('#cdc8bb', SURF.kerb).curb([...all, all[0]].reverse(), LIFT, 1.2); greens.forEach((l) => { g.set('#74924c', SURF.grass).poly(l, LIFT + 0.1); });
        k.push(c.x, LIFT, c.z, ry);
        pavilion(k, -14, 14, 66, 16, 4, 4, '#dfe3e2'); pavilion(k, 42, 8, 16, 38, 6, 4, '#d8d2c4'); pavilion(k, 24, 13, 13, 10, 3, 4, '#9fb8c2', '#4d565f'); // Riegel, Bibliothek, Glasgang
        k.use('#a5703f', FX.wood).lathe(-52, 8, [[10.5, 0], [11.8, 8.6]], 28); k.use('#eceae2').lathe(-52, 8, [[12.1, 8.4], [12.1, 9.1], [0, 10.2]], 28); k.use('#4d6b7c', FX.window, 1, 0.05).lathe(-52, 8, [[10.75, 0.2], [11.15, 2.9]], 28, { arc: 1.9, start: -2.5 }); // Hörsaal
        for (let i = 0; i < 9; i++) k.push(-40 + i * 6, 16.5, 14, 0, 1, -0.3).use('#26364a', FX.glass).box(0, 0, 0, 4.6, 0.14, 9).pop(); // Photovoltaik
        for (const [r, tilt, y] of [[3.6, 0.5, 4], [2.5, -0.7, 5]]) for (let i = 0; i < 18; i++) { const at = (t) => [6 + Math.cos(t) * r * Math.cos(tilt), y + Math.sin(t) * r, -20 + Math.cos(t) * r * Math.sin(tilt)]; k.use('#c8402f', FX.metal).beam(at((i / 18) * TAU), at(((i + 1) / 18) * TAU), 0.55); } k.pop(); // Skulptur: zwei Ringe
      },
    };
  })();

  // ── Autofreie Altstadt: helle Platten, Bäume und Bänke in den Gassen um den Dom ──
  defs.traffic = (() => {
    const lanes = [...layout.streets.values()].filter((s) => s.type === 'alt'), spots = [];
    for (const s of lanes) { const a = layout.node(...s.a), b = layout.node(...s.b), d = unit(sub(b, a)), L = dist(a, b), n = { x: -d.z, z: d.x }; for (let i = 0, t = 13; t < L - 11; t += 11.5, i++) spots.push({ p: along(along(a, d, t), n, i % 2 ? 0.7 : -0.7), ry: Math.atan2(-d.z, d.x), i }); }
    const gates = lanes.filter((s) => [s.a, s.b].some(([i, j]) => i === 3 || i === 7 || j === 2 || j === 5)).map((s) => { const end = [s.a, s.b].find(([i, j]) => i === 3 || i === 7 || j === 2 || j === 5), other = end === s.a ? s.b : s.a, a = layout.node(...end), d = unit(sub(layout.node(...other), a)); return { p: along(a, d, 13), ry: Math.atan2(-d.z, d.x) }; });
    return {
      calm: true, sign: () => [quadPoint(block('B5_3').corners, 0.34, 0.985), turnOf(block('B5_3').corners)], lights: [],
      plant() { for (const { p, ry, i } of spots) { if (i % 3 === 0) { x.trees.add(i % 2 ? 'linde' : 'birke', p.x, 0.35, p.z, 0.56, 1); x.props.add('kuebel', p.x, 0.0, p.z, ry, '#ffffff', 1.5); } else if (i % 3 === 1) x.props.add('bank', p.x, 0.02, p.z, ry); else x.props.add('kuebel', p.x, 0.02, p.z, ry, '#ffffff', 1.1); } for (const { p, ry } of gates) for (const o of [-2.2, -0.75, 0.75, 2.2]) x.props.add('poller', p.x + Math.sin(ry) * o, 0.02, p.z + Math.cos(ry) * o, ry); },
      build(m, share) { if (share >= 1) return; const { k } = m; for (const [i, { p, ry }] of spots.entries()) if (i % 7 === Math.floor(share * 6.9)) { k.at(p.x, 0.02, p.z, ry, () => { for (const s of [-1, 1]) for (let t = 0; t < 4; t++) k.use(t % 2 ? '#f4f1e8' : '#c8402f').box(-3 + t * 2, 0.7, s * 2.1, 2, 0.3, 0.1).use('#5d6266').box(-3 + t * 2, 0, s * 2.1, 0.1, 1, 0.4); k.use('#c9b896', FX.stone).box(0.5, 0, 0, 1.6, 0.8, 1.2); }); heap(k, along(p, { x: Math.cos(ry), z: -Math.sin(ry) }, -2.4), 1.2, '#c9b083'); } },
    };
  })();

  // ── Müllverbrennung: Kesselhaus, Anlieferung, Filterhaus und gestreifter Kamin mit Dampf ──
  defs.incinerator = (() => {
    const c = layout.keep.find((s) => s.id === 'incinerator'), ry = turnOf([layout.node(8, 8), layout.node(9, 8), layout.node(9, 8), layout.node(8, 8)]), F = field(c, ry), all = rect(F, 88, 60), top = 74, stack = F(27, 10);
    return {
      sign: () => [F(-28, -28), ry + Math.PI], lights: [{ ...F(0, 0), r: 40, power: 0.35, color: '255,205,150' }], steam: { x: stack.x, y: top + 1, z: stack.z },
      before() { orchard(x, c); },
      plant() { for (let i = 0; i < 5; i++) { const p = F(-30 + i * 6, -19); x.props.add('lkw', p.x, LIFT, p.z, ry + Math.PI / 2 + 0.05 * i, i % 2 ? '#e07b2a' : '#4f7a4a', 0.9); } for (const a of [-38, -10, 18, 40]) { const p = F(a, -26); x.props.add('leuchte', p.x, LIFT, p.z, ry); } for (let i = 0; i < 14; i++) tree(x, i % 3 ? 'pappel' : 'birke', F(-42 + i * 6.4, 27.5), 0.8, 1); },
      build(m, share) {
        const { k, g } = m; g.h = layout.land;
        if (share < 1) { g.set('#a08763', SURF.gravel).poly(all, LIFT + 0.02); fence(k, all); k.push(c.x, LIFT, c.z, ry); shell(k, -6, 8, 40, 24, 5, 5, Math.min(1, share * 1.25)); shell(k, -34, 6, 15, 24, 2, 5, Math.min(1, share * 1.6)); k.use('#c4c0b6', FX.stone).cyl(27, 0, 10, 3, 3 - share * 1, top * Math.min(1, share * 1.15), 16); k.pop(); digger(k, F(8, -18), 0.5); heap(k, F(-24, -20), 5); heap(k, F(34, -18), 4); hut(k, F(20, -26), ry, 2); mast(k, F(16, 24), 46); m.spin.push(spin(jib(36), F(16, 24), 46, 0.13, 0)); return; }
        g.set('#a7a59e', SURF.concrete).poly(all, LIFT); g.set('#b9b4a8', SURF.kerb).curb([...all, all[0]].reverse(), LIFT, 1.2);
        k.push(c.x, LIFT, c.z, ry);
        k.use('#d9dcd8', FX.metal).box(-6, 0, 8, 40, 25, 24).use('#4f8a6a').box(-6, 8, 8, 40.3, 2.4, 24.3, { bottom: true }).use('#e0b040').box(-6, 11.4, 8, 40.3, 0.8, 24.3, { bottom: true }).use('#8f989a', FX.metal).box(-6, 25, 8, 41, 0.7, 25, { bottom: true }); k.push(-6, 0, 8, Math.PI); k.windows(-18, 18, 15.5, 12.1, 10, 2.2, 5.5, { frame: '#8f989a', sill: false }); k.pop(); k.push(-6, 0, 8); k.windows(-18, 18, 15.5, 12.1, 10, 2.2, 5.5, { frame: '#8f989a', sill: false }); k.pop();
        k.use('#b9beba', FX.metal).box(-34, 0, 6, 16, 11, 26).use('#4f8a6a').box(-34, 10.2, 6, 16.4, 1.4, 26.4, { bottom: true }); for (let i = 0; i < 4; i++) k.use('#33383b').box(-39.5 + i * 3.7, 0, -7, 2.9, 4.6, 0.2).use('#e0b040').box(-39.5 + i * 3.7, 4.7, -7, 3.1, 0.3, 0.3);
        k.use('#c9ccc8', FX.metal).box(20.5, 0, 8, 10, 17, 18).use('#e0b040').box(20.5, 13, 8, 10.3, 0.8, 18.3, { bottom: true }); for (let i = 0; i < 3; i++) k.use('#dfe1dc', FX.metal).cyl(36.5, 0, 1 + i * 7, 2.8, 2.8, 14, 14).cyl(36.5, 14, 1 + i * 7, 2.9, 0.3, 1.8, 14); k.use('#8f989a', FX.metal).beam([14, 20, 8], [25, 15.5, 9], 2.2).beam([22, 17, 10], [27, 20, 10], 1.8);
        for (const s of [1, -1]) { for (let i = 0; i <= 10; i++) k.use('#b4bab8', FX.metal).box(-26 + i * 4, 0, 8 + s * 12.15, 0.35, 25, 0.35); for (let i = 0; i < 6; i++) k.box(-6 + s * 20.15, 0, -3 + i * 4.4, 0.35, 25, 0.35); } for (let i = 0; i < 4; i++) k.use('#aab0ae', FX.metal).box(-20 + i * 9, 25.7, 5, 3.4, 1.5, 3.4).cyl(-20 + i * 9, 25.7, 14, 0.8, 0.8, 2.6, 8);
        // Kamin mit Ringen, Plattformen und Flugwarnlicht
        const r = (y) => 3 - (y / top) * 1.1; for (let i = 0; i < 9; i++) { const y0 = (i / 9) * top, y1 = ((i + 1) / 9) * top; k.use(i > 3 && i % 2 === 0 ? '#c8402f' : '#eceae4').lathe(27, 10, [[r(y0), y0], [r(y1), y1]], 18); } k.use('#4a4f52').lathe(27, 10, [[r(top), top], [r(top) - 0.4, top], [r(top) - 0.4, top - 1.5]], 18); for (const y of [36, 60, 72]) { k.use('#6d767b', FX.metal).lathe(27, 10, [[r(y), y], [r(y) + 1, y], [r(y) + 1, y + 0.2], [r(y), y + 0.2]], 14); for (let i = 0; i < 4; i++) k.use('#ff4a38', FX.lamp).box(27 + Math.cos(i * 1.571) * (r(y) + 0.9), y + 0.3, 10 + Math.sin(i * 1.571) * (r(y) + 0.9), 0.4, 0.5, 0.4); }
        k.pop();
      },
    };
  })();

  // ── Seilbahn vom Stadtgarten auf den Weinberg ──
  defs.weinberg = (() => {
    const q = block('B1_3').corners, A = quadPoint(q, 0.1, 0.12), dir = unit(sub(HILL, A)), B = along(HILL, dir, -47), L = dist(A, B), at = (t) => mix(A, B, t), pylons = [];
    for (const t of [0.16, 0.36, 0.56, 0.78]) { let best = null; for (let o = -0.09; o <= 0.09; o += 0.006) { const p = at(t + o), room = Math.min(layout.clearance(p.x, p.z), 6) - (streetNear(layout, p) ? 9 : 0) - Math.abs(o) * 14; if (!best || room > best.room) best = { t: t + o, room }; } pylons.push(best.t); }
    const n = { x: -dir.z, z: dir.x }, ground = (p) => H(p.x, p.z), hold = [[0.012, 4.6], ...pylons.map((t) => [t, 21]), [0.988, 4.6]].map(([t, h]) => { const p = at(t); return { t, x: p.x, z: p.z, y: ground(p) + h }; }), rope = [];
    for (let i = 0; i < hold.length - 1; i++) { const a = hold[i], b = hold[i + 1], m = Math.max(3, Math.ceil(((b.t - a.t) * L) / 9)); for (let k = i ? 1 : 0; k <= m; k++) { const f = k / m; rope.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f - Math.sin(f * Math.PI) * (b.t - a.t) * L * 0.035 }); } }
    let s = 0; rope.forEach((p, i) => { if (i) s += Math.hypot(p.x - rope[i - 1].x, p.y - rope[i - 1].y, p.z - rope[i - 1].z); p.s = s; });
    const ry = Math.atan2(-dir.z, dir.x), at2 = at(0.0), up = at(1), GAP = 2.6;
    layout.claim(at2.x, at2.z, 9); for (const t of pylons) layout.claim(at(t).x, at(t).z, 2.2);
    const station = (k, p, turn) => k.at(p.x, ground(p) + LIFT, p.z, turn, () => { k.use('#b9b2a4', FX.stone).box(-1, -3, 0, 13, 3.3, 10.5).use('#a5703f', FX.wood).box(-3.4, 0.3, 0, 7, 3.2, 9.4).use('#4d6b7c', FX.window, 1, 0.06).box(-3.4, 1.1, 0, 7.1, 1.6, 8.6, { top: false }).use('#4d565f', FX.slate).gable(-1.2, 5.6, 0, 13, 2.2, 10.4, { over: 0.6 }); for (const a of [-7, 5]) for (const b of [-4.8, 4.8]) k.use('#a5703f', FX.wood).box(a, 0.3, b, 0.36, 5.4, 0.36); k.use('#c8402f', FX.metal).push(2, 4.9, 0).cyl(0, 0, 0, GAP, GAP, 0.3, 18).pop().use('#ffe2a0', FX.lamp).box(2, 5.4, 0, 0.6, 0.15, 6, { bottom: true }); });
    return {
      sign: () => [quadPoint(q, 0.3, 0.05), turnOf(q), ground(quadPoint(q, 0.3, 0.05)) + LIFT], lights: [{ x: at2.x, z: at2.z, r: 14, power: 0.5 }], cable: { rope, length: s, n, gap: GAP, ry },
      plant() { for (const [p, r] of [[at2, 8], [up, 9]]) for (const o of [-1, 1]) { const l = along(along(p, n, o * r), dir, p === up ? -4 : 3); x.props.add('laterne', l.x, ground(l) + LIFT, l.z, 0); } for (let i = 0; i < 4; i++) { const p = along(along(up, n, 9 + (i % 2) * 3.4), dir, 2 + Math.floor(i / 2) * 3.4); x.props.add('cafe', p.x, ground(p) + 0.1, p.z, i, '#c8402f'); } },
      build(m, share) {
        const { k, d } = m, posts = hold.slice(1, -1);
        posts.forEach((h, i) => { if (share < 1 && (i + 1) / 5 > share * 1.3) return; const g0 = ground(h), H1 = share < 1 ? Math.min(1, share * 1.6 - i * 0.2) : 1; k.at(h.x, g0, h.z, ry, () => { const t = h.y - g0; k.use('#b9b2a4', FX.stone).box(0, -1.5, 0, 2.6, 2.1, 2.6).use('#dfe1dc', FX.metal).cyl(0, 0.4, 0, 0.75, 0.42, (t - 0.2) * H1, 10); if (H1 >= 1) { k.box(0, t + 0.15, 0, 0.6, 0.5, GAP * 2 + 1.2, { bottom: true }); for (const e of [-1, 1]) k.use('#33383b').box(0, t - 0.1, e * GAP, 3, 0.3, 0.4, { bottom: true }).use('#dfe1dc', FX.metal); } }); });
        if (share < 1) { digger(k, along(at2, n, 9), 1, ground(along(at2, n, 9)) + LIFT); k.at(at2.x, ground(at2) + LIFT, at2.z, ry, () => { k.use('#b9b2a4', FX.stone).box(-1, -1, 0, 13, 1.3, 10.5); if (share > 0.5) for (const a of [-7, 5]) for (const b of [-4.8, 4.8]) k.use('#a5703f', FX.wood).box(a, 0.3, b, 0.36, 5.4, 0.36); }); if (share > 0.5) k.at(up.x, ground(up), up.z, ry, () => k.use('#b9b2a4', FX.stone).box(1, -3, 0, 13, 3.3, 10.5)); return; }
        station(k, at2, ry); station(k, up, ry + Math.PI);
        for (const o of [-GAP, GAP]) for (let i = 0; i < rope.length - 1; i++) { const a = rope[i], b = rope[i + 1]; d.use('#2b2e30').beam([a.x + n.x * o, a.y, a.z + n.z * o], [b.x + n.x * o, b.y, b.z + n.z * o], 0.09); }
      },
    };
  })();

  // Bepflanzung aller Projekte vormerken
  for (const [id, def] of Object.entries(defs)) { if (def.before) tagged(`${id}:vorher`, () => def.before()); if (def.plant) tagged(id, () => def.plant()); if (def.before) scatter.show(`${id}:vorher`, true); }

  // ── Bewegtes: Gondeln und Dampf ──
  const cabinKit = new Kit(); cabinKit.use('#33383b').beam([0, 0, 0], [0, -1.6, 0], 0.1).use('#ffffff').box(0, -3.9, 0, 2, 0.8, 1.7, { bottom: true }).box(0, -1.8, 0, 2, 0.2, 1.7, { bottom: true }).use('#33434f', FX.window, 1, 0.1).box(0, -3.1, 0, 1.9, 1.3, 1.6, { top: false });
  const cable = defs.weinberg.cable, CABINS = 12, cabins = new THREE.InstancedMesh(cabinKit.build(), mats.paint, CABINS), o = new THREE.Object3D(), tone = new THREE.Color(); for (let i = 0; i < CABINS; i++) cabins.setColorAt(i, tone.set(['#c8402f', '#f1ece0', '#4f7a4a'][i % 3])); cabins.frustumCulled = false; cabins.visible = false; cabins.castShadow = true;
  const PUFFS = 16, steam = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mats.steam, PUFFS); steam.frustumCulled = false; steam.visible = false; steam.renderOrder = 6; group.add(cabins, steam);
  const ride = (s) => { const { rope } = cable; let i = 1; while (i < rope.length - 1 && rope[i].s < s) i++; const a = rope[i - 1], b = rope[i], f = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1))); return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, a.z + (b.z - a.z) * f]; };
  let time = 0;

  function clear(id) { const st = states[id]; if (!st?.meshes) return; for (const m of st.meshes) { group.remove(m); m.geometry.dispose(); moving.delete(m); } st.meshes = null; }
  function raise(id, stage, share) {
    const def = defs[id], kit = { k: new Kit(), d: new Kit(), g: new Ground(H), deck: new Ground(() => 0), spin: [] }, meshes = [];
    if (stage === 'rumor') { const [p, ry, y] = def.sign(); board(kit.k, p, ry, y); } else if (stage !== 'rejected') def.build(kit, share);
    const add = (source, material, cast) => { if (source.idx.length) { const m = new THREE.Mesh(source.build(), material); m.castShadow = cast; m.receiveShadow = true; m.name = `projekt-${id}`; group.add(m); meshes.push(m); } };
    add(kit.k, mats.paint, true); add(kit.d, mats.paint, false); add(kit.g, mats.ground, false); add(kit.deck, mats.ground, false);
    for (const s of kit.spin) { const m = new THREE.Mesh(s.geometry, mats.paint); m.position.set(s.p.x, s.y, s.p.z); m.rotation.y = s.start; m.userData.speed = s.speed; m.castShadow = true; group.add(m); meshes.push(m); moving.add(m); }
    states[id] = { ...states[id], meshes };
  }

  return {
    group,
    set(list) {
      let lit = false; const by = new Map(list.map((p) => [p.id, p]));
      for (const [id, def] of Object.entries(defs)) {
        const p = by.get(id), stage = p?.stage ?? 'idle', share = stage === 'done' ? 1 : stage === 'building' ? Math.min(0.95, (Math.floor((p.progress ?? 0) * STEPS) + 0.6) / STEPS) : 0, key = `${stage}${share}`;
        if (states[id]?.key === key || (!states[id] && stage === 'idle')) continue;
        clear(id); states[id] = { key }; lit = true; if (stage !== 'idle') raise(id, stage, share);
        scatter.show(id, stage === 'done'); if (def.before) scatter.show(`${id}:vorher`, stage !== 'building' && stage !== 'done');
        if (def.calm) mats.shared.uCalm.value = share; if (def.cable) cabins.visible = stage === 'done'; if (def.steam) steam.visible = stage === 'done';
      }
      if (lit) glow.paint(this.lights());
      return lit;
    },
    lights: () => Object.entries(defs).flatMap(([id, def]) => (scatter.isShown(id) ? def.lights : [])),
    update(dt) {
      time += dt; for (const m of moving) m.rotation.y = m.rotation.y + dt * m.userData.speed * (0.4 + 0.6 * Math.sin(time * 0.21 + m.position.x));
      if (cabins.visible) { for (let i = 0; i < CABINS; i++) { const s = ((i / CABINS) * 2 * cable.length + time * 4.2) % (2 * cable.length), up = s < cable.length, [px, py, pz] = ride(up ? s : 2 * cable.length - s), g = up ? cable.gap : -cable.gap; o.position.set(px + cable.n.x * g, py, pz + cable.n.z * g); o.rotation.set(0, cable.ry, Math.sin(time * 1.3 + i) * 0.03); o.scale.setScalar(1); o.updateMatrix(); cabins.setMatrixAt(i, o.matrix); } cabins.instanceMatrix.needsUpdate = true; }
      if (steam.visible) { const p = defs.incinerator.steam; for (let i = 0; i < PUFFS; i++) { const a = ((i / PUFFS + time * 0.045) % 1), s = 1.6 + a * 9 * (1 - Math.max(0, a - 0.75) * 4 * 0.9); o.position.set(p.x + a * a * 46 + Math.sin(i * 2.4 + time * 0.3) * a * 3, p.y + a * 34 + Math.sin(a * 3) * 5, p.z + a * 9 + Math.cos(i * 1.9) * a * 3); o.rotation.set(i, time * 0.1 + i, 0); o.scale.setScalar(s); o.updateMatrix(); steam.setMatrixAt(i, o.matrix); } steam.instanceMatrix.needsUpdate = true; }
    },
  };
}
const inside = (poly, p) => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) hit = !hit; } return hit; };
const streetNear = (layout, p) => { for (const s of layout.streets.values()) { const a = layout.node(...s.a), b = layout.node(...s.b), d = sub(b, a), t = Math.min(1, Math.max(0, ((p.x - a.x) * d.x + (p.z - a.z) * d.z) / (d.x * d.x + d.z * d.z))); if (dist(p, mix(a, b, t)) < s.road + 1.4) return true; } return false; };

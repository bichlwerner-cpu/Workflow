/**
 * Jahrmarkt in Südfeld: Riesenrad mit Waggons, Karussell, Kettenflieger, Buden und Lichterketten.
 * Rad, Gondeln, Karussell und Flieger drehen sich; alles andere steckt in den gemeinsamen Netzen.
 * Die Südhälfte des Platzes bleibt eine Brache, bis dort (Projekt „Stadtpark“) gebaut wird.
 */
import * as THREE from 'three';
import { quadPoint } from '../../sim/cityplan.js';
import { SURF } from './materials.js';
import { Kit, FX, TAU } from './kit.js';
import { LIFT } from './layout.js';
import { turnOf, tree, put, rounded } from './blocks.js';

const R = 25, HUB = 28.5, CARS = 15, BRIGHT = ['#d8402f', '#f1e4c0', '#2f6fa8', '#e8b030', '#4f8a5a'];

function wheel() {
  const k = new Kit(), red = '#b8322a';
  for (const z of [-1.9, 1.9]) {
    k.use(red, FX.metal); for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, b = ((i + 1) / 30) * TAU, p = (t, r) => [Math.cos(t) * r, Math.sin(t) * r, z]; k.beam(p(a, R), p(b, R), 0.34); k.beam(p(a, R - 2.6), p(b, R - 2.6), 0.22); k.beam(p(a, R - 2.6), p(i % 2 ? a : b, R), 0.13); }
    for (let i = 0; i < CARS; i++) { const a = (i / CARS) * TAU; k.use('#d9d4c8', FX.metal).beam([Math.cos(a) * 1.2, Math.sin(a) * 1.2, z * 0.8], [Math.cos(a) * R, Math.sin(a) * R, z], 0.13); }
    for (let i = 0; i < 60; i++) { const a = (i / 60) * TAU; k.use(['#ffd27a', '#ff9a4a', '#fff0c0'][i % 3], FX.bulbs, 1, (i % 12) / 12).box(Math.cos(a) * (R + 0.1), Math.sin(a) * (R + 0.1) - 0.13, z * 1.08, 0.26, 0.26, 0.26); }
  }
  for (let i = 0; i < CARS; i++) { const a = (i / CARS) * TAU; k.use(red, FX.metal).beam([Math.cos(a) * R, Math.sin(a) * R, -1.9], [Math.cos(a) * R, Math.sin(a) * R, 1.9], 0.24); }
  k.use('#3b4043', FX.metal).push(0, 0, -3, 0, 1, Math.PI / 2).cyl(0, 0, 0, 1.3, 1.3, 6, 12).pop();
  return k.build();
}
function cabin() { const k = new Kit(); k.use('#ffffff').box(0, -3.1, 0, 3.2, 0.95, 2.6, { bottom: true }).box(0, -1.05, 0, 3.4, 0.22, 2.8, { bottom: true }); k.use('#33434f', FX.window, 1, 0.2).box(0, -2.15, 0, 3.05, 1.1, 2.5, { top: false }); k.use('#ffffff'); for (const a of [-1.5, -0.5, 0.5, 1.5]) for (const s of [1, -1]) k.box(a, -2.15, s * 1.27, 0.14, 1.1, 0.1); k.use('#4d565f').hip(0, -0.83, 0, 3.4, 0.5, 2.8, 1.6); k.use('#3b4043', FX.metal).beam([0, 0, 0], [0, -0.5, 0], 0.18); return k.build(); }
function carousel() {
  const k = new Kit(); k.use('#a98f6d', FX.wood).cyl(0, 0, 0, 5.4, 5.4, 0.35, 16); k.use('#e8b83a', FX.metal).cyl(0, 0.35, 0, 0.8, 0.7, 4.2, 8);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, b = ((i + 1) / 16) * TAU, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; k.use(i % 2 ? '#f6f1e4' : '#c8402f').face([p(b, 6, 4.5), p(a, 6, 4.5), [0, 7.4, 0]]); k.use(i % 2 ? '#c8402f' : '#f6f1e4').face([p(b, 6, 3.7), p(a, 6, 3.7), p(a, 6, 4.5), p(b, 6, 4.5)]); k.use('#ffd27a', FX.bulbs, 1, (i % 4) / 4).box(Math.cos(a) * 6.05, 4.05, Math.sin(a) * 6.05, 0.2, 0.2, 0.2); }
  k.use('#7a4a3a').lathe(0, 0, [[6, 4.5], [0.7, 4.4]], 16); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 4.5 : 3.1, h = i % 3 ? 0.5 : 0.1; k.push(Math.cos(a) * r, 0.35 + h, Math.sin(a) * r, -a - Math.PI / 2); k.use('#e8b83a', FX.metal).cyl(0, -h, 0, 0.05, 0.05, 4.1, 5, { cap: false }); k.use(['#f1ece0', '#6b4a35', '#2b2b2e', '#d8b27a'][i % 4]).box(0, 0.75, 0, 1.3, 0.5, 0.42).box(0.72, 1.05, 0, 0.32, 0.7, 0.3).box(0.92, 1.5, 0, 0.5, 0.26, 0.26); for (const [x, z] of [[-0.5, 0.15], [-0.5, -0.15], [0.5, 0.15], [0.5, -0.15]]) k.box(x, 0.05, z, 0.12, 0.72, 0.12); k.use('#c8402f').box(-0.05, 1.22, 0, 0.45, 0.12, 0.46); k.pop(); }
  k.use('#e8b83a', FX.metal).ball(0, 7.6, 0, 0.35, 6, 4); return k.build();
}
function swings() {
  const k = new Kit(); k.use('#2f5f8f').cyl(0, 0, 0, 0.7, 0.5, 9.5, 10); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, b = ((i + 1) / 12) * TAU, p = (t, r, y) => [Math.cos(t) * r, y, Math.sin(t) * r]; k.use(i % 2 ? '#e8b030' : '#2f6fa8').face([p(b, 5, 9.6), p(a, 5, 9.6), [0, 11.6, 0]]); k.use(i % 2 ? '#2f6fa8' : '#f6f1e4').face([p(b, 5, 8.9), p(a, 5, 8.9), p(a, 5, 9.6), p(b, 5, 9.6)]); k.use('#7a7f82').beam(p(a, 4.6, 9), p(a, 7.4, 3.1), 0.05); k.use(BRIGHT[i % 5]).box(Math.cos(a) * 7.4, 2.4, Math.sin(a) * 7.4, 0.55, 0.7, 0.55); k.use('#ffd27a', FX.bulbs, 1, (i % 3) / 3).box(Math.cos(a) * 5.05, 9.2, Math.sin(a) * 5.05, 0.22, 0.22, 0.22); }
  k.use('#7a4a3a').lathe(0, 0, [[5, 9.6], [0.5, 9.2]], 12); return k.build();
}

export function buildFairground(x, block, mats) {
  const { g, k, d, layout, rng, props } = x, q = block.corners, P = (u, v) => quadPoint(q, u, v), ry = turnOf(q), group = new THREE.Group(), Y = LIFT;
  const north = [P(0, 0), P(1, 0), P(1, 0.6), P(0, 0.6)], south = [P(0, 0.6), P(1, 0.6), P(1, 1), P(0, 1)], lawn = rounded(q, 0.72, 0.42, 0.96, 0.57, 2); g.set('#c4b28e', SURF.gravel).poly(north, Y, { holes: [lawn] }); g.set('#6d8a49', SURF.grass).poly(lawn, Y + 0.05); g.set('#b3a583', SURF.gravel).poly(south, Y);
  // Riesenrad: Ebene quer zum Fluss sichtbar
  const c = P(0.5, 0.27), w = new THREE.Group(); w.position.set(c.x, Y, c.z); w.rotation.y = ry; const rad = new THREE.Mesh(wheel(), mats.paint); rad.position.y = HUB; rad.castShadow = true;
  const cars = new THREE.InstancedMesh(cabin(), mats.paint, CARS), o = new THREE.Object3D(), col = new THREE.Color(); cars.castShadow = true; for (let i = 0; i < CARS; i++) cars.setColorAt(i, col.set(BRIGHT[i % 5])); cars.frustumCulled = false; w.add(rad, cars); group.add(w);
  for (let i = -3; i <= 3; i++) for (let z = -1; z <= 1; z++) layout.claim(c.x + Math.cos(ry) * i * 5 + Math.sin(ry) * z * 4, c.z - Math.sin(ry) * i * 5 + Math.cos(ry) * z * 4, 3.5);
  k.at(c.x, Y, c.z, ry, () => {
    for (const s of [1, -1]) { k.use('#e6e0d2', FX.metal); for (const a of [-1, 1]) { k.beam([a * 13, 0, s * 6.2], [a * 0.6, HUB + 0.4, s * 3.1], 0.95); k.beam([a * 9, HUB * 0.31, s * 5.25], [a * 1.5, HUB * 0.31, s * 5.25], 0.3); } k.beam([-8.6, HUB * 0.35, s * 5.1], [8.6, HUB * 0.35, s * 5.1], 0.42).beam([-4.4, HUB * 0.68, s * 4.1], [4.4, HUB * 0.68, s * 4.1], 0.36); k.use('#b9b2a4', FX.stone); for (const a of [-1, 1]) k.box(a * 13, 0, s * 6.2, 2.4, 0.9, 2.4); k.use('#b8322a', FX.metal).push(0, HUB, s * 3.4, 0, 1, Math.PI / 2).cyl(0, s > 0 ? 0 : -0.6, 0, 1.9, 1.9, 0.6, 12).pop(); }
    k.use('#8a6a48', FX.wood).box(0, 0, 0, 11, 0.9, 7).use('#f1ece0').box(8.6, 0, 4.4, 3, 2.8, 2.4).use('#b8322a').hip(8.6, 2.8, 4.4, 3.6, 1.1, 3);
  });
  // Karussell und Kettenflieger
  const p1 = P(0.17, 0.46), p2 = P(0.86, 0.17), ride = (geo, p) => { const m = new THREE.Mesh(geo, mats.paint); m.position.set(p.x, Y, p.z); m.castShadow = true; group.add(m); return m; }, merry = ride(carousel(), p1), chairs = ride(swings(), p2); layout.claim(p1.x, p1.z, 7); layout.claim(p2.x, p2.z, 9);
  // Buden
  const booth = (p, turn, i) => { if (!layout.free(p.x, p.z, 2.4)) return; layout.claim(p.x, p.z, 2.8); k.at(p.x, Y, p.z, turn, () => { const a = BRIGHT[i % 5], b = BRIGHT[(i + 2) % 5]; k.use(a).box(0, 0, 0, 5, 1, 3).use('#f1ece0').box(0, 1, -0.6, 4.8, 1.7, 1.7); k.use('#ffd9a0', FX.window, 1, 0.1).box(0, 1.05, 0.28, 4.4, 1.2, 0.1); for (let s = 0; s < 8; s++) k.use(s % 2 ? '#f6f1e4' : a).face([[-2.8 + s * 0.7, 2.5, 2], [-2.8 + (s + 1) * 0.7, 2.5, 2], [-2.8 + (s + 1) * 0.7, 3.4, -1.7], [-2.8 + s * 0.7, 3.4, -1.7]]); k.use(b).box(0, 3.1, 0.6, 3.6, 0.9, 0.14); k.use('#8a7f70').face([[2.8, 2.45, 2], [-2.8, 2.45, 2], [-2.8, 3.35, -1.7], [2.8, 3.35, -1.7]]); for (let s = 0; s < 7; s++) k.use('#ffd27a', FX.bulbs, 1, s / 7).box(-2.6 + s * 0.87, 2.42, 1.98, 0.16, 0.16, 0.16); }); };
  for (let i = 0; i < 6; i++) booth(P(0.1 + i * 0.155, 0.555), ry + Math.PI, i); for (let i = 0; i < 3; i++) booth(P(0.05, 0.1 + i * 0.12), ry + Math.PI / 2, i + 3); booth(P(0.95, 0.4), ry - Math.PI / 2, 2);
  // Eingangsbogen mit Lichterketten
  const e = P(0.5, 0.012); k.at(e.x, Y, e.z, ry, () => { for (const s of [-1, 1]) k.use('#b8322a').box(s * 5, 0, 0, 0.8, 5.2, 0.8).use('#e8b030').ball(s * 5, 5.6, 0, 0.5, 8, 5); k.use('#f1e4c0').box(0, 4.2, 0, 9.2, 1.3, 0.3, { bottom: true }).use('#b8322a').box(0, 4.05, 0, 9.4, 0.16, 0.5, { bottom: true }); for (let i = 0; i < 15; i++) for (const y of [4.25, 5.45]) k.use('#ffd27a', FX.bulbs, 1, i / 15).box(-4.4 + i * 0.63, y, 0.2, 0.15, 0.15, 0.1); });
  const poles = [P(0.03, 0.03), P(0.33, 0.52), P(0.62, 0.5), P(0.97, 0.56), P(0.97, 0.03)]; for (const p of poles) d.use('#e8e4da').cyl(p.x, Y, p.z, 0.08, 0.06, 6, 5, { cap: false }); for (let i = 0; i < poles.length - 1; i++) for (let t = 1; t < 22; t++) { const f = t / 22, a = poles[i], b = poles[i + 1]; d.use(['#ffd27a', '#ff8a5a', '#8fd0ff'][t % 3], FX.bulbs, 1, (t % 5) / 5).box(a.x + (b.x - a.x) * f, Y + 5.9 - Math.sin(f * Math.PI) * 1.5, a.z + (b.z - a.z) * f, 0.18, 0.18, 0.18); }
  for (const [u, v] of [[0.76, 0.46], [0.84, 0.52], [0.92, 0.47], [0.33, 0.47], [0.64, 0.45], [0.03, 0.52], [0.24, 0.05], [0.7, 0.03]]) tree(x, rng.pick(['linde', 'kastanie']), P(u, v), 0.85, 1.7); for (let i = 0; i < 8; i++) put(x, 'bank', P(0.28 + i * 0.06, 0.49), ry + Math.PI, undefined, 0.6); for (const [u, v] of [[0.3, 0.03], [0.7, 0.55], [0.1, 0.36]]) { const p = P(u, v); props.add('laterne', p.x, Y, p.z, 0); }

  let t = 0;
  return {
    group, south, center: c,
    update(dt) { t += dt; rad.rotation.z = t * 0.055; for (let i = 0; i < CARS; i++) { const a = (i / CARS) * TAU + t * 0.055; o.position.set(Math.cos(a) * R, HUB + Math.sin(a) * R, 0); o.rotation.set(0, 0, Math.sin(t * 0.8 + i) * 0.02); o.updateMatrix(); cars.setMatrixAt(i, o.matrix); } cars.instanceMatrix.needsUpdate = true; merry.rotation.y = -t * 0.5; chairs.rotation.y = t * 0.62; },
  };
}

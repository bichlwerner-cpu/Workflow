/**
 * Domplatz: gotischer Dom mit hohem Westturm und glasiertem Zickzackdach, dazu Altes Rathaus mit Uhrturm,
 * Pestsäule, Brunnen, Markt und Schanigärten. Lokales System des Doms: x nach Osten (Chor), Ursprung in der Vierung.
 */
import { quadPoint } from '../../sim/cityplan.js';
import { SURF } from './materials.js';
import { FX, TAU } from './kit.js';
import { LIFT, along } from './layout.js';
import { frameOf, turnOf, tree, put } from './blocks.js';
import { statue } from './bridges.js';

const STONE = '#cfc2a6', LIGHT = '#ddd2ba', DARK = '#a4977f', GLASS = '#33434f';

/** Fiale: schlankes Türmchen mit Spitze. */
function pinnacle(k, x, y, z, h, w = 0.9) { k.use(LIGHT, FX.stone).box(x, y, z, w, h * 0.45, w).use(STONE).box(x, y + h * 0.45, z, w * 1.25, 0.18, w * 1.25, { bottom: true }).lathe(x, z, [[w * 0.62, y + h * 0.45 + 0.18], [w * 0.2, y + h * 0.85], [0.05, y + h]], 4, { smooth: false }); }
/** Spitzbogenfenster auf der Fläche z = 0, Blick nach +z; farbiges Glas leuchtet nachts. */
function lancet(k, x, y, w, h, phase, tone = GLASS) {
  const spring = h - w * 0.95, top = [[-w / 2, spring], [-w * 0.33, spring + w * 0.55], [0, h], [w * 0.33, spring + w * 0.55], [w / 2, spring]];
  k.use(LIGHT, FX.stone).face([[x - w / 2 - 0.3, y - 0.3, 0.05], [x + w / 2 + 0.3, y - 0.3, 0.05], [x + w / 2 + 0.3, y + spring, 0.05], [x + w * 0.42, y + spring + w * 0.62, 0.05], [x, y + h + 0.45, 0.05], [x - w * 0.42, y + spring + w * 0.62, 0.05], [x - w / 2 - 0.3, y + spring, 0.05]]);
  k.use(tone, FX.window, 1, phase).face([[x - w / 2, y, 0.1], [x + w / 2, y, 0.1], ...top.reverse().map(([a, b]) => [x + a, y + b, 0.1])]);
  k.use(LIGHT); for (const m of w > 1.6 ? [-w / 6, w / 6] : [0]) k.box(x + m, y, 0.13, 0.12, h - w * 0.5, 0.1); k.box(x, y + spring, 0.13, w, 0.12, 0.1);
}

export function buildCathedral(k, d) {
  const N = 6.6, A = 11.8, wall = 17, ridge = 30.5, aisle = 9, x0 = -17, x1 = 19; // Mittelschiff ±N, Seitenschiffe bis ±A
  // Seitenschiffe und Mittelschiff
  k.use('#b7aa90', FX.stone).box((x0 + x1) / 2, -0.4, 0, x1 - x0 + 1, 1.3, A * 2 + 1.6);
  k.use(STONE, FX.stone); for (const s of [1, -1]) { k.box((x0 + x1) / 2, 0, (s * (N + A)) / 2, x1 - x0, aisle, A - N, { top: false }); }
  k.box((x0 + x1) / 2, 0, 0, x1 - x0, wall, N * 2, { top: false });
  k.use('#6b5a48', FX.dom).gable((x0 + x1) / 2, wall, 0, x1 - x0 + 1.2, ridge - wall, N * 2, { over: 0.55, ends: false });
  for (const s of [1, -1]) k.use('#59616a', FX.slate).face((s > 0 ? [[x0, aisle, A + 0.4], [x1, aisle, A + 0.4], [x1, aisle + 3.6, N], [x0, aisle + 3.6, N]] : [[x1, aisle, -A - 0.4], [x0, aisle, -A - 0.4], [x0, aisle + 3.6, -N], [x1, aisle + 3.6, -N]]));
  // Joche: Fenster, Strebepfeiler, Strebebögen
  const bays = 6, step = (x1 - x0) / bays;
  for (const s of [1, -1]) {
    k.push(0, 0, s * A, s > 0 ? 0 : Math.PI); for (let i = 0; i < bays; i++) { const x = s * (x0 + (i + 0.5) * step); lancet(k, x, 2.4, 2.6, 5.4, (i * 0.13) % 0.6); } k.pop();
    k.push(0, 0, s * N, s > 0 ? 0 : Math.PI); for (let i = 0; i < bays; i++) { const x = s * (x0 + (i + 0.5) * step); lancet(k, x, 12.9, 2.2, 3.7, (i * 0.17) % 0.6); } k.pop();
    for (let i = 0; i <= bays; i++) {
      const x = x0 + i * step, z = s * (A + 0.9); k.use(STONE, FX.stone).box(x, 0, z, 1.15, aisle + 1.4, 2.3).use(DARK).box(x, aisle + 1.4, z, 1.35, 0.22, 2.5, { bottom: true }); pinnacle(k, x, aisle + 1.6, z, 5.2, 0.95);
      if (i > 0 && i < bays) { k.use(LIGHT, FX.stone).beam([x, aisle + 2.4, s * (A + 0.2)], [x, wall - 2.2, s * (N + 0.1)], 0.5, 0.75); }
      pinnacle(k, x, wall - 0.4, s * (N + 0.35), 3.4, 0.6);
    }
    k.use(LIGHT, FX.stone).box((x0 + x1) / 2, wall - 0.25, s * (N + 0.18), x1 - x0, 0.6, 0.5, { bottom: true }).box((x0 + x1) / 2, aisle - 0.2, s * (A + 0.2), x1 - x0, 0.4, 0.5, { bottom: true });
  }
  // Querhaus
  const tx = 9.5; k.use(STONE, FX.stone).box(tx, 0, 0, 10, wall, 34, { top: false });
  k.use('#6b5a48', FX.dom).push(tx, wall, 0, Math.PI / 2).gable(0, 0, 0, 34.6, ridge - wall - 0.4, 10, { over: 0.5, ends: false }).pop();
  for (const s of [1, -1]) {
    k.push(tx, 0, s * 17, s > 0 ? 0 : Math.PI); k.use(STONE, FX.stone).face([[-5, wall, 0], [5, wall, 0], [0, ridge - 0.4, 0]]); lancet(k, 0, 6.8, 5, 10.4, 0.2); lancet(k, 0, wall + 2.4, 2, 5, 0.5);
    k.use(DARK, FX.stone).box(0, 0, 0.3, 4.8, 5.4, 1.2).use('#3f2d20', FX.wood).face([[-1.5, 0.3, 0.95], [1.5, 0.3, 0.95], [1.5, 3.4, 0.95], [0, 4.8, 0.95], [-1.5, 3.4, 0.95]]); for (const e of [-5.2, 5.2]) { k.use(STONE, FX.stone).box(e, 0, 0.2, 1.5, wall + 1, 1.9); pinnacle(k, e, wall + 1, 0.2, 6.5, 1.15); }
    k.pop();
  }
  // Chor mit polygonalem Schluss
  const cx = x1, cr = N, poly = Array.from({ length: 6 }, (_, i) => { const a = -Math.PI / 2 + (i / 5) * Math.PI; return [cx + 5 + Math.cos(a) * cr, Math.sin(a) * cr]; });
  k.use(STONE, FX.stone).prism([[cx - 0.5, -cr], ...poly, [cx - 0.5, cr]], 0, wall, { cap: false });
  k.use('#6b5a48', FX.dom); k.face([[cx, wall, cr + 0.5], [cx + 5, wall, cr + 0.5], [cx + 5, ridge, 0], [cx, ridge, 0]]).face([[cx + 5, wall, -cr - 0.5], [cx, wall, -cr - 0.5], [cx, ridge, 0], [cx + 5, ridge, 0]]); for (let i = 0; i < 5; i++) { const g = (p) => [cx + 5 + (p[0] - cx - 5) * 1.08, wall, p[1] * 1.08]; k.face([g(poly[i + 1]), g(poly[i]), [cx + 5, ridge, 0]]); }
  for (let i = 0; i < 5; i++) { const p = poly[i], q = poly[i + 1], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], a = Math.atan2(m[0] - cx - 5, m[1]); k.push(m[0], 0, m[1], a); lancet(k, 0, 4.5, 2.1, 11, 0.1 + i * 0.09); k.pop(); k.use(STONE, FX.stone).push(p[0], 0, p[1], Math.atan2(p[0] - cx - 5, p[1])).box(0, 0, 0.6, 0.95, 13.5, 1.7).pop(); const o = [cx + 5 + (p[0] - cx - 5) * 1.12, p[1] * 1.12]; pinnacle(k, o[0], 13.5, o[1], 5.2, 0.85); }
  // Dachreiter
  k.use('#5d6b62', FX.metal).box(tx, ridge - 1.2, 0, 1.7, 3.2, 1.7).use('#6fae9a', FX.slate).lathe(tx, 0, [[1.5, ridge + 2], [0.55, ridge + 5.5], [0.05, ridge + 12]], 8, { smooth: false }).use('#e0b040', FX.metal).beam([tx, ridge + 11.8, 0], [tx, ridge + 13.6, 0], 0.14).beam([tx, ridge + 12.9, -0.45], [tx, ridge + 12.9, 0.45], 0.12);
  tower(k, d, x0 - 5.2);
}

/** Westturm: Portal, Uhr, Glockengeschoß, Achteck, durchbrochener Helm. */
function tower(k, d, x) {
  const W = 11.6, stages = [[0, 15, 1], [15, 29, 0.955], [29, 42, 0.9]];
  k.push(x, 0, 0); d.push(x, 0, 0); for (const s of [1, -1]) { k.use(STONE, FX.stone).box(1, 0, s * 9, 8.4, 19, 7, { top: false }); k.use('#59616a', FX.slate).hip(1, 19, s * 9, 8.4, 5.5, 7, 0, 0.4); k.push(-3.2, 0, s * 9, -Math.PI / 2); lancet(k, 0, 8, 2.2, 8.5, 0.35); lancet(k, 0, 1.2, 1.7, 5, 0.8); k.pop(); k.push(1, 0, s * 12.5, s > 0 ? 0 : Math.PI); lancet(k, 0, 6, 2.2, 9, 0.15); k.pop(); for (const e of [-3.2, 5.2]) { k.use(STONE, FX.stone).box(e, 0, s * 12.7, 1.3, 19.5, 1.6); pinnacle(k, e, 19.5, s * 12.7, 5, 1); } }
  for (const [y0, y1, t] of stages) {
    const w = W * t; k.use(STONE, FX.stone).box(0, y0, 0, w, y1 - y0, w, { taper: 0.985 }); k.use(LIGHT, FX.stone).box(0, y1 - 0.5, 0, w + 0.9, 0.55, w + 0.9, { bottom: true });
    for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const e = w / 2 - 0.2; k.use(STONE, FX.stone).box(a * e, y0, b * e, 2.6, y1 - y0 - 1.6, 2.6, { taper: 0.94 }); k.use(DARK, FX.stone).box(a * e, y1 - 1.6, b * e, 2.75, 0.3, 2.75, { bottom: true }); pinnacle(k, a * (e + 0.35), y1 - 1.3, b * (e + 0.35), 6.4, 1.3); }
  }
  for (let f = 0; f < 4; f++) {
    const ry = -Math.PI / 2 + (f * Math.PI) / 2; k.push(0, 0, 0, ry); const face = (t) => (W * t) / 2;
    k.push(0, 0, face(0.98)); if (f === 0) { // Westportal mit Wimperg und Rosette
      k.use(DARK, FX.stone).box(0, 0, 0.5, 7, 7.6, 1.4); for (let r = 0; r < 3; r++) { const w = 4.6 - r * 0.9, h = 6.6 - r * 0.8; k.use(['#ddd2ba', '#b7aa90', '#4a3424'][r], r === 2 ? FX.wood : FX.stone).face([[-w / 2, 0.2, 1.25 + r * 0.04], [w / 2, 0.2, 1.25 + r * 0.04], [w / 2, h * 0.6, 1.25 + r * 0.04], [0, h, 1.25 + r * 0.04], [-w / 2, h * 0.6, 1.25 + r * 0.04]]); }
      k.use(LIGHT, FX.stone).face([[-3.9, 7.3, 1.3], [3.9, 7.3, 1.3], [0, 12.2, 1.3]]).face([[3.9, 7.3, 0.4], [-3.9, 7.3, 0.4], [0, 12.2, 0.4]]); pinnacle(k, -3.7, 7.4, 0.8, 5, 0.9); pinnacle(k, 3.7, 7.4, 0.8, 5, 0.9);
    } else lancet(k, 0, 4.5, 3, 9, 0.7); k.pop();
    k.push(0, 0, face(0.945)); lancet(k, -1.5, 16.5, 1.7, 6.5, 0.75); lancet(k, 1.5, 16.5, 1.7, 6.5, 0.8);
    // Uhr
    k.use(DARK, FX.stone).push(0, 26, 0.1, 0, 1, Math.PI / 2).cyl(0, 0, 0, 2.15, 2.15, 0.2, 20).use('#f4ead0', FX.lamp, 0.9).cyl(0, 0.2, 0, 1.85, 1.85, 0.05, 20).pop(); k.use('#2b2620'); for (let h = 0; h < 12; h++) { const a = (h / 12) * TAU; k.push(Math.sin(a) * 1.55, 26 + Math.cos(a) * 1.55, 0.38, 0, 1, 0, -a).box(0, -0.18, 0, 0.12, 0.36, 0.04).pop(); } k.beam([0, 26, 0.42], [0.62, 26.75, 0.42], 0.18, 0.06).beam([0, 26, 0.42], [-0.35, 27.45, 0.42], 0.13, 0.06); k.pop();
    k.push(0, 0, face(0.885)); lancet(k, -1.75, 30.6, 2.1, 9.4, 0.9, '#2a2c2e'); lancet(k, 1.75, 30.6, 2.1, 9.4, 0.92, '#2a2c2e'); k.pop(); k.pop();
  }
  // Achteck und Helm
  k.use(STONE, FX.stone).lathe(0, 0, [[4.9, 41.5], [4.6, 53]], 8, { smooth: false, start: Math.PI / 8 }); k.use(LIGHT, FX.stone).lathe(0, 0, [[4.6, 52.6], [5.3, 53], [5.3, 53.5], [4.4, 53.5]], 8, { smooth: false, start: Math.PI / 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = a + Math.PI / 8; k.push(Math.sin(a) * 4.38, 0, Math.cos(a) * 4.38, a); lancet(k, 0, 43.4, 1.9, 8, 0.95, '#2a2c2e'); k.pop(); pinnacle(k, Math.sin(b) * 5.1, 43, Math.cos(b) * 5.1, 15, 0.85); }
  const cone = [[4.35, 53.5], [3.3, 60.5], [2.25, 68], [1.2, 76], [0.32, 84]]; k.use('#bfb294', FX.stone).lathe(0, 0, cone, 8, { smooth: false, start: Math.PI / 8 });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = a + Math.PI / 8; for (let c = 0; c < cone.length - 1; c++) { const p = cone[c], q = cone[c + 1], at = (r, y) => [Math.sin(b) * r, y, Math.cos(b) * r]; k.use(LIGHT, FX.stone).beam(at(p[0] + 0.05, p[1]), at(q[0] + 0.05, q[1]), 0.34); for (let t = 0; t < 4; t++) { const f = t / 4, r = p[0] + (q[0] - p[0]) * f + 0.28, y = p[1] + (q[1] - p[1]) * f; d.use(LIGHT, FX.stone).push(Math.sin(b) * r, y, Math.cos(b) * r, b).box(0, 0, 0, 0.34, 0.42, 0.4, { taper: 0.4 }).pop(); } if (c < 3) { const y = p[1] + 1.4, r = p[0] * 0.9 - 0.25; k.use('#4a463e').push(Math.sin(a) * r, 0, Math.cos(a) * r, a, 1).face([[-r * 0.2, y, 0.12], [r * 0.2, y, 0.12], [r * 0.17, y + 4, -0.38], [0, y + 5.2, -0.55], [-r * 0.17, y + 4, -0.38]]).pop(); } } }
  for (const y of [60.5, 68, 76]) { const r = 4.35 - ((y - 53.5) / 30.5) * 4.03; k.use(LIGHT, FX.stone).lathe(0, 0, [[r, y - 0.3], [r + 0.4, y], [r + 0.4, y + 0.3], [r - 0.1, y + 0.5]], 8, { smooth: false, start: Math.PI / 8 }); }
  k.use(LIGHT, FX.stone).lathe(0, 0, [[0.35, 83.6], [0.85, 84.6], [0.3, 85.4]], 8).use('#e8b83a', FX.metal).ball(0, 85.9, 0, 0.5, 8, 6).beam([0, 86.2, 0], [0, 89.6, 0], 0.18).beam([0, 88.3, -0.8], [0, 88.3, 0.8], 0.16); k.pop(); d.pop();
}

/** Altes Rathaus: Laubengang, Erker, Uhrturm mit Zwiebelhaube. */
function townHall(k, d) {
  const w = 16, dep = 10.5; for (let i = 0; i < 5; i++) for (const s of [1, -1]) k.use('#d9cbb0', FX.stone).push(-w / 2 + (i + 0.5) * (w / 5), 0, s * (dep / 2 - 0.3), s > 0 ? 0 : Math.PI).archWall(0, 0, 0, w / 5, 4, 0.6, 2.2, 3.2, { seg: 6, top: false }).pop();
  k.use('#8c7f69').box(0, 0, 0, w - 1.4, 4, dep - 3.4, { top: false }); k.use('#d98f6c').box(0, 4, 0, w, 7.4, dep); k.use('#f1e6cf').box(0, 3.9, 0, w + 0.5, 0.35, dep + 0.5, { bottom: true }).box(0, 11.2, 0, w + 0.9, 0.45, dep + 0.9, { bottom: true }).box(0, 7.6, 0, w + 0.2, 0.18, dep + 0.2, { bottom: true });
  for (const s of [0, Math.PI]) { k.push(0, 0, 0, s); k.windows(-w / 2 + 0.6, w / 2 - 0.6, 4.9, dep / 2, 6, 1.1, 1.9); k.windows(-w / 2 + 0.6, w / 2 - 0.6, 8.4, dep / 2, 6, 1.1, 1.7, { arched: true }); k.pop(); k.push(0, 0, 0, s + Math.PI / 2); k.windows(-dep / 2 + 0.6, dep / 2 - 0.6, 4.9, w / 2, 3, 1.1, 1.9); k.windows(-dep / 2 + 0.6, dep / 2 - 0.6, 8.4, w / 2, 3, 1.1, 1.7); k.pop(); }
  k.use('#a5503a', FX.tiles).hip(0, 11.6, 0, w, 5.6, dep, 6, 0.6);
  // Uhrturm
  k.use('#e3a583').box(0, 11, 0, 4.2, 11.5, 4.2); for (const y of [16.8, 22.2]) k.use('#f1e6cf').box(0, y, 0, 4.9, 0.35, 4.9, { bottom: true });
  for (let f = 0; f < 4; f++) { k.push(0, 0, 0, (f * Math.PI) / 2); k.use('#f4ead0', FX.lamp, 0.9).push(0, 19.6, 2.1, 0, 1, Math.PI / 2).cyl(0, 0, 0, 1.3, 1.3, 0.08, 14).pop(); k.use('#2b2620').beam([0, 19.6, 2.24], [0.5, 20, 2.24], 0.14, 0.05).beam([0, 19.6, 2.24], [-0.2, 20.6, 2.24], 0.1, 0.05); k.pop(); }
  k.use('#6fae9a', FX.slate).lathe(0, 0, [[3.2, 22.5], [2.7, 23.6], [2.9, 24.8], [2.2, 26.4], [1.0, 27.4], [1.0, 28.8], [1.35, 29.4], [0.8, 30.6], [0.08, 33]], 8).use('#e8b83a', FX.metal).ball(0, 33, 0, 0.28, 6, 4).beam([0, 33, 0], [0, 34.6, 0], 0.08);
  for (const s of [-1, 1]) d.use(s > 0 ? '#c8402f' : '#f4f1e8').face([[s * 5, 5, dep / 2 + 0.4], [s * 5 + 1, 5, dep / 2 + 0.5], [s * 5 + 1, 10, dep / 2 + 0.4], [s * 5, 10, dep / 2 + 0.4]]);
}

/** Pestsäule: Wolkenpfeiler mit Figuren und Strahlenkranz. */
function plagueColumn(k) {
  k.use('#c9bfab', FX.stone); for (let i = 0; i < 3; i++) k.lathe(0, 0, [[3.4 - i * 0.6, i * 0.28], [3.4 - i * 0.6, (i + 1) * 0.28], [0, (i + 1) * 0.28]], 6, { smooth: false }); k.box(0, 0.84, 0, 2, 2.6, 2, { taper: 0.9 }).box(0, 3.4, 0, 2.3, 0.3, 2.3, { bottom: true });
  k.use('#d8cfbc', FX.stone); for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.75 - i * 0.026; k.ball(Math.cos(a) * r * 0.75, 4 + i * 0.46, Math.sin(a) * r * 0.75, r, 6, 4, 0.8); } k.use('#e8b83a', FX.metal); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; k.beam([0, 12.2, 0], [Math.cos(a) * 1.25, 12.2 + Math.sin(a) * 1.25, 0], 0.1); } k.ball(0, 12.2, 0, 0.5, 8, 6); for (let i = 0; i < 3; i++) statue(k, Math.cos(i * 2.094) * 2.3, 0.84, Math.sin(i * 2.094) * 2.3, { scale: 0.55, turn: i });
}

function fountain(k) { k.use('#b9b2a4', FX.stone).lathe(0, 0, [[3.5, 0], [3.5, 0.3], [2.9, 0.3], [2.9, 1.0], [3.05, 1.05], [2.6, 1.05], [2.6, 0.5]], 12).use('#5fa0ad', FX.pool).cyl(0, 0.7, 0, 2.62, 2.62, 0.08, 12).use('#c9bfab', FX.stone).lathe(0, 0, [[0.7, 0.4], [0.4, 1.6], [0.35, 2.3], [1.4, 2.8], [1.45, 3], [1.1, 3]], 10).use('#7fb8c4', FX.pool).cyl(0, 2.9, 0, 1.15, 1.15, 0.05, 10); statue(k, 0, 1.6, 0, { scale: 0.8, tone: '#6fae9a' }); }

export function buildCathedralSquare(x, block) {
  const { g, k, d, layout, rng, props } = x, q = block.corners, ry = turnOf(q), P = (u, v) => quadPoint(q, u, v);
  g.set('#c2b49a', SURF.square).poly(q, LIFT, { frame: frameOf(q[0], q[1]) });
  const c = P(0.53, 0.55); k.at(c.x, LIFT, c.z, ry, () => { d.push(c.x, LIFT, c.z, ry); buildCathedral(k, d); d.pop(); });
  const ux = { x: Math.cos(ry), z: -Math.sin(ry) }, uz = { x: Math.sin(ry), z: Math.cos(ry) }; for (let a = -30; a <= 30; a += 4) for (let b = -16; b <= 16; b += 4) { const p = along(along(c, ux, a), uz, b); if (Math.abs(b) < 14 || Math.abs(a - 9.5) < 7) layout.claim(p.x, p.z, 3); }
  const h = P(0.83, 0.13); k.at(h.x, LIFT, h.z, ry, () => { d.push(h.x, LIFT, h.z, ry); townHall(k, d); d.pop(); }); for (const t of [-6, -2, 2, 6]) { const p = along(h, ux, t); layout.claim(p.x, p.z, 6); }
  const s = P(0.13, 0.17), f = P(0.45, 0.13); k.at(s.x, LIFT, s.z, 0, plagueColumn); layout.claim(s.x, s.z, 4); k.at(f.x, LIFT, f.z, 0, fountain); layout.claim(f.x, f.z, 4);
  // Markt im Südwesten, Schanigärten am Nordrand, Bäume
  for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const p = P(0.09 + i * 0.075, 0.87 + r * 0.075); put(x, 'stand', p, ry + (r ? 0 : Math.PI), ['#c8402f', '#3f7a5a', '#2f5f8f', '#d99a2a'][(i + r) % 4], 1.5); }
  for (let i = 0; i < 5; i++) for (let r = 0; r < 2; r++) put(x, 'cafe', P(0.2 + i * 0.05, 0.05 + r * 0.055), rng() * 6, '#d8b25a', 1.3);
  for (let i = 0; i < 6; i++) put(x, 'cafe', P(0.58 + i * 0.055, 0.91), rng() * 6, '#b8463a', 1.3);
  for (const [u, v] of [[0.04, 0.32], [0.045, 0.44], [0.05, 0.7], [0.96, 0.4], [0.965, 0.52], [0.97, 0.64], [0.965, 0.76], [0.6, 0.06]]) tree(x, 'linde', P(u, v), 0.72, 1.5);
  for (const [u, v, t] of [[0.09, 0.38, 1], [0.1, 0.62, 1], [0.92, 0.46, -1], [0.93, 0.58, -1]]) put(x, 'bank', P(u, v), ry + (t * Math.PI) / 2, undefined, 0.6);
  for (const [u, v] of [[0.03, 0.03], [0.34, 0.03], [0.65, 0.025], [0.97, 0.26], [0.03, 0.55], [0.3, 0.8], [0.55, 0.97], [0.97, 0.95], [0.78, 0.86], [0.27, 0.27], [0.67, 0.22]]) { const p = P(u, v); props.add('laterne', p.x, LIFT, p.z, ry); }
}

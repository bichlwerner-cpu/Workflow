/**
 * Drei Donaubrücken: Eisenfachwerk (Lindengasse), steinerne Bogenbrücke mit Heiligenfiguren (Rathausplatz), Schrägseilbrücke (Bahnhofplatz).
 * Fahrbahn und Gehsteige liefert das Straßennetz; hier entstehen Tragwerk, Pfeiler, Geländer und Schmuck.
 * Lokales System: z läuft von Nord- nach Südufer, x quer zur Fahrbahn, Ursprung auf dem Nordufer in Straßenmitte.
 */
import { FX } from './kit.js';
import { LIFT, dist, sub, unit } from './layout.js';
import { WALL } from './river.js';

const HALF = 8.15; // halbe Breite samt Kappe

/** Steinfigur auf Sockel. */
export function statue(k, x, y, z, { tone = '#a8a294', scale = 1, turn = 0 } = {}) {
  k.push(x, y, z, turn, scale); k.use('#bdb4a2', FX.stone).box(0, 0, 0, 1.1, 1.5, 1.1).box(0, 1.5, 0, 1.3, 0.16, 1.3);
  k.use(tone).lathe(0, 0, [[0.46, 1.66], [0.4, 2.3], [0.3, 2.9], [0.36, 3.2], [0.14, 3.42]], 7).ball(0, 3.62, 0, 0.19, 6, 4); k.beam([0.3, 3.1, 0], [0.5, 2.5, 0.3], 0.15).beam([-0.3, 3.1, 0], [-0.42, 3.5, 0.25], 0.14); return k.pop();
}

/** Bogenreihe quer zur Fahrbahn: Stirnwände, Gewölbe, Pfeiler. */
function arches(k, z0, z1, n, pier, yBase, crown, yTop) {
  const span = (z1 - z0 - pier * (n - 1)) / n, seg = 10;
  for (let a = 0; a < n; a++) {
    const s = z0 + a * (span + pier), pts = Array.from({ length: seg + 1 }, (_, i) => { const t = (i / seg) * 2 - 1; return [s + (t * 0.5 + 0.5) * span, yBase + (crown - yBase) * Math.pow(1 - Math.pow(Math.abs(t), 2.3), 0.5)]; });
    for (let i = 0; i < seg; i++) {
      const [p, q] = [pts[i], pts[i + 1]];
      k.use('#b9ad97', FX.stone); k.face([[HALF, q[1], q[0]], [HALF, p[1], p[0]], [HALF, yTop, p[0]], [HALF, yTop, q[0]]]); k.face([[-HALF, p[1], p[0]], [-HALF, q[1], q[0]], [-HALF, yTop, q[0]], [-HALF, yTop, p[0]]]);
      k.use('#857b6b', FX.stone).face([[-HALF, p[1], p[0]], [HALF, p[1], p[0]], [HALF, q[1], q[0]], [-HALF, q[1], q[0]]]);
      // Bogenkranz
      for (const x of [HALF, -HALF]) k.use('#d2c6ae').beam([x, p[1] + 0.18, p[0]], [x, q[1] + 0.18, q[0]], 0.16, 0.36);
    }
    if (a < n - 1) {
      const c = s + span + pier / 2, w = pier / 2; k.use('#aea28d', FX.stone).box(0, yBase - 3.5, c, HALF * 2, yTop - yBase + 3.5, pier, { top: false });
      for (const x of [1, -1]) { k.prism([[x * HALF, c - w], [x * (HALF + 2.6), c], [x * HALF, c + w]], yBase - 3.5, yBase + 2.1, { cap: false }); k.use('#c6baa3').face(x > 0 ? [[HALF, yBase + 2.1, c + w], [HALF + 2.6, yBase + 2.1, c], [HALF, yBase + 3.7, c]] : [[-HALF, yBase + 2.1, c - w], [-HALF - 2.6, yBase + 2.1, c], [-HALF, yBase + 3.7, c]]).face(x > 0 ? [[HALF + 2.6, yBase + 2.1, c], [HALF, yBase + 2.1, c - w], [HALF, yBase + 3.7, c]] : [[-HALF - 2.6, yBase + 2.1, c], [-HALF, yBase + 2.1, c + w], [-HALF, yBase + 3.7, c]]).use('#aea28d', FX.stone); }
    }
  }
  return Array.from({ length: n - 1 }, (_, a) => z0 + (a + 1) * span + a * pier + pier / 2);
}

function stoneBridge(k, L, y) {
  const z0 = WALL - 0.4, z1 = L - WALL + 0.4, piers = arches(k, z0, z1, 4, 3.2, y - 0.4, -0.95, LIFT - 0.02);
  for (const x of [1, -1]) {
    const m = x * 7.8; k.use('#cabfa8', FX.stone).box(m, LIFT, L / 2, 0.5, 0.95, z1 - z0).use('#d8cdb7').box(m, LIFT + 0.95, L / 2, 0.68, 0.16, z1 - z0, { bottom: true }).box(x * (HALF + 0.12), LIFT - 0.55, L / 2, 0.5, 0.3, z1 - z0, { bottom: true });
    piers.forEach((z, i) => { k.use('#bfb39c', FX.stone).box(x * (HALF + 0.55), LIFT - 1.2, z, 1.5, 2.15, 2.6, { taper: 1, bottom: true }); statue(k, x * (HALF + 0.55), LIFT + 0.95, z, { turn: x > 0 ? Math.PI / 2 : -Math.PI / 2, scale: 0.95, tone: i === 1 ? '#6fae9a' : '#a39c8d' }); });
    for (const z of [z0 + 0.9, z1 - 0.9]) { k.use('#c6baa3', FX.stone).box(x * 8.1, LIFT, z, 1.7, 3.4, 1.7).use('#d8cdb7').box(x * 8.1, LIFT + 3.4, z, 2.1, 0.25, 2.1, { bottom: true }).use('#6fae9a').hip(x * 8.1, LIFT + 3.65, z, 1.9, 1.3, 1.9); }
  }
  return piers.map((z) => [z, 3.4]);
}

function trussBridge(k, d, L, y) {
  const z0 = WALL - 0.4, z1 = L - WALL + 0.4, n = 11, step = (z1 - z0) / n, H = 7.4, tone = '#4f7466', X = 8.35;
  k.use('#6e7270', FX.metal).box(0, -0.95, L / 2, HALF * 2, 1.05, z1 - z0, { bottom: true, top: false });
  k.use(tone, FX.metal); for (let i = 0; i <= n * 2; i++) k.box(0, -1.5, z0 + (i * step) / 2, HALF * 2, 0.5, 0.35, { bottom: true });
  const rise = (i) => (i === 0 || i === n ? 0 : H * (0.72 + 0.28 * Math.sin((i / n) * Math.PI)));
  for (const s of [1, -1]) {
    const x = s * X, at = (i, up) => [x, up ? LIFT + rise(i) : -0.35, z0 + i * step];
    k.use(tone, FX.metal).box(x, -0.95, L / 2, 0.5, 1.2, z1 - z0, { bottom: true });
    for (let i = 0; i < n; i++) { k.beam(at(i, true), at(i + 1, true), 0.5, 0.55); if (i > 0) k.beam(at(i, false), at(i, true), 0.34); if (i > 0 && i < n - 1) { k.beam(at(i, i < n / 2 ? true : false), at(i + 1, i < n / 2 ? false : true), 0.28); d.use(tone, FX.metal).beam(at(i, i < n / 2 ? false : true), at(i + 1, i < n / 2 ? true : false), 0.14); } }
    d.use('#3f5a50', FX.metal); for (const h of [0.5, 0.95]) d.box(s * 7.8, LIFT + h, L / 2, 0.08, 0.08, z1 - z0, { bottom: true });
  }
  for (let i = 1; i < n; i++) { const h = LIFT + rise(i), z = z0 + i * step; k.use(tone, FX.metal).beam([-X, h, z], [X, h, z], 0.3, 0.45); for (const s of [1, -1]) k.beam([s * X, h - 1.7, z], [s * (X - 1.9), h, z], 0.2); if (i < n - 1) { const h2 = LIFT + rise(i + 1); d.use(tone, FX.metal).beam([-X, h, z], [X, h2, z + step], 0.14).beam([X, h, z], [-X, h2, z + step], 0.14); } }
  // Portale und Pfeiler
  for (const z of [z0 + 0.4, z1 - 0.4]) for (const s of [1, -1]) k.use('#b9ad97', FX.stone).box(s * 9.2, LIFT, z, 1.9, 4.6, 2.2).use('#d2c6ae').box(s * 9.2, LIFT + 4.6, z, 2.4, 0.35, 2.7, { bottom: true }).use('#8c4a38', FX.tiles).hip(s * 9.2, LIFT + 4.95, z, 2.2, 1.5, 2.5);
  const piers = [z0 + step * 3.5, z1 - step * 3.5];
  for (const z of piers) { k.use('#a79b86', FX.stone).prism([[-10.5, z], [-9, z - 1.5], [9, z - 1.5], [10.5, z], [9, z + 1.5], [-9, z + 1.5]], y - 3.5, -1.8, { cap: false }); k.use('#c6baa3').prism([[-10.9, z], [-9.2, z - 1.9], [9.2, z - 1.9], [10.9, z], [9.2, z + 1.9], [-9.2, z + 1.9]], -1.8, -1.2); }
  return piers.map((z) => [z, 3]);
}

function cableBridge(k, d, L, y) {
  const z0 = WALL - 0.4, z1 = L - WALL + 0.4, zp = z0 + (z1 - z0) * 0.42, H = 40, white = '#e6eaec';
  k.use('#c3c9cc').box(0, -1.25, L / 2, HALF * 2 + 0.8, 1.3, z1 - z0, { bottom: true, top: false }); k.use(white, FX.metal);
  for (const s of [1, -1]) {
    k.box(s * 8.35, -0.75, L / 2, 0.6, 0.92, z1 - z0, { bottom: true });
    // A-Pylon: Beine neigen sich über der Fahrbahn zueinander
    const leg = (t) => [s * (9.6 - 8.3 * Math.pow(t, 1.1)), y - 0.5 + (H - y) * t, zp]; for (let i = 0; i < 8; i++) k.beam(leg(i / 8), leg((i + 1) / 8 + 0.004), 1.5 - i * 0.07, 1.9 - i * 0.08);
    for (let i = 1; i <= 9; i++) for (const side of [-1, 1]) { const reach = side < 0 ? zp - z0 - 0.6 : z1 - zp - 0.6, top = [s * 1.55, H * (0.62 + 0.036 * i), zp], foot = [s * 8.35, 0.2, zp + (side * reach * i) / 9]; d.use('#dfe5e8', FX.metal).beam(top, foot, 0.16); }
    d.use('#9fb0b8', FX.metal); for (const h of [0.55, 1.05]) d.box(s * 7.85, LIFT + h, L / 2, 0.06, 0.07, z1 - z0, { bottom: true });
  }
  k.use(white, FX.metal).box(0, H * 0.58, zp, 5.4, 1.4, 1.5, { bottom: true }).box(0, H * 0.86, zp, 2.4, 6.4, 1.6).use('#e8402f', FX.lamp).ball(0, H + 1.1, zp, 0.4, 6, 4);
  k.use('#9aa1a3', FX.stone).prism([[-12, zp], [-10.5, zp - 2.6], [10.5, zp - 2.6], [12, zp], [10.5, zp + 2.6], [-10.5, zp + 2.6]], y - 3, y + 1.3);
  return [[zp, 4.2]];
}

/** Baut alle Brücken; gibt Pfeilerpositionen für den Schaum im Wasser zurück. */
export function buildBridges(k, d, layout) {
  const foam = [], y = layout.river;
  layout.bridges.forEach((s, i) => {
    const a = layout.node(...s.a), b = layout.node(...s.b), L = dist(a, b), dir = unit(sub(b, a)), ry = Math.atan2(dir.x, dir.z); let piers;
    k.push(a.x, 0, a.z, ry); d.push(a.x, 0, a.z, ry); piers = [trussBridge, stoneBridge, cableBridge][i](k, ...(i === 1 ? [] : [d]), L, y); k.pop(); d.pop();
    for (const [z, r] of piers) foam.push([a.x + dir.x * z, a.z + dir.z * z, r]);
  });
  return foam;
}

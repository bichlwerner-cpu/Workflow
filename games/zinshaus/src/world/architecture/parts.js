/** Bauteile, aus denen alle Stile zusammengesetzt werden: Fenster, Gesimse, Balkone, Geschäfte, Portale, Erker, Kleinteile. */
import { K, W, SHOP_SIGNS } from './kinds.js';
import { shiftFrame, sideFrame, shade, mixColor, FACE } from './geo.js';

const r05 = (x) => Math.round(x * 20) / 20;
const { FRONT, TOP, BOTTOM, LEFT, RIGHT } = FACE;
export const SIDES = FRONT | LEFT | RIGHT;

/** Bogenumriss (Rundbogen) im Fassadenrahmen. */
function archPoints(u0, v0, w, h, seg = 7) {
  const r = w / 2, cy = v0 + h - r, pts = [[u0, v0], [u0 + w, v0]];
  for (let i = 0; i <= seg; i++) { const a = (Math.PI * i) / seg; pts.push([u0 + r + Math.cos(a) * r, cy + Math.sin(a) * r]); }
  return pts;
}
export function ovalPoints(u, v, a, b, seg = 10) { return Array.from({ length: seg }, (_, i) => [u + Math.cos((i / seg) * 6.2832) * a, v + Math.sin((i / seg) * 6.2832) * b]); }

/** Fenster, Mitte u, Unterkante v. unit: Wohnung (0..63), gleiche Wohnung = gemeinsames Licht. */
export function win(H, F, u, v, w, h, type, color = '#f3efe6', { off = 0.02, layer = 2, unit = 0, n = 0 } = {}) {
  w = r05(w); h = r05(h); const g = H.g;
  g.set(K.WIN + type, color, { a: w * 20, b: h * 20, seed: ((unit & 63) << 2) | (n & 3), layer });
  if (type === W.ARCH || type === W.ARCHSHOP) g.poly(F, archPoints(u - w / 2, v, w, h), off, u - w / 2, v);
  else if (type === W.OVAL) g.poly(F, ovalPoints(u, v + h / 2, w / 2, h / 2, 12), off, u - w / 2, v);
  else g.panel(F, u - w / 2, u + w / 2, v, v + h, off);
}
/** Faschen: gemalter Rahmen mit Licht- und Schattenkante um eine Öffnung. */
export function surround(H, F, u, v, w, h, color, pad = 0.17, off = 0.02) {
  w = r05(w + pad * 2); h = r05(h + pad * 2); H.g.set(K.MOLD, color, { a: w * 20, b: h * 20 }); H.g.layer = 1; H.g.panel(F, u - w / 2, u + w / 2, v - pad, v - pad + h, off);
}
export function sill(H, F, u, v, w, color, d = 0.16) { const g = H.g; g.level = 1; g.set(K.PLAIN, color); g.box(F, u - w / 2, u + w / 2, v - 0.12, v, 0, d, FRONT | TOP | BOTTOM | LEFT | RIGHT); g.level = 0; }

const LINTEL = [[0, 0], [0.09, 0.04], [0.09, 0.14], [0.26, 0.22], [0.26, 0.3], [0, 0.34]];
/** Verdachung: 'flat' Gesims, 'tri' Dreiecksgiebel, 'seg' Segmentgiebel, 'key' Schlussstein, 'none'. */
export function hood(H, F, u, v, w, kind, color) {
  if (kind === 'none') return; const g = H.g; g.level = 1; g.set(K.PLAIN, color); const a = w / 2;
  if (kind === 'key') { g.prism(F, [[u - 0.13, v - 0.1], [u + 0.13, v - 0.1], [u + 0.2, v + 0.34], [u - 0.2, v + 0.34]], 0, 0.14); g.level = 0; return; }
  g.prof(F, u - a, u + a, v, LINTEL);
  if (kind !== 'flat') {
    const top = v + 0.32, pts = kind === 'tri' ? [[u - a, top], [u + a, top], [u, top + w * 0.24]] : [[u - a, top], [u + a, top], ...[1, 2, 3, 4].map((i) => { const t = Math.PI * (i / 5); return [u + Math.cos(t) * a * 1.0, top + Math.sin(t) * w * 0.21]; })];
    g.prism(F, pts, 0, 0.24);
    g.level = 2; g.set(K.PLAIN, color, { ao: 0.55, layer: 1 }); g.poly(F, pts.map(([x, y]) => [u + (x - u) * 0.72, top + 0.07 + (y - top) * 0.62]), 0.245);
  }
  g.level = 2; g.set(K.PLAIN, color); for (const s of [-1, 1]) g.box(F, u + s * (a - 0.18) - 0.07, u + s * (a - 0.18) + 0.07, v - 0.34, v + 0.05, 0, 0.17, SIDES | BOTTOM);
  g.level = 0;
}
export function shutters(H, F, u, v, w, h, color) {
  const g = H.g, sw = r05(w * 0.52); h = r05(h);
  g.set(K.LOUVER, color, { a: sw * 20, b: h * 20, layer: 3 }); for (const s of [-1, 1]) { const c = u + s * (w / 2 + sw / 2 + 0.03); g.panel(F, c - sw / 2, c + sw / 2, v, v + h, 0.07); }
  g.level = 2; g.set(K.PLAIN, shade(color, 0.7)); for (const s of [-1, 1]) { const c = u + s * (w / 2 + sw / 2 + 0.03); g.box(F, c - sw / 2, c + sw / 2, v, v + h, 0, 0.068, TOP | BOTTOM | LEFT | RIGHT); } g.level = 0;
}
export function flowerBox(H, F, u, v, w, d = 0.3) {
  const g = H.g; g.level = 2; g.set(K.PLAIN, '#7a4a32'); g.box(F, u - w / 2, u + w / 2, v, v + 0.2, 0.05, d);
  g.set(K.FLOWERS, '#c04040', { seed: H.r(77, Math.round(u * 9 + v * 31)) * 255 }); g.box(F, u - w / 2 - 0.05, u + w / 2 + 0.05, v + 0.16, v + 0.46, 0.04, d + 0.1); g.level = 0;
}

/** Geländer im durchbrochenen Netz. */
export function rail(H, F, u0, u1, v, h, w, color = '#2c2e31', kind = K.RAIL) {
  const c = H.c; c.set(kind, color, { a: 40, b: h * 20 }); c.panel(F, u0, u1, v, v + h, w);
}
export function railBox(H, F, u0, u1, v, h, d, color, kind) {
  rail(H, F, u0, u1, v, h, d, color, kind); for (const [u, s] of [[u0, -1], [u1, 1]]) { const S = sideFrame(F, u, 0, d, s); rail(H, S, 0, S.L, v, h, 0, color, kind); }
}
/** Balkon mit Platte und Brüstung. rail: K.RAIL | K.RAILPLAIN | 'glass' | 'panel' */
export function balcony(H, F, u, w, v, d, { slab = '#d8d2c5', kind = K.RAIL, color = '#2c2e31', h = 1.05, consoles = false, thick = 0.18 } = {}) {
  const g = H.g, a = u - w / 2, b = u + w / 2;
  g.set(K.PLAIN, slab); g.box(F, a, b, v - thick, v, 0, d);
  if (kind === 'glass' || kind === 'panel') {
    g.set(kind === 'glass' ? K.GLASSRAIL : K.PLAIN, color); g.box(F, a, b, v + 0.04, v + h, d - 0.06, d, FRONT | FACE.BACK | TOP); g.box(F, a, a + 0.05, v + 0.04, v + h, 0, d, LEFT | RIGHT); g.box(F, b - 0.05, b, v + 0.04, v + h, 0, d, LEFT | RIGHT);
    if (kind === 'glass') { g.level = 2; g.set(K.METAL, '#c9cdd0'); g.box(F, a, b, v + h, v + h + 0.05, d - 0.08, d + 0.02); g.level = 0; }
  } else { H.c.level = 0; railBox(H, F, a + 0.03, b - 0.03, v, h, d - 0.05, color, kind); }
  if (consoles) { g.level = 1; g.set(K.PLAIN, slab); for (const x of [a + 0.25, b - 0.25]) g.prism(F, [[x - 0.1, v - thick - 0.55], [x + 0.1, v - thick - 0.55], [x + 0.1, v - thick], [x - 0.1, v - thick]], 0, d * 0.55); g.level = 0; }
}

/** Haustor mit Bogen, Gewände und Hausnummer im blauen Email. */
export function portal(H, F, u, { w = 1.8, h = 3.1, trim = '#e9e1d2', door = '#4a2f1f', arch = true, hoodKind = 'flat', number = true } = {}) {
  const g = H.g, a = w / 2; w = r05(w); h = r05(h);
  g.set(K.PLAIN, trim); for (const s of [-1, 1]) g.box(F, u + s * (a + 0.22) - 0.2, u + s * (a + 0.22) + 0.2, H.skirt, h + 0.05, 0, 0.2, SIDES);
  g.level = 1; for (const s of [-1, 1]) { g.box(F, u + s * (a + 0.22) - 0.27, u + s * (a + 0.22) + 0.27, h - 0.15, h + 0.08, 0, 0.29); g.box(F, u + s * (a + 0.22) - 0.27, u + s * (a + 0.22) + 0.27, H.skirt, 0.5, 0, 0.29, SIDES | TOP); } g.level = 0;
  g.set(K.MOLD, trim, { a: (w + 0.1) * 20, b: (h + 0.35) * 20, layer: 1 }); g.panel(F, u - a - 0.05, u + a + 0.05, 0, h + 0.35, 0.03);
  g.set(K.DOOR, door, { a: w * 20, b: h * 20, layer: 2, ao: 0.92 }); if (arch) g.poly(F, archPoints(u - a, 0, w, h), 0.035, u - a, 0); else g.panel(F, u - a, u + a, 0, h, 0.035);
  hood(H, F, u, h + 0.3, w + 1.1, hoodKind, trim);
  g.level = 1; g.set(K.PLAIN, '#a9a294'); g.box(F, u - a - 0.3, u + a + 0.3, H.skirt, 0.02, 0, 0.5); g.box(F, u - a - 0.3, u + a + 0.3, H.skirt, -0.1, 0.5, 0.85); g.level = 0;
  if (number) { g.level = 1; g.set(K.SIGN, '#1d3f94', { a: 32 + Math.min(111, H.data.number - 1), b: 1, layer: 1 }); g.sign(F, u + a + 0.62, u + a + 1.12, 2.05, 2.55, 0.05); g.level = 0; }
}

const SHOP_COLORS = ['#23483b', '#5a1f27', '#243a5e', '#2b2b2d', '#6b4a2b', '#3d5a50', '#7a2f22', '#ded3bb'];
const AWNINGS = ['#9c2f2a', '#2f5d4a', '#2c4a7c', '#b5803a', '#7a3550'];
/** Geschäftsfront von u0 bis u1. */
export function shopfront(H, F, u0, u1, h, idx, { awning = 0.6 } = {}) {
  const g = H.g, color = H.pick(SHOP_COLORS, 40, idx), w = u1 - u0, light = color === '#ded3bb';
  g.set(K.WOOD, color, { a: 0 }); g.box(F, u0, u1, H.skirt, h, 0, 0.1, SIDES | TOP);
  const doorLeft = H.chance(0.5, 41, idx), dw = Math.min(1.15, w * 0.32), gw = w - dw - 0.5, du = doorLeft ? u0 + 0.17 + dw / 2 : u1 - 0.17 - dw / 2, gu = doorLeft ? u1 - 0.17 - gw / 2 : u0 + 0.17 + gw / 2, unit = 40 + idx;
  win(H, F, gu, 0.35, gw, h - 1.15, W.SHOP, shade(color, light ? 0.8 : 1.35), { off: 0.105, unit, n: 1 });
  win(H, F, du, 0.02, dw, h - 0.82, W.FRENCH, shade(color, light ? 0.8 : 1.35), { off: 0.105, unit, n: 2 });
  g.set(K.PLAIN, shade(color, 0.85)); g.box(F, u0 - 0.06, u1 + 0.06, h - 0.72, h, 0.1, 0.2);
  const sw = Math.min(w - 0.1, 3.4), name = Math.floor(H.r(42, idx) * SHOP_SIGNS.length); g.set(K.SIGN, color, { a: name, b: light ? 2 : H.r(43, idx) > 0.5 ? 1 : 0, layer: 1 }); g.sign(F, (u0 + u1 - sw) / 2, (u0 + u1 + sw) / 2, h - 0.7, h - 0.02, 0.2);
  g.level = 1; g.set(K.PLAIN, '#9b9488'); g.box(F, u0, u1, H.skirt, 0.3, 0.1, 0.17, SIDES | TOP); g.set(K.PLAIN, shade(color, 1.1)); g.prof(F, u0 - 0.1, u1 + 0.1, h, [[0, 0], [0.24, 0], [0.24, 0.08], [0, 0.14]]); g.level = 0;
  if (H.chance(awning, 44, idx)) {
    const y = h - 0.74, out = 1.45, drop = 0.75, tint = H.pick(AWNINGS, 45, idx), a = u0 + 0.05, b = u1 - 0.05, l = Math.hypot(out, drop);
    g.set(K.AWNING, tint, { a: 0.55 * 50 }); g.fan([[...g.at(F, a, y, 0.2), a, 0], [...g.at(F, b, y, 0.2), b, 0], [...g.at(F, b, y - drop, out), b, l], [...g.at(F, a, y - drop, out), a, l]], (F.nx * drop) / l, out / l, (F.nz * drop) / l);
    g.box(F, a, b, y - drop - 0.26, y - drop, out - 0.01, out, FRONT);
    g.level = 1; g.ao = 0.5; g.fan([[...g.at(F, a, y, 0.2), a, 0], [...g.at(F, b, y, 0.2), b, 0], [...g.at(F, b, y - drop, out), b, l], [...g.at(F, a, y - drop, out), a, l]], (-F.nx * drop) / l, -out / l, (-F.nz * drop) / l); g.box(F, a, b, y - drop - 0.26, y - drop, out - 0.01, out, FACE.BACK);
    g.level = 2; g.set(K.METAL, '#4a4a4a'); for (const u of [a + 0.04, b - 0.04]) g.beam(g.at(F, u, y - drop - 0.05, out - 0.05), g.at(F, u, y - drop - 0.35, 0.12), 0.02); g.level = 0;
  } else { // Nasenschild und Laterne
    g.level = 2; g.set(K.METAL, '#2b2b2b'); g.beam(g.at(F, u1 - 0.2, h + 0.62, 0), g.at(F, u1 - 0.2, h + 0.62, 1.0), 0.025); g.set(K.PLAIN, color); g.box(F, u1 - 0.23, u1 - 0.17, h - 0.05, h + 0.52, 0.32, 0.92); g.set(K.PLAIN, light ? '#5b4a32' : '#d9b45a'); g.box(F, u1 - 0.24, u1 - 0.16, h + 0.08, h + 0.39, 0.45, 0.79, LEFT | RIGHT); g.level = 0;
  }
}
/** Schanigarten: Tische, Sessel, Schirm. */
export function terrace(H, F, u, n = 2) {
  const g = H.g; g.level = 2;
  for (let i = 0; i < n; i++) {
    const p = g.at(F, u + i * 2.3, 0, 2.1), G = (dx, dz) => [p[0] + F.tx * dx + F.nx * dz, p[2] + F.tz * dx + F.nz * dz], rot = Math.atan2(F.tz, F.tx);
    g.set(K.PLAIN, '#efe9dc'); g.lathe(...G(0, 0), [[0.04, 0], [0.04, 0.72], [0.42, 0.72], [0.42, 0.76], [0, 0.76]], 6);
    g.set(K.PLAIN, '#7a5230'); for (const s of [-0.72, 0.72]) { const c = G(s, 0); g.block(c[0], 0, c[1], 0.42, 0.45, 0.42, rot); const b = G(s + Math.sign(s) * 0.2, 0); g.block(b[0], 0.45, b[1], 0.05, 0.45, 0.42, rot); }
    if ((i + H.seed) % 2) { g.set(K.AWNING, H.pick(AWNINGS, 46), { a: 40 }); g.lathe(...G(0, 0), [[1.3, 2.05], [0, 2.6]], 8, 0, 6.2832, false); g.set(K.PLAIN, '#ddd'); g.beam([p[0], 0, p[2]], [p[0], 2.5, p[2]], 0.03); }
  }
  g.level = 0;
}

export const CORNICE = {
  rich: [[0, 0], [0.12, 0.05], [0.12, 0.3], [0.3, 0.42], [0.62, 0.52], [0.7, 0.62], [0.7, 0.84], [0.82, 0.95], [0.82, 1.05], [0, 1.12]],
  plain: [[0, 0], [0.14, 0.1], [0.14, 0.26], [0.46, 0.4], [0.46, 0.58], [0, 0.66]],
  band: [[0, 0], [0.1, 0.03], [0.17, 0.14], [0.17, 0.25], [0, 0.3]],
  thin: [[0, 0], [0.08, 0.02], [0.08, 0.14], [0, 0.18]],
  eave: [[0, 0], [0.34, 0.16], [0.34, 0.3], [0, 0.34]],
};
/** Konsolen unter dem Hauptgesims. */
export function consoles(H, F, u0, u1, v, step, color, d = 0.52, h = 0.42) {
  const g = H.g, n = Math.max(2, Math.round((u1 - u0) / step)); g.level = 2; g.set(K.PLAIN, color);
  for (let i = 0; i < n; i++) { const u = u0 + ((i + 0.5) * (u1 - u0)) / n; g.box(F, u - 0.11, u + 0.11, v - h, v, 0, d, SIDES | BOTTOM); } g.level = 0;
}
export function downpipe(H, F, u, v0, v1, color = '#8b8f8d') { const g = H.g; g.level = 1; g.set(K.METAL, color); g.box(F, u - 0.06, u + 0.06, v0, v1, 0.02, 0.14, SIDES); g.level = 0; }

/** Erker über mehrere Geschoße mit Kragsteinen und eigenem Dach oder Balkon. */
export function erker(H, F, u, w, from, to, d, { wall, kind = K.STUCCO, trim, winColor, type = W.CASE, wh = 2.1, roofColor = '#6fae9a', topBalcony = false, ornament = null, single = false }) {
  const g = H.g, lv = H.levels, y0 = lv[from].v - 0.05, y1 = lv[to].v + lv[to].h, E = shiftFrame(F, u - w / 2, d, w), sides = [sideFrame(F, u - w / 2, 0, d, -1), sideFrame(F, u + w / 2, 0, d, 1)];
  g.set(kind, wall); g.wall(E, 0, w, y0, y1); for (const S of sides) g.wall(S, 0, d, y0, y1);
  g.set(K.PLAIN, trim); g.prism(shiftFrame(F, u - w / 2, 0, w), [[0, y0], [w, y0], [w * 0.82, y0 - 0.85], [w * 0.18, y0 - 0.85]].reverse(), 0, d * 0.55); g.box(F, u - w / 2 - 0.08, u + w / 2 + 0.08, y0 - 0.16, y0 + 0.02, 0, d + 0.1);
  for (let k = from; k <= to; k++) {
    const v = lv[k].v + 0.95, ww = single || w < 2.8 ? Math.min(1.5, w - 0.7) : 1.1, us = single || w < 2.8 ? [w / 2] : [w * 0.27, w * 0.73], unit = (k * 7 + Math.floor(u / 6)) & 63;
    us.forEach((x, i) => { surround(H, E, x, v, ww, wh, trim, 0.14); win(H, E, x, v, ww, wh, type, winColor, { unit, n: i }); if (k < to) hood(H, E, x, v + wh + 0.16, ww + 0.5, 'flat', trim); });
    for (const S of sides) { win(H, S, d / 2, v, Math.min(0.6, d * 0.6), wh, W.OFFICE, winColor, { unit, n: 3 }); }
    if (ornament && k > from) { g.set(K.ORNAMENT, ornament, { a: 0.9 * 20, b: 0.6 * 20, layer: 1 }); g.panel(E, 0.08, w - 0.08, lv[k].v + 0.12, lv[k].v + 0.72, 0.02); }
    g.level = 1; g.set(K.PLAIN, trim); g.prof(E, -0.02, w + 0.02, lv[k].v + lv[k].h - 0.18, CORNICE.thin); for (const S of sides) g.prof(S, 0, d, lv[k].v + lv[k].h - 0.18, CORNICE.thin, false); g.level = 0;
  }
  g.set(K.PLAIN, trim); g.box(F, u - w / 2 - 0.15, u + w / 2 + 0.15, y1, y1 + 0.22, 0, d + 0.15);
  if (topBalcony) railBox(H, F, u - w / 2, u + w / 2, y1 + 0.22, 1, d, '#2c2e31', K.RAIL);
  else { g.set(K.SEAM, roofColor, { a: 9 }); const a = u - w / 2 - 0.1, b = u + w / 2 + 0.1, y = y1 + 0.22, t = 1.1, P = (x, yy, ww) => g.at(F, x, yy, ww); g.fan([[...P(a, y, d + 0.1), 0, 0], [...P(b, y, d + 0.1), w, 0], [...P(b - 0.5, y + t, 0), w - 0.5, 1.4], [...P(a + 0.5, y + t, 0), 0.5, 1.4]], F.nx * 0.7, 0.7, F.nz * 0.7); for (const [x, s] of [[a, 1], [b, -1]]) g.fan([[...P(x, y, d + 0.1), 0, 0], [...P(x + s * 0.5, y + t, 0), 0.5, 1.2], [...P(x, y, 0), 1, 0]], -s * F.tx * 0.9, 0.42, -s * F.tz * 0.9); }
}
/** Zylindrisches Kleinteil an einem Punkt im Rahmen. */
export const spot = (g, F, u, w) => { const p = g.at(F, u, 0, w); return [p[0], p[2]]; };
export { mixColor };

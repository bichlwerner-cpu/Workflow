/** Bauten nach 1950: Nachkriegszeit, Plattenbau, moderne Wohnhäuser, Büro, Halle, Wohnturm; dazu Backstein-Loft. */
import { K, W } from './kinds.js';
import { shiftFrame, sideFrame, offsetQuad, subQuad, inQuad, quadFrames, shade, mixColor, FACE } from './geo.js';
import { win, sill, balcony, rail, shopfront, downpipe, CORNICE, SIDES, spot } from './parts.js';
import { hipRoof, flatRoof, chimney, solar, glassAttic, skylight } from './roofs.js';
import { bays, courtFacade, partyWall } from './altbau.js';

const longSides = (H) => (H.edges[0].F.L + H.edges[2].F.L > H.edges[1].F.L + H.edges[3].F.L ? [0, 2] : [1, 3]);
/** Lüfter, Antennen, Lifthaus auf Flachdächern. */
function roofPlant(H, q, y, { lift = true, wall = '#cfcdc6', antennas = 2 } = {}) {
  const g = H.g; if (lift) { const b = subQuad(q, 0.4, 0.62, 0.36, 0.66); g.set(K.PLAIN, wall); g.volume(b, y, y + 2.7); g.set(K.METAL, '#8e959a'); g.ring(b, y + 2.7, [[0, 0], [0.12, 0], [0.12, 0.14], [0, 0.18]]); H.top = Math.max(H.top, y + 2.8); }
  g.level = 1; g.set(K.METAL, '#a7adb1'); for (let i = 0; i < 4; i++) { const p = inQuad(q, 0.12 + 0.76 * H.r(200, i), 0.2 + 0.6 * H.r(201, i)); if (i % 2) g.lathe(p.x, p.z, [[0.28, y], [0.28, y + 0.8], [0.42, y + 0.85], [0.42, y + 1.1], [0, y + 1.25]], 8); else g.block(p.x, y, p.z, 1.6, 0.95, 1.0, H.r(202) * 0.2); }
  g.level = 2; g.set(K.METAL, '#5b6166'); for (let i = 0; i < antennas; i++) { const p = inQuad(q, 0.2 + 0.6 * H.r(203, i), 0.25 + 0.5 * H.r(204, i)), h = 2.6 + H.r(205, i) * 1.6; g.beam([p.x, y, p.z], [p.x, y + h, p.z], 0.03); for (let k = 0; k < 4; k++) g.beam([p.x - 0.5 + k * 0.05, y + h - 0.15 - k * 0.22, p.z], [p.x + 0.5 - k * 0.05, y + h - 0.15 - k * 0.22, p.z], 0.015); } g.level = 0;
}
/** Vordach mit Glastür. */
function entrance(H, F, u, { color = '#5b6166', w = 1.9, h = 2.5, canopy = '#b9bdbf', number = true } = {}) {
  const g = H.g; win(H, F, u, 0.02, w, h, W.FRENCH, color, { off: 0.03, unit: 61 }); g.set(K.PLAIN, canopy); g.box(F, u - w / 2 - 0.5, u + w / 2 + 0.5, h + 0.25, h + 0.42, 0, 1.5);
  g.level = 1; g.set(K.PLAIN, '#a6a299'); g.box(F, u - w / 2 - 0.4, u + w / 2 + 0.4, H.skirt, 0.02, 0, 1.3); g.set(K.METAL, '#8b9196'); for (const s of [-1, 1]) g.beam(g.at(F, u + s * (w / 2 + 0.35), 0, 1.35), g.at(F, u + s * (w / 2 + 0.35), h + 0.25, 1.35), 0.04);
  if (number) { g.set(K.SIGN, '#1d3f94', { a: 32 + Math.min(111, H.data.number - 1), b: 1, layer: 1 }); g.sign(F, u + w / 2 + 0.25, u + w / 2 + 0.75, 1.75, 2.25, 0.04); } g.level = 0;
}

export function postwar(H) {
  const { g } = H; H.storeys(H.data.attached ? 3.5 : 3.1, 2.95); const accent = H.pick(['#c9805a', '#7d97a3', '#8fa177', '#d2b262', '#a9776c', '#dcd6c8'], 30), base = mixColor(H.wall, '#8f8a80', 0.45);
  for (const e of H.edges) {
    if (e.kind === 'party') { partyWall(H, e, { kind: K.STUCCO, color: mixColor(H.wall, '#b9b2a4', 0.6) }); continue; }
    if (e.kind === 'rear') { courtFacade(H, e, { wall: mixColor(H.wall, '#d6d0c2', 0.4), type: W.DOUBLE, ww: 1.4, wh: 1.35, pitch: 3.4, winColor: '#efeee9' }); continue; }
    const F = e.F, L = F.L, front = e.kind === 'front', B = bays(F, 0.8, 3.25), main = e.i === H.main, stair = main ? Math.floor(B.n / 2) : -1, back = !front && e.i === (H.main + 2) % 4, end = !front && !back;
    g.set(K.STUCCO, H.wall, { seed: H.seed & 255 }); g.wall(F, 0, L, H.levels[0].h, H.eave); g.set(K.STUCCO, base); g.wall(F, 0, L, H.skirt, H.levels[0].h);
    if (end) { const u = L / 2; if (H.chance(0.6, 31)) for (let j = 0; j < H.floors; j++) { win(H, F, u, H.levels[j].v + 1, 0.9, 1.2, W.DOUBLE, '#efeee9', { unit: j }); } continue; }
    const shops = front && H.data.attached && H.chance({ bahnhof: 0.7, josefigrund: 0.5 }[H.district] ?? 0.3, 32, e.i), loggia = H.r(33) > 0.35 ? (k) => k !== stair && (k + Math.floor(H.r(34) * 3)) % 3 === 0 : () => false;
    if (main) { entrance(H, F, B.at(stair)); g.set(K.PLAIN, mixColor(accent, '#ffffff', 0.15), { layer: 0 }); g.box(F, B.at(stair) - 1.05, B.at(stair) + 1.05, H.levels[0].h, H.eave - 0.2, 0, 0.07, SIDES | FACE.TOP); for (let j = 1; j < H.floors; j++) win(H, F, B.at(stair), H.levels[j].v - 0.6, 1.4, 1.9, W.STAIR, '#e9e7e0', { off: 0.09, unit: 62 }); if (H.chance(0.55, 35)) { g.set(K.ORNAMENT, mixColor(accent, '#f0ead8', 0.5), { a: 14, b: 36, layer: 1 }); g.panel(F, B.at(stair) + 1.9, B.at(stair) + 4.0, 0.9, 2.7, 0.03); } }
    let idx = e.i * 5;
    for (let k = 0; k < B.n; k++) {
      const u = B.at(k); if (k === stair) continue;
      if (shops && k + 1 < B.n && k + 1 !== stair) { shopfront(H, F, B.at(k) - 1.3, B.at(k + 1) + 1.3, 3.1, idx++, { awning: 0.35 }); k++; } else if (!(main && k === stair + 1 && H.chance(0.55, 35))) { win(H, F, u, 1.1, 1.5, 1.35, W.DOUBLE, '#efeee9', { unit: k >> 1, n: k }); sill(H, F, u, 1.1, 1.7, '#cfcac0', 0.12); }
    }
    for (let j = 1; j < H.floors; j++) for (let k = 0; k < B.n; k++) {
      if (k === stair) continue; const u = B.at(k), v = H.levels[j].v, unit = (j * 9 + (k >> 1)) & 63;
      if (loggia(k)) { win(H, F, u - 0.35, v + 0.08, 1.7, 2.25, W.FRENCH, '#efeee9', { unit, n: k }); balcony(H, F, u, B.step - 0.35, v, 1.2, { slab: '#cbc6bb', kind: H.r(36) > 0.4 ? 'panel' : K.RAILPLAIN, color: H.r(36) > 0.4 ? accent : '#4b5257', thick: 0.16, h: 1.0 }); if (H.chance(0.25, 37 + j, k)) { g.level = 2; g.set(K.AWNING, H.pick(['#d08a3c', '#5b8a6a', '#b5483a'], 38, k), { a: 20 }); g.fan([[...g.at(F, u - 1.2, v + 2.55, 0.05), 0, 0], [...g.at(F, u + 1.2, v + 2.55, 0.05), 2.4, 0], [...g.at(F, u + 1.2, v + 2.0, 1.3), 2.4, 1.4], [...g.at(F, u - 1.2, v + 2.0, 1.3), 0, 1.4]], F.nx * 0.4, 0.92, F.nz * 0.4); g.level = 0; } }
      else { win(H, F, u, v + 0.92, 1.6, 1.4, W.DOUBLE, '#efeee9', { unit, n: k }); sill(H, F, u, v + 0.92, 1.8, '#d5d0c5', 0.12); if (H.chance(0.1, 39 + j, k + e.i * 20)) { g.level = 2; g.set(K.PLAIN, '#d8d6d0'); g.box(F, u - 0.4, u + 0.4, v + 0.25, v + 0.8, 0, 0.35); g.level = 0; } }
    }
    downpipe(H, F, 0.2, 0, H.eave);
  }
  const s = 0.62, att = H.data.attached, long = longSides(H), slopes = att ? H.edges.map((e) => (e.kind === 'party' ? 0 : s)) : H.edges.map((e) => (long.includes(e.i) ? s : 0)), color = H.pick(['#8d4a39', '#7d4337', '#5f5148', '#98543f'], 40), roof = hipRoof(H, slopes, { over: 0.45, color, soffit: '#ddd6c8', gable: { kind: K.STUCCO, color: att ? mixColor(H.wall, '#b9b2a4', 0.6) : H.wall } });
  for (const e of H.edges) if (slopes[e.i]) { const F = shiftFrame(e.F, 0, 0.45), R = { y: roof.y, slope: s }; if (H.view.attic && e.kind === 'front') glassAttic(H, shiftFrame(F, 0, -1.4), { ...R, y: roof.y + 1.4 * s }); else if (e.kind !== 'rear' && H.chance(0.6, 41)) for (let k = 0, n = Math.floor((F.L - 6) / 5); k < n; k++) skylight(H, F, R, 3 + ((k + 0.5) * (F.L - 6)) / n, 2.2); }
  for (let i = 0; i < 2; i++) { const F = H.edges[long[0]].F, D = H.edges[long[0] === 0 ? 1 : 0].F.L, p = g.at(F, F.L * (0.28 + 0.44 * i), 0, -D * 0.44), y = roof.height(p[0], p[2]); chimney(H, p[0], p[2], y - 1, y + 1.3, { len: 1.3, rot: Math.atan2(F.tz, F.tx), color: '#a97f68', kind: K.BRICK }); }
  if (H.view.solar) solar(H, { solarFaces: H.edges.filter((e) => slopes[e.i]).map((e) => ({ F: shiftFrame(e.F, 0, 0.45), y: roof.y + 1.2 * s, slope: s, d0: 1.2, d1: 5.6 })) });
}

export function slab(H) {
  const { g } = H; H.storeys(3.3, 2.85); const accents = H.pick([['#d9734e', '#e7b04b'], ['#4f87a8', '#8fc0cf'], ['#5e9a77', '#b9cf8a'], ['#c9566a', '#e8a6a0'], ['#dfa43a', '#c9693c']], 30), wall = mixColor(H.wall, '#dedcd4', 0.35), long = longSides(H), bayW = 3.25;
  for (const e of H.edges) {
    const F = e.F, L = F.L, n = Math.max(2, Math.round(L / bayW)), step = L / n, at = (k) => (k + 0.5) * step, isLong = long.includes(e.i);
    g.set(K.PANEL, wall, { a: step * 20, b: 2.85 * 20, seed: H.seed & 255 }); g.wall(F, 0, L, H.levels[0].h, H.eave); g.set(K.CONCRETE, '#a7a59e'); g.wall(F, 0, L, H.skirt, H.levels[0].h);
    if (!isLong) { // Stirnseite mit Farbstreifen
      const w = Math.min(3.2, L * 0.3); g.set(K.PANEL, accents[0], { a: w * 20, b: 57, layer: 1 }); g.panel(F, L * 0.12, L * 0.12 + w, H.levels[0].h, H.eave, 0.03); g.set(K.PANEL, accents[1], { a: w * 10, b: 57, layer: 1 }); g.panel(F, L * 0.12 + w, L * 0.12 + w * 1.5, H.levels[0].h, H.eave - 2.85 * 2, 0.03);
      for (let j = 1; j < H.floors; j++) win(H, F, L * 0.72, H.levels[j].v + 0.95, 1.2, 1.35, W.DOUBLE, '#f0f0ec', { unit: j * 5 }); continue;
    }
    const street = e.i === H.main || (!H.edges[H.main] || !long.includes(H.main)) && e.i === long[0], doors = new Set(), cols = []; for (let k = 2; k < n; k += 6) doors.add(Math.min(n - 1, k)); for (let k = 0; k + 1 < n; k++) if (!doors.has(k) && !doors.has(k + 1) && (k % 6 === 0 || k % 6 === 3)) cols.push(k);
    const inCol = (k) => cols.some((c) => k === c || k === c + 1);
    for (const k of doors) { if (street) entrance(H, F, at(k), { canopy: accents[0], w: 2.2 }); g.set(K.PLAIN, '#c4c6c4'); g.box(F, at(k) - step / 2 + 0.1, at(k) + step / 2 - 0.1, H.levels[0].h, H.eave + (street ? 0.9 : 0), 0, 0.12, SIDES | FACE.TOP); for (let j = 1; j < H.floors; j++) win(H, F, at(k), H.levels[j].v + 0.35, 2.0, 1.5, W.STAIR, '#e9e9e4', { off: 0.14, unit: 62 }); }
    for (let k = 0; k < n; k++) for (let j = 0; j < H.floors; j++) { if (doors.has(k) && (j || street)) continue; const v = H.levels[j].v, unit = (j * 9 + (k >> 1)) & 63; if (inCol(k) && j) win(H, F, at(k), v + 0.1, 2.3, 2.2, W.MODERN, '#e9e9e4', { unit, n: k }); else if (j) win(H, F, at(k), v + 0.9, 1.9, 1.4, W.DOUBLE, '#f0f0ec', { unit, n: k }); else if (k % 2) win(H, F, at(k), 1.7, 1.3, 0.7, W.OFFICE, '#8b9094', { unit: 63 }); }
    for (const k of cols) { const a = k * step + 0.12, b = (k + 2) * step - 0.12, d = 1.45, y0 = H.levels[1].v; g.set(K.CONCRETE, '#d3d1ca'); for (const x of [a, (a + b) / 2, b - 0.14]) g.box(F, x, x + 0.14, y0 - 0.2, H.eave, 0, d, SIDES);
      for (let j = 1; j < H.floors; j++) { const v = H.levels[j].v; g.set(K.CONCRETE, '#c9c7c0'); g.box(F, a, b, v - 0.16, v + 0.02, 0, d, FACE.FRONT | FACE.TOP | FACE.BOTTOM); const c = accents[H.r(50 + k, H.r(51) > 0.5 ? 0 : j) > 0.5 ? 0 : 1]; for (const [x0, x1] of [[a + 0.14, (a + b) / 2], [(a + b) / 2 + 0.14, b - 0.14]]) { g.set(K.CORR, c); g.box(F, x0, x1, v + 0.06, v + 1.05, d - 0.08, d - 0.02, FACE.FRONT | FACE.TOP | FACE.BACK); if (H.chance(0.18, 60 + j, k * 3 + Math.round(x0))) { g.level = 2; g.set(K.FLOWERS, '#c04040', { seed: j * 9 }); g.box(F, x0 + 0.3, x1 - 0.3, v + 1.0, v + 1.28, d - 0.14, d + 0.06); g.level = 0; } if (H.chance(0.12, 80 + j, k * 3 + Math.round(x0))) { g.level = 2; g.set(K.PLAIN, '#e4e4e0'); const p = spot(g, F, x0 + 0.8, d + 0.2); g.lathe(p[0], p[1], [[0, v + 1.0], [0.36, v + 1.25], [0.36, v + 1.3], [0, v + 1.4]], 8); g.level = 0; } } }
      g.set(K.CONCRETE, '#c9c7c0'); g.box(F, a, b, H.eave - 0.12, H.eave + 0.05, 0, d); }
    g.level = 1; g.set(K.PLAIN, shade(wall, 0.9)); g.prof(F, 0, L, H.levels[0].h - 0.08, CORNICE.thin, false); g.level = 0;
  }
  const flat = flatRoof(H, { wall: shade(wall, 0.95), wallKind: K.CONCRETE, parapet: 0.75, color: '#9d9a92' }); roofPlant(H, flat.iq, flat.y, { antennas: 3 });
  if (H.edges[long[0]].F.L > 30) for (const u of [0.14, 0.86]) { const v = long[0] === 0, b = v ? subQuad(flat.iq, u - 0.05, u + 0.05, 0.35, 0.7) : subQuad(flat.iq, 0.35, 0.7, u - 0.05, u + 0.05); g.set(K.PLAIN, '#c6c4bd'); g.volume(b, flat.y, flat.y + 2.1); }
  if (H.view.solar) solar(H, { flat, keep: (p) => Math.abs(p[2]) < 4 && Math.abs(p[0]) < 4 });
}

const WOOD = ['#b98b5a', '#a87646', '#8d6238'], DARK = '#33383c';
/** Baukörper eines modernen Wohnhauses: Geschoße from..to über Viereck q; on: gestaltete Seiten. */
function modernVolume(H, q, from, to, { wall = '#f1f0ea', wood, on = [1, 1, 1, 1], kinds = [], covers = null, salt = 0, balconies = 0.5, groundGlass = true, y0 = null } = {}) {
  const g = H.g, lv = H.levels, bottom = y0 ?? (from === 0 ? H.skirt : lv[from].v), top = lv[to].v + lv[to].h;
  quadFrames(q).forEach((F, i) => {
    if (!on[i]) return; const kind = kinds[i] ?? 'side', L = F.L; if (kind === 'party') { g.set(K.STUCCO, mixColor(wall, '#c9c6be', 0.5)); g.wall(F, 0, L, bottom, top); return; }
    g.set(K.STUCCO, wall, { seed: H.seed & 255 }); g.wall(F, 0, L, bottom, top); const B = bays(F, 0.7, 3.7);
    for (let j = from; j <= to; j++) {
      const v = lv[j].v, fh = lv[j].h, ground = j === 0 && groundGlass && kind !== 'rear';
      if (ground) { g.set(K.WOOD, wood, { a: 0, layer: 1 }); g.panel(F, 0.05, L - 0.05, 0, fh - 0.45, 0.015); const n = Math.max(1, Math.round((L - 1.2) / 3)), w = (L - 1.2) / n; for (let k = 0; k < n; k++) { if (covers && covers(i, 0.6 + k * w, 0.6 + (k + 1) * w)) continue; H.r(90 + i, k + salt) < 0.72 && win(H, F, 0.6 + (k + 0.5) * w, 0.1, w - 0.5, fh - 0.75, kind === 'front' ? W.WIDE : W.MODERN, DARK, { off: 0.03, layer: 2, unit: 40 + k }); } continue; }
      for (let k = 0; k < B.n; k++) {
        if (covers && covers(i, B.at(k) - B.step / 2 + 0.2, B.at(k) + B.step / 2 - 0.2)) continue;
        const r = H.r(100 + j * 4 + i, k + salt * 50), shift = ((j + k) % 2 ? 1 : -1) * 0.38, u = B.at(k) + shift * (B.step > 3 ? 1 : 0.4), unit = (j * 9 + k) & 63, hasB = kind !== 'party' && j > 0 && ((j + k + i) % 2 === 0 ? r < balconies : false);
        if (hasB) { win(H, F, u, v + 0.08, Math.min(2.8, B.step - 0.7), 2.4, W.WIDE, DARK, { unit, n: k }); balcony(H, F, u, B.step - 0.25, v, 1.6, { slab: '#e9e8e2', kind: 'glass', color: '#bcd3d2', thick: 0.22 }); }
        else { const wide = r > 0.55, w = wide ? 2.3 : 1.25, h = wide ? 1.6 : 2.35, y = wide ? v + 0.85 : v + 0.1; if (r > 0.3) { g.set(K.WOOD, wood, { a: 0, layer: 1 }); const pw = wide ? 0.7 : 1.05, s = r > 0.65 ? 1 : -1, c = u + s * (w / 2 + pw / 2); g.panel(F, c - pw / 2, c + pw / 2, y, y + h, 0.02); } win(H, F, u, y, w, h, W.MODERN, DARK, { unit, n: k }); g.level = 2; g.set(K.METAL, '#8f959a'); g.box(F, u - w / 2, u + w / 2, y - 0.06, y, 0, 0.08, FACE.FRONT | FACE.TOP); g.level = 0; }
      }
    }
    g.level = 1; g.set(K.PLAIN, '#d9d8d1'); if (from === 0) g.box(F, 0, L, lv[0].h - 0.42, lv[0].h - 0.2, 0, 0.1); g.level = 0;
  });
}
/** Große freistehende Parzellen bekommen zwei Riegel mit Verbindungstrakt statt eines Klotzes. */
export const isComposed = (H) => !H.data.attached && Math.min(H.edges[0].F.L, H.edges[1].F.L) >= 23 && H.view.floors > 3;
export function composition(H) {
  const side = H.chance(0.5, 32); return { side, low: Math.max(2, H.view.floors - 2), bars: [subQuad(H.q, 0, 1, 0, 0.36), subQuad(H.q, 0, 1, 0.64, 1)], link: subQuad(H.q, side ? 0 : 0.66, side ? 0.34 : 1, 0.36, 0.64), yard: subQuad(H.q, 0, 1, 0.36, 0.64), spot: inQuad(H.q, 0.5, H.main === 0 ? 0.82 : 0.18) }; // spot: Mitte des höheren Riegels, dort steht die Fahne
}
export function modern(H) {
  const { g } = H; H.storeys(3.9, 3.15); const wood = H.pick(WOOD, 30), wall = H.pick(['#f3f2ec', '#e9e7df', '#dfe2e2', '#f0e9dc'], 31), kinds = H.edges.map((e) => e.kind), covers = (i, a, b) => !H.free(H.edges[i], a, b), f = H.floors, whole = f === H.view.floors, pent = whole && f > 3;
  if (!isComposed(H)) {
    modernVolume(H, H.q, 0, pent ? f - 2 : f - 1, { wall, wood, kinds, covers }); const yr = pent ? H.levels[f - 1].v : H.eave;
    const main = H.edges[H.main]; if (!H.data.attached || main.kind === 'front') entrance(H, main.F, main.F.L * 0.5, { color: DARK, canopy: wood, w: 1.8 });
    const flat = flatRoof(H, { y: yr, wall, wallKind: K.STUCCO, parapet: pent ? 0.35 : 0.6, kind: K.GREEN, color: '#7f9a55' });
    if (pent) penthouse(H, offsetQuad(H.q, H.edges.map((e) => (e.kind === 'party' ? 0 : -2.1))), f - 1, wood, kinds, flat); else if (H.view.solar) solar(H, { flat });
    return;
  }
  // Große Parzelle: zwei Riegel, Verbindungstrakt, begrünter Sockel dazwischen
  const { side, bars, link, yard, spot } = composition(H), low = Math.min(f, composition(H).low);
  H.spot = spot; modernVolume(H, yard, 0, 0, { wall: '#cfcbc0', wood, on: [0, 1, 0, 1], salt: 3 }); g.set(K.GREEN, '#7f9a55'); g.cap(yard, H.levels[0].h);
  if (low > 1) modernVolume(H, link, 1, low - 1, { wall: mixColor(wood, '#efe6d6', 0.2), wood, on: [0, 1, 0, 1], salt: 5, balconies: 0.3 }); flatRoof(H, { q: link, y: H.levels[low - 1].v + H.levels[low - 1].h, wall: '#e4e0d6', parapet: 0.3, kind: K.GREEN });
  bars.forEach((b, i) => { const ff = !whole ? f + 1 : i === (H.main === 0 ? 1 : 0) || f < 6 ? f : f - 1; modernVolume(H, b, 0, ff - 2, { wall: i ? wall : mixColor(wall, '#d9d6cc', 0.4), wood, salt: i, kinds: ['front', 'side', 'front', 'side'], groundGlass: true }); const flat = flatRoof(H, { q: b, y: H.levels[ff - 2].v + H.levels[ff - 2].h, wall, wallKind: K.STUCCO, parapet: 0.35, kind: K.GREEN, color: '#7f9a55' }); if (whole) penthouse(H, offsetQuad(b, [-1.8, -3.2, -1.8, -3.2]), ff - 1, wood, ['side', 'side', 'side', 'side'], flat, i); });
  g.level = 1; for (let i = 0; i < 5; i++) { const p = inQuad(yard, side ? 0.45 + 0.5 * H.r(70, i) : 0.05 + 0.5 * H.r(70, i), 0.25 + 0.5 * H.r(71, i)), y = H.levels[0].h; g.set(K.HEDGE, '#5f8a42', { seed: i * 30 }); g.lathe(p.x, p.z, [[0.1, y], [0.9, y + 0.3], [1.0, y + 0.8], [0.6, y + 1.3], [0, y + 1.45]], 7); } g.level = 0;
  const main = quadFrames(bars[H.main === 0 ? 0 : 1])[H.main]; if (main) entrance(H, main, main.L / 2, { color: DARK, canopy: wood });
}
/** Aufgesetztes Geschoß mit Holzfassade, breiten Fenstern und eigenem Flachdach. */
function topStorey(H, q, y0, y1, wood, kinds, salt) {
  const g = H.g; quadFrames(q).forEach((F, i) => { g.set(kinds[i] === 'party' ? K.STUCCO : K.WOOD, kinds[i] === 'party' ? '#d5d2c9' : shade(wood, 0.92), { a: 0 }); g.wall(F, 0, F.L, y0, y1); if (kinds[i] === 'party') return; const n = Math.max(1, Math.round((F.L - 1) / 3.4)), w = (F.L - 1) / n; for (let k = 0; k < n; k++) if (H.r(120 + i, k + salt * 9) < 0.8) win(H, F, 0.5 + (k + 0.5) * w, y0 + 0.12, w - 0.35, 2.4, W.WIDE, DARK, { unit: 56 + k }); });
  const o = offsetQuad(q, kinds.map((k) => (k === 'party' ? 0 : 0.7))), roof = flatRoof(H, { q: o, y: y1, wall: '#e6e4dc', parapet: 0.22, kind: K.GREEN, color: '#7f9a55' }); g.set(K.PLAIN, '#cfcbc1'); g.cap(o, y1, false); return roof;
}
/** Zurückgesetztes Dachgeschoß mit Terrasse; mit Dachausbau kommt ein zweites, kleineres dazu. */
function penthouse(H, q, j, wood, kinds, base, salt = 0) {
  const g = H.g, y1 = H.levels[j].v + 3; let top = topStorey(H, q, base.y, y1, wood, kinds, salt), up = q;
  quadFrames(base.iq).forEach((F, i) => { if (kinds[i] !== 'party') { H.c.level = 1; rail(H, F, 0, F.L, base.y, 1.05, -0.12, '#4a5055', K.RAILPLAIN); } });
  if (H.view.attic) { up = offsetQuad(q, kinds.map((k) => (k === 'party' ? 0 : -1.7))); quadFrames(top.iq).forEach((F, i) => { if (kinds[i] !== 'party') rail(H, F, 0, F.L, top.y, 1.05, -0.1, '#4a5055', K.RAILPLAIN); }); top = topStorey(H, up, top.y, top.y + 2.9, '#8b9297', kinds, salt + 4); }
  if (H.view.solar) solar(H, { flat: top }); else { g.level = 1; const p = inQuad(up, 0.5, 0.5); g.set(K.METAL, '#a9afb3'); g.block(p.x, top.y - 0.1, p.z, 2.2, 1.1, 1.4); g.level = 0; }
}

export function office(H) {
  const { g } = H; H.storeys(4.7, 3.55); const old = H.data.year < 1996 && !H.view.fresh, tint = H.pick(['#aab4ba', '#c3c7c8', '#5c666d', '#b89a72'], 30), f = H.floors, podium = f > 5 ? 2 : 1, q2 = offsetQuad(H.q, H.edges.map((_, i) => -(0.9 + 1.4 * H.r(31, i)))), yp = H.levels[podium - 1].v + H.levels[podium - 1].h;
  const stone = H.pick(['#cbbfa8', '#8c8f90', '#d8d5cc', '#6f6a63'], 32);
  quadFrames(H.q).forEach((F, i) => { g.set(K.PANEL, stone, { a: 1.5 * 20, b: 0.95 * 20 }); g.wall(F, 0, F.L, H.skirt, yp); const B = bays(F, 0.9, 4.4); for (let j = 0; j < podium; j++) for (let k = 0; k < B.n; k++) { if (i === H.main && j === 0 && k === Math.floor(B.n / 2)) continue; win(H, F, B.at(k), H.levels[j].v + (j ? 0.7 : 0.35), B.step - 1.0, H.levels[j].h - 1.35, W.WIDE, '#3a4147', { unit: 40 + k + j * 6, n: k }); }
    if (i === H.main) { const u = B.at(Math.floor(B.n / 2)); win(H, F, u, 0.02, 3.4, 3.5, W.WIDE, '#3a4147', { off: 0.03, unit: 47 }); g.set(K.METAL, '#dfe2e3'); g.box(F, u - 3.2, u + 3.2, 3.75, 4.05, 0, 2.6); g.level = 1; for (const s of [-2.7, 2.7]) g.lathe(...spot(g, F, u + s, 2.2), [[0.14, H.skirt], [0.14, 3.75]], 8); g.set(K.SIGN, '#1d3f94', { a: 32 + Math.min(111, H.data.number - 1), b: 1, layer: 1 }); g.sign(F, u + 2.1, u + 2.7, 2, 2.6, 0.03); g.level = 0; } });
  flatRoof(H, { y: yp, parapet: 0.4, wall: stone, wallKind: K.PANEL, kind: K.GREEN }); const y0 = yp + 0.05, cw = 1.5;
  quadFrames(q2).forEach((F, i) => {
    const n = Math.max(2, Math.round(F.L / cw)), w = F.L / n;
    if (old) { g.set(K.PANEL, mixColor(stone, '#d6d2c8', 0.6), { a: w * 40, b: 3.55 * 20 }); g.wall(F, 0, F.L, y0, H.eave); for (let j = podium; j < f; j++) { g.set(K.CURTAIN, '#6d7479', { a: w * 20, b: 1.9 * 20, seed: j * 7 + i, layer: 1 }); g.panel(F, 0.25, F.L - 0.25, H.levels[j].v + 0.95, H.levels[j].v + 2.85, 0.03); } g.level = 1; g.set(K.PLAIN, '#bdb9af'); for (let j = podium; j < f; j++) g.box(F, 0, F.L, H.levels[j].v + 2.85, H.levels[j].v + 3.0, 0, 0.45, FACE.FRONT | FACE.TOP | FACE.BOTTOM); g.level = 0; return; }
    g.set(K.CURTAIN, tint, { a: w * 20, b: 3.55 * 20, seed: i * 31 }); const a = g.fv(F, 0, y0, 0, 0, 0, 0), b = g.fv(F, F.L, y0, 0, 0, F.L, 0), c = g.fv(F, F.L, H.eave, 0, 0, F.L, H.eave - y0), d = g.fv(F, 0, H.eave, 0, 0, 0, H.eave - y0); g.quadIdx(a, b, c, d);
    g.level = 1; g.set(K.METAL, tint); if (H.chance(0.5, 33)) for (let k = 0; k <= n; k += 1) g.box(F, k * w - 0.04, k * w + 0.04, y0, H.eave + 0.5, 0, 0.32, SIDES | FACE.TOP); else for (let j = podium; j < f; j++) g.box(F, -0.2, F.L + 0.2, H.levels[j].v - 0.12, H.levels[j].v + 0.06, 0, 0.5); g.level = 0;
  });
  const flat = flatRoof(H, { q: q2, wall: old ? '#c9c5ba' : tint, wallKind: K.METAL, parapet: 1.1 }), plant = subQuad(flat.iq, 0.24, 0.76, 0.28, 0.72); g.set(K.CORR, '#8c9499'); g.volume(plant, flat.y, flat.y + 3.1); H.top += 2.2;
  g.level = 1; g.set(K.METAL, '#b7bdc0'); for (let i = 0; i < 4; i++) { const p = inQuad(plant, 0.15 + 0.23 * i, 0.5); g.lathe(p.x, p.z, [[0.75, flat.y + 3.1], [0.75, flat.y + 3.7], [0.62, flat.y + 3.7], [0, flat.y + 3.45]], 10); } g.level = 2; const p = inQuad(plant, 0.9, 0.2); g.beam([p.x, flat.y + 3, p.z], [p.x, flat.y + 9, p.z], 0.06); g.level = 0;
  if (H.view.solar) solar(H, { flat, keep: () => false });
}

export function loft(H) {
  const { g } = H; H.storeys(4.9, 4.2); const brick = H.pick(['#a65f45', '#9a5a44', '#b06c4c'], 30), stone = '#d8c9ac', steel = '#2f3436';
  for (const e of H.edges) { const F = e.F, L = F.L, B = bays(F, 0.6, 4.6), main = e.i === H.main; g.set(K.BRICK, brick, { seed: H.seed & 255 }); g.wall(F, 0, L, H.skirt, H.eave);
    for (let k = 0; k <= B.n; k++) { const u = 0.6 + k * B.step; g.set(K.BRICK, shade(brick, 0.94)); g.box(F, u - 0.42, u + 0.42, H.skirt, H.eave - 0.3, 0, 0.28, SIDES); g.level = 1; g.set(K.PLAIN, stone); g.box(F, u - 0.52, u + 0.52, H.eave - 0.5, H.eave - 0.25, 0, 0.4); g.box(F, u - 0.5, u + 0.5, H.skirt, 0.5, 0, 0.36, SIDES | FACE.TOP); g.level = 0; }
    for (let j = 0; j < H.floors; j++) for (let k = 0; k < B.n; k++) { const u = B.at(k), v = H.levels[j].v, w = B.step - 1.4; if (j === 0 && main && k === Math.floor(B.n / 2)) { win(H, F, u, 0.02, w, 3.5, W.WIDE, steel, { off: 0.03, unit: 60 }); g.set(K.METAL, steel); g.box(F, u - w / 2 - 0.6, u + w / 2 + 0.6, 3.75, 3.9, 0, 1.9); g.level = 1; for (const s of [-1, 1]) g.beam(g.at(F, u + (s * w) / 2, 3.9, 1.8), g.at(F, u + (s * w) / 2, 5.2, 0.05), 0.03); g.set(K.SIGN, '#1d3f94', { a: 32 + Math.min(111, H.data.number - 1), b: 1, layer: 1 }); g.sign(F, u + w / 2 + 0.45, u + w / 2 + 0.95, 2, 2.5, 0.3); g.level = 0; continue; }
      if (j === 0 && k % 3 === 1) { g.set(K.ROLLER, H.pick(['#5f7f78', '#8a4b3a', '#4a5a68'], 31), { layer: 1 }); g.panel(F, u - w / 2, u + w / 2, 0.05, 3.2, 0.02); } else win(H, F, u, v + 0.85, w, 2.85, W.FACTORY, steel, { unit: (j * 9 + (k >> 1)) & 63, n: k });
      g.set(K.PLAIN, stone); const y = j === 0 && k % 3 === 1 ? 3.2 : v + 3.7; g.box(F, u - w / 2 - 0.15, u + w / 2 + 0.15, y, y + 0.3, 0, 0.1); if (!(j === 0 && k % 3 === 1)) sill(H, F, u, v + 0.85, w + 0.3, stone, 0.18); }
    g.level = 1; g.set(K.PLAIN, stone); for (let j = 1; j < H.floors; j++) g.prof(F, 0, L, H.levels[j].v + 0.05, CORNICE.thin, false); g.level = 0; }
  g.set(K.PLAIN, stone); g.ring(H.q, H.eave - 0.25, CORNICE.plain); flatRoof(H, { y: H.eave + 0.2, wall: brick, wallKind: K.BRICK, parapet: 0.5, coping: '#8d877b' });
  // Sheddach: senkrechtes Glas nach Norden, Blechrücken nach Süden
  const n = Math.max(3, Math.round(H.edges[1].F.L / 5.6)), y = H.eave + 0.3, hgt = 2.5; for (let i = 0; i < n; i++) { const b = subQuad(offsetQuad(H.q, -1.1), 0, 1, i / n, (i + 1) / n), F = quadFrames(b)[0], P = (c, yy) => [c.x, yy, c.z], dz = Math.hypot(b[3].x - b[0].x, b[3].z - b[0].z), l = Math.hypot(dz, hgt);
    const m = Math.max(2, Math.round(F.L / 3.4)), w = F.L / m; for (let k = 0; k < m; k++) win(H, F, (k + 0.5) * w, y + 0.35, w - 0.12, hgt - 0.45, W.FACTORY, steel, { unit: 50 + i, n: k, off: 0, layer: 0 }); g.set(K.METAL, '#6f777b'); g.wall(F, 0, F.L, y, y + 0.35); g.box(F, -0.05, F.L + 0.05, y + hgt - 0.12, y + hgt + 0.08, -0.3, 0.2);
    g.set(K.SEAM, '#8b9294', { a: 12 }); g.fan([[...P(b[0], y + hgt), 0, l], [...P(b[1], y + hgt), F.L, l], [...P(b[2], y), F.L, 0], [...P(b[3], y), 0, 0]], (-F.nx * hgt) / l, dz / l, (-F.nz * hgt) / l); g.set(K.BRICK, brick); for (const [a, c, s] of [[b[0], b[3], 1], [b[1], b[2], -1]]) g.fan([[...P(a, y), 0, 0], [...P(c, y), dz, 0], [...P(a, y + hgt), 0, hgt]], F.tx * s, 0, F.tz * s); }
  const p = inQuad(H.q, 0.84, 0.8), top = H.eave + 13; g.set(K.BRICK, shade(brick, 0.92)); g.lathe(p.x, p.z, [[1.55, H.eave], [1.45, H.eave + 2], [1.02, top]], 12); g.set(K.PLAIN, stone); g.lathe(p.x, p.z, [[1.05, top - 0.5], [1.3, top - 0.1], [1.3, top + 0.3], [0.9, top + 0.3]], 12); g.level = 1; g.set(K.METAL, '#5a4a40'); for (const y2 of [4, 7, 10]) g.lathe(p.x, p.z, [[1.42 - y2 * 0.03, H.eave + y2], [1.42 - y2 * 0.03, H.eave + y2 + 0.15]], 12); g.level = 0; H.top = H.eave + 4;
}

export function hall(H) {
  const { g } = H, h = H.floors > 1 ? 10.5 : 7.8; H.levels = Array.from({ length: H.floors }, (_, k) => ({ v: (k * h) / H.floors, h: h / H.floors })); H.eave = H.top = h; const body = H.pick(['#dfe3e6', '#b7c0c6', '#8fa1ad', '#d9d6cb'], 30), accent = H.pick(['#2f6f9f', '#b5472f', '#3b7d5b', '#d08a2e', '#31475e'], 31), long = longSides(H);
  for (const e of H.edges) {
    const F = e.F, L = F.L, main = e.i === H.main, opposite = e.i === (H.main + 2) % 4; g.set(K.CORR, body, { seed: e.i }); g.wall(F, 0, L, 1.1, h); g.set(K.CONCRETE, '#a09d96'); g.box(F, 0, L, H.skirt, 1.1, 0, 0.12, FACE.FRONT | FACE.TOP); g.set(K.CORR, accent, { layer: 1 }); g.panel(F, 0, L, h - 1.9, h - 0.7, 0.03);
    if (main) { const aw = Math.min(11, L * 0.36), n = Math.max(2, Math.floor((L - aw - 2) / 5.4)), step = (L - aw - 1.5) / n; // Bürotrakt und Rampentore
      const A = shiftFrame(F, 0.4, 3.2, aw); g.set(K.PANEL, '#e4e2db', { a: 48, b: 20 }); g.wall(A, 0, aw, H.skirt, 6.9); for (const [x, s] of [[0, -1], [aw, 1]]) g.wall(sideFrame(A, x, -3.2, 0, s), 0, 3.2, H.skirt, 6.9); g.set(K.GRAVEL, '#a9a59b'); g.box(A, 0, aw, 6.6, 6.9, -3.2, 0, FACE.TOP); g.set(K.CURTAIN, '#59636a', { a: 1.4 * 20, b: 2.1 * 20, layer: 1 }); g.panel(A, 0.6, aw - 0.6, 4.1, 6.2, 0.03); for (let i = 0; i < 3; i++) if (i !== 1) win(H, A, aw * (0.2 + 0.3 * i), 0.5, aw * 0.24, 2.6, W.WIDE, '#3a4147', { unit: 44 + i }); entrance(H, A, aw * 0.5, { color: '#3a4147', canopy: accent, w: 1.9 });
      for (let i = 0; i < n; i++) { const u = aw + 1.2 + (i + 0.5) * step; g.set(K.ROLLER, i % 2 ? '#e8eaeb' : accent, { layer: 1 }); g.panel(F, u - 1.7, u + 1.7, 1.15, 5.0, 0.04); g.set(K.PLAIN, '#2b2e31'); g.box(F, u - 2.0, u - 1.7, 1.1, 5.2, 0, 0.55, SIDES); g.box(F, u + 1.7, u + 2.0, 1.1, 5.2, 0, 0.55, SIDES); g.box(F, u - 2.0, u + 2.0, 5.0, 5.4, 0, 0.7); g.set(K.CONCRETE, '#8f8c86'); g.box(F, u - 2.1, u + 2.1, H.skirt, 1.15, 0, 1.0); g.level = 1; g.set(K.AWNING, '#d9a520', { a: 18 }); g.box(F, u - 2.0, u + 2.0, 0.75, 1.1, 1.0, 1.05, FACE.FRONT); g.level = 0; }
      g.set(K.SIGN, accent, { a: 32 + Math.min(111, H.data.number - 1), b: 1, layer: 2 }); g.sign(F, L - 3.4, L - 0.8, h - 3.4 + 0.2, h - 0.8 + 0.2, 0.06);
    } else { const B = bays(F, 2, 6); for (let k = 0; k < B.n; k++) win(H, F, B.at(k), h - 3.7, B.step - 1.4, 1.2, W.FACTORY, '#5a646b', { unit: 30 + k }); g.set(K.METAL, '#6d757b'); g.level = 1; for (let k = 0; k <= B.n; k++) g.box(F, 2 + k * B.step - 0.1, 2 + k * B.step + 0.1, 0, h, 0, 0.16, SIDES); g.level = 0; if (opposite) { g.set(K.ROLLER, '#c9ced1', { layer: 1 }); g.panel(F, L * 0.4, L * 0.4 + 4, 0.05, 4.4, 0.05); } }
  }
  const s = 0.09, roof = hipRoof(H, H.edges.map((e) => (long.includes(e.i) ? s : 0)), { y: h, over: 0.3, kind: K.SEAM, color: '#b3babd', soffit: accent, gable: { kind: K.CORR, color: body } });
  for (const i of long) { const F = shiftFrame(H.edges[i].F, 0, 0.3), n = Math.floor(F.L / 7), D = H.edges[(i + 1) % 4].F.L / 2; for (let k = 0; k < n; k++) { const u = ((k + 0.5) * F.L) / n, P = (x, d) => [...g.at(F, x, h + d * s + 0.12, -d), x, d]; g.set(K.GLASSRAIL, '#dfeaf0', { layer: 1 }); g.fan([P(u - 0.7, D * 0.25), P(u + 0.7, D * 0.25), P(u + 0.7, D * 0.85), P(u - 0.7, D * 0.85)], F.nx * s, 0.995, F.nz * s); } if (H.view.solar && F.nz > -0.2) { const m = Math.floor((F.L - 3) / 1.05), P = (x, d) => [...g.at(F, x, h + d * s + 0.22, -d), x, d]; g.set(K.SOLAR, '#0c1830', { layer: 2 }); g.fan([P(1.5, 1), P(1.5 + m * 1.05, 1), P(1.5 + m * 1.05, 1 + 1.7 * 3), P(1.5, 1 + 1.7 * 3)], F.nx * s, 0.995, F.nz * s); } }
  g.level = 1; g.set(K.METAL, '#a7adb0'); for (let i = 0; i < 5; i++) { const p = inQuad(H.q, 0.15 + 0.17 * i, 0.5), y = h + roof.peak - 0.1; g.lathe(p.x, p.z, [[0.5, y], [0.5, y + 0.6], [0.75, y + 0.7], [0.75, y + 1], [0, y + 1.2]], 8); } g.level = 0; H.top = h + roof.peak + 1;
}

/**
 * Maße des Wohnturms, gemeinsam für Fassade und Rohbau: Sockelgeschoße auf dem ganzen Grund, darüber gerundete Decken, die sich
 * von Geschoß zu Geschoß leicht drehen. total = Geschoße im fertigen Zustand; ring(j, inset) = Umriss der Decke j, inset Meter eingerückt.
 */
const TURN = 0.33, SWELL = 1.15;
export function towerShape(H, total = H.view.construction?.floors ?? H.floors) {
  const [a, b] = [H.edges[0].F.L, H.edges[1].F.L], r = Math.min(a, b) * 0.36, stretch = Math.min(1.35, Math.max(1, (a / b) ** 0.7)), N = 28;
  const outline = (rad, k = 0, amp = 0) => Array.from({ length: N }, (_, i) => { const t = (-i / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), p = Math.pow(Math.abs(c) ** 3.2 + Math.abs(s) ** 3.2, -1 / 3.2) * (rad + amp * Math.sin(t * 2 + k)); return { x: c * p * stretch, z: s * p }; }).reverse();
  return { N, podium: Math.max(1, Math.min(2, total - 1)), core: outline(r - 1.6), plain: (inset) => outline(r - inset), ring: (j, inset = 0) => outline(r - inset, j * TURN, SWELL) };
}
/** Eleganter Wohnturm: Glaskern, umlaufende geschwungene Balkone, begrünter Sockel. Im Bau ohne Krone und nur so hoch, wie er fertig ist. */
export function tower(H) {
  const { g } = H; H.storeys(4.8, 3.25); const f = H.floors, wood = H.pick(WOOD, 30), { N, podium, core, plain, ring } = towerShape(H), whole = f >= (H.view.construction?.floors ?? f), low = Math.min(podium, f), yp = H.levels[low - 1].v + H.levels[low - 1].h;
  modernVolume(H, H.q, 0, low - 1, { wall: '#e4e0d6', wood, kinds: ['front', 'side', 'front', 'side'], balconies: 0 }); entrance(H, H.edges[H.main].F, H.edges[H.main].F.L / 2, { color: DARK, canopy: wood, w: 2.4 }); if (f < podium) return;
  flatRoof(H, { y: yp, wall: '#e4e0d6', parapet: 0.5, kind: K.GREEN }); const y1 = H.eave;
  if (f > podium) { g.set(K.CURTAIN, '#50585d', { a: 1.75 * 20, b: 3.25 * 20, seed: 9 }); g.loop(core, yp, y1, yp); }
  const slabAt = (y, pts) => { g.set(K.PLAIN, '#f6f5f0'); g.loop(pts, y - 0.3, y); g.cap(pts, y); g.ao = 0.6; g.cap(pts, y - 0.3, false); g.ao = 1; };
  for (let j = podium; j < f; j++) { const y = H.levels[j].v, pts = ring(j); slabAt(y, pts); g.set(K.GLASSRAIL, '#bcd6d4'); g.loop(ring(j, 0.08), y + 0.05, y + 1.1); if (j % 3 === 0) { g.level = 2; const p = pts[(j * 5) % N]; g.set(K.HEDGE, '#6f9a4a', { seed: j * 11 }); g.lathe(p.x * 0.94, p.z * 0.94, [[0.3, y], [0.7, y + 0.6], [0.6, y + 1.5], [0, y + 1.9]], 6); g.level = 0; } }
  if (!whole) { if (f > podium) slabAt(y1, ring(f)); return; }
  slabAt(y1 + 0.3, ring(f)); const cr = plain(3.2); H.view.attic ? g.set(K.CURTAIN, '#50585d', { a: 35, b: 66, seed: 4 }) : g.set(K.WOOD, wood); g.loop(cr, y1 + 0.3, y1 + 3.6, y1 + 0.3); slabAt(y1 + 3.9, plain(2.8)); H.eave = y1; H.top = y1 + 4; g.level = 2; g.set(K.METAL, '#c9cdd0'); g.beam([0, y1 + 3.9, 0], [0, y1 + 11, 0], 0.09); g.level = 0;
}

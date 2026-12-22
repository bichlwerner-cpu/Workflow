/** Villenviertel: klassische Villa mit Walmdach und Garten, kubische moderne Villa mit Pool. Hecken, Zufahrt und Bäume gehören zum Umland. */
import { K, W } from './kinds.js';
import { shiftFrame, sideFrame, offsetQuad, subQuad, inQuad, quadFrames, FACE } from './geo.js';
import { win, surround, sill, hood, shutters, flowerBox, balcony, railBox, CORNICE, SIDES, spot, rail } from './parts.js';
import { hipRoof, flatRoof, dormer, chimney, solar, glassAttic } from './roofs.js';
import { bays } from './altbau.js';

/** Kiesstreifen quer vor dem Eingang, am Fuß der Treppe; verbindet Stiege und Zufahrt (die zeichnet das Umland). w: Abstand vom Haus. */
function forecourt(H, F, w, color) {
  const { g } = H, n = 12, u0 = F.L * 0.1, s = (F.L * 0.8) / n; g.set(K.DIRT, color);
  for (let i = 0; i < n; i++) { const P = (u, d) => [...g.at(F, u, H.groundAt(F, u, d) + 0.21, d), u, d]; g.fan([P(u0 + i * s, w), P(u0 + (i + 1) * s, w), P(u0 + (i + 1) * s, w + 1.7), P(u0 + i * s, w + 1.7)], 0, 1, 0); }
}
/** Terrasse mit Brüstung auf Stützmauer. */
function deck(H, F, u0, u1, d, { color = '#cfc4ad', kind = K.PANEL, balustrade = true, y = -0.02 } = {}) {
  const { g } = H; g.set(K.STUCCO, '#cdc3b0'); g.box(F, u0, u1, H.skirt - 1.5, y, 0, d, SIDES); g.set(kind, color, { a: kind === K.PANEL ? 16 : 1, b: 16 }); g.box(F, u0, u1, y - 0.1, y, 0, d, FACE.TOP);
  if (balustrade) { H.c.level = 0; railBox(H, F, u0 + 0.1, u1 - 0.1, y, 0.95, d - 0.12, '#e9e4d8', K.RAILPLAIN); }
}
function pool(H, F, u, w, len, d) { const { g } = H, y = 0; g.set(K.PLAIN, '#e4dfd2'); g.box(F, u - len / 2 - 0.45, u + len / 2 + 0.45, y - 0.1, y + 0.08, w - d / 2 - 0.45, w + d / 2 + 0.45, FACE.TOP | SIDES | FACE.BACK); g.set(K.WATER, '#3fb6c4', { layer: 1 }); g.box(F, u - len / 2, u + len / 2, y, y + 0.1, w - d / 2, w + d / 2, FACE.TOP); g.level = 2; g.set(K.AWNING, H.pick(['#d9893b', '#3f7fa5'], 61), { a: 25 }); for (let i = 0; i < 2; i++) { const p = spot(g, F, u - len / 2 + 1 + i * 1.5, w + d / 2 + 1.1); g.block(p[0], y + 0.25, p[1], 0.65, 0.12, 1.9, Math.atan2(F.tz, F.tx)); } g.level = 0; }

/** Podest vor der Haustür mit Freitreppe bis zum Gelände: geradeaus, bei hohem Sockel entlang der Fassade. Danach der Kiesstreifen. */
function stoop(H, F, u, { half, depth, width, color, gravel, railKind = K.RAIL, side = u > F.L / 2 ? -1 : 1, garage = F.L * (side > 0 ? 0.2 : 0.8), out = 0 }) {
  const { g } = H, rise = 0.17, tread = 0.31; g.set(K.PLAIN, color); g.box(F, u - half, u + half, H.skirt - 0.8, 0, 0, depth);
  const flight = (at) => { let n = 0; while (n < 30 && -(n + 1) * rise > at(n + 1) + 0.14) n++; return n; }, straight = flight((i) => H.groundAt(F, u, depth + i * tread));
  if (straight <= 9) { for (let i = 1; i <= straight; i++) g.box(F, u - width, u + width, H.groundAt(F, u, depth + i * tread) - 0.6, -i * rise, depth + (i - 1) * tread, depth + i * tread, SIDES | FACE.TOP); forecourt(H, F, depth + straight * tread, gravel); return; }
  const U = (i) => u + side * (half + i * tread), n = flight((i) => H.groundAt(F, U(i), depth));
  for (let i = 1; i <= n; i++) g.box(F, Math.min(U(i - 1), U(i)), Math.max(U(i - 1), U(i)), H.groundAt(F, U(i), depth) - 0.6, -i * rise, depth - 1.4, depth, SIDES | FACE.TOP);
  H.c.level = 0; rail(H, F, u - half + 0.05, u + half - 0.05, 0, 0.95, depth - 0.08, '#2f3437', railKind); forecourt(H, F, depth, gravel);
  const y = H.groundAt(F, garage, out + 0.3) + 0.2; if (y < -2) { g.set(K.ROLLER, '#6f5b48', { layer: 1 }); g.panel(F, garage - 1.4, garage + 1.4, y, Math.min(-0.15, y + 2.25), out + 0.14); } // Garage im Sockel, auf der anderen Seite
}

export function villa(H) {
  const { g } = H; H.storeys(3.4, 3.15); const trim = '#f8f3e8', stone = '#a59c8c', sh = H.chance(0.65, 30) ? H.pick(['#4f6d55', '#5b7389', '#7b4f3d', '#6f7f6a'], 31) : null, main = H.main, back = (main + 2) % 4, tile = H.pick(['#a5503a', '#8f4636', '#5a5f63', '#96543c'], 32), old = H.data.year < 1940;
  const F = H.edges[main].F, B0 = bays(F, 1.0, 3.4), u = B0.at(Math.floor(B0.n / 2)), gw = 4.4, gable = H.chance(0.6, 35) ? (u > F.L / 2 ? Math.max(gw / 2 + 0.2, u - 4.4) : Math.min(F.L - gw / 2 - 0.2, u + 4.4)) : null; // Mitte des Giebelrisalits
  g.set(K.STUCCO, H.wall, { seed: H.seed & 255 });
  for (const e of H.edges) {
    const F = e.F, L = F.L; g.set(K.STUCCO, H.wall, { seed: H.seed & 255 }); g.wall(F, 0, L, 0.6, H.eave); g.set(K.RUSTIC, stone); g.box(F, 0, L, H.skirt, 0.62, 0, 0.12, SIDES | FACE.TOP);
    g.level = 1; g.set(K.PLAIN, trim); g.prof(F, 0, L, 3.25, CORNICE.thin, false); for (const u of [0.3, L - 0.3]) g.box(F, u - 0.3, u + 0.3, 0.62, H.eave - 0.1, 0, 0.07, SIDES); g.level = 0;
    const B = bays(F, 1.0, 3.4), front = e.i === main, garden_ = e.i === back, door = front ? Math.floor(B.n / 2) : -1;
    for (let j = 0; j < 2; j++) for (let k = 0; k < B.n; k++) {
      const u = B.at(k), v = H.levels[j].v + 0.95; if ((j === 0 && k === door) || (front && gable != null && Math.abs(u - gable) < gw / 2 + 0.7)) continue; if (H.groundAt(F, u, 0.5) > v - 0.1) continue; const mid = garden_ && B.n > 2 && k > 0 && k < B.n - 1;
      if (mid && j === 0) { win(H, F, u, 0.08, 1.9, 2.5, W.FRENCH, trim, { unit: 2, n: k }); continue; }
      const w = 1.2, h = j ? 1.55 : 1.75; surround(H, F, u, v, w, h, trim, 0.14); win(H, F, u, v, w, h, old ? W.CASE : W.DOUBLE, '#f6f3ea', { unit: j * 3 + (k >> 1), n: k }); sill(H, F, u, v, w + 0.3, trim, 0.14); if (sh) shutters(H, F, u, v, w, h, sh); if (!j && old) hood(H, F, u, v + h + 0.12, w + 0.4, 'flat', trim); if (H.chance(0.4, 40 + j, k + e.i * 9)) flowerBox(H, F, u, v, w);
    }
  }
  // Eingang mit Säulenvorbau oder Vordach
  g.set(K.DOOR, H.pick(['#4b2f1f', '#33513f', '#3a4a66'], 33), { a: 26, b: 50, layer: 1 }); g.panel(F, u - 0.65, u + 0.65, 0, 2.5, 0.03); surround(H, F, u, 0.15, 1.3, 2.35, trim, 0.16, 0.02);
  stoop(H, F, u, { half: 1.5, depth: 1.7, width: 1.2, color: '#bdb4a3', gravel: '#cbbfa6', ...(gable != null && { side: gable < u ? 1 : -1, garage: gable, out: 1 }) });
  g.set(K.PLAIN, trim); for (const s of [-1.2, 1.2]) g.lathe(...spot(g, F, u + s, 1.4), [[0.2, 0], [0.2, 0.15], [0.14, 0.2], [0.12, 2.55], [0.2, 2.7]], 8); g.box(F, u - 1.55, u + 1.55, 2.7, 3.0, 0, 1.75); if (H.chance(0.6, 34)) railBox(H, F, u - 1.45, u + 1.45, 3.0, 0.95, 1.6, '#e8e3d6', K.RAILPLAIN); else { g.set(K.TILE, tile); const P = (x, y, w) => g.at(F, x, y, w); g.fan([[...P(u - 1.7, 3, 1.9), 0, 0], [...P(u + 1.7, 3, 1.9), 3.4, 0], [...P(u + 1.7, 3.9, 0), 3.4, 2.1], [...P(u - 1.7, 3.9, 0), 0, 2.1]], F.nx * 0.42, 0.9, F.nz * 0.42); }
  const s = 0.82, roof = hipRoof(H, [s, s, s, s], { over: 0.75, color: tile, soffit: '#efe7d6' }), R = { y: roof.y, slope: s };
  // Giebelrisalit zur Straße, Gauben zu den Seiten
  if (gable != null) { const w = gw, out = 1, E = shiftFrame(F, gable - w / 2, out, w), y = H.eave, gh = w * 0.42; g.set(K.STUCCO, H.wall, { seed: H.seed & 255 }); g.wall(E, 0, w, 0.6, y); g.set(K.RUSTIC, stone); g.box(E, 0, w, H.skirt, 0.62, -out, 0.12, SIDES | FACE.TOP); g.set(K.STUCCO, H.wall, { seed: H.seed & 255 }); g.poly(E, [[0, y], [w, y], [w / 2, y + gh]], 0); for (const [x, sd] of [[0, -1], [w, 1]]) g.wall(sideFrame(E, x, -out, 0, sd), 0, out, 0.6, y);
    for (let j = 0; j < 2; j++) { const v = H.levels[j].v + 0.8; surround(H, E, w / 2, v, 2.2, 1.8, trim, 0.14); win(H, E, w / 2, v, 2.2, 1.8, W.SECESSION, '#f6f3ea', { unit: 7 + j }); sill(H, E, w / 2, v, 2.6, trim); } win(H, E, w / 2, y + 0.25, 0.9, 0.9, W.OVAL, '#f6f3ea', { unit: 9 });
    const o = 0.45, l = Math.hypot(w / 2 + o, gh * (1 + (2 * o) / w)), dep = 4.4; for (const sd of [-1, 1]) { const ex = w / 2 + sd * (w / 2 + o), ey = y - (gh * 2 * o) / w, n = Math.hypot(w / 2, gh); g.set(K.TILE, tile); g.fan([[...g.at(E, ex, ey + 0.12, 0.5), 0, 0], [...g.at(E, w / 2, y + gh + 0.12, 0.5), 0, l], [...g.at(E, w / 2, y + gh + 0.12, -dep), dep, l], [...g.at(E, ex, ey + 0.12, -out - 0.1), out + 0.6, 0]], (E.tx * sd * gh) / n, w / 2 / n, (E.tz * sd * gh) / n); g.set(K.PLAIN, '#e9dfcc'); g.poly(E, sd < 0 ? [[ex, ey - 0.14], [w / 2, y + gh - 0.14], [w / 2, y + gh + 0.12], [ex, ey + 0.12]] : [[w / 2, y + gh - 0.14], [ex, ey - 0.14], [ex, ey + 0.12], [w / 2, y + gh + 0.12]], 0.5); } }
  for (const e of H.edges) { const G = shiftFrame(e.F, 0, 0.75); if (H.view.attic && (e.i === back || e.i === main)) glassAttic(H, shiftFrame(G, 0, -1.6), { ...R, y: roof.y + 1.6 * s }, { u0: G.L * 0.3, u1: G.L * 0.72 }); else if (e.i !== main) dormer(H, G, G.L / 2, R, { d0: 2.0, w: 1.7, h: 1.35, lift: 0.1, kind: H.chance(0.5, 36) ? 'tri' : 'seg', wall: H.wall, roofColor: tile, unit: 11 }); }
  const c = inQuad(H.q, 0.3, 0.45); chimney(H, c.x, c.z, H.eave + 1.5, H.top + 0.7, { len: 1.1, wid: 0.7, color: '#a8745c', kind: K.BRICK });
  if (H.view.solar) solar(H, { solarFaces: H.edges.map((e) => ({ F: shiftFrame(e.F, 0, 0.75), y: roof.y + 1.3 * s, slope: s, d0: 1.3, d1: 3.6 })) });
  const B = H.edges[back].F; deck(H, B, 0.6, B.L - 0.6, 2.7); if (H.chance(0.5, 37)) { g.level = 2; const p = spot(g, B, B.L * 0.3, 1.7); g.set(K.PLAIN, '#efe9dc'); g.lathe(...p, [[0.05, 0], [0.05, 0.72], [0.7, 0.72], [0.7, 0.76], [0, 0.76]], 8); g.set(K.AWNING, '#c25b3a', { a: 45 }); g.lathe(...p, [[1.7, 2.2], [0, 2.8]], 8, 0, 6.2832, false); g.level = 0; }
  if (H.chance(0.45, 38)) balcony(H, B, B.L / 2, 4, 3.4, 1.3, { slab: trim, kind: K.RAILPLAIN, color: '#e8e3d6', consoles: true });
}
export function modernvilla(H) {
  const { g } = H; H.storeys(3.5, 3.3); const f = H.floors, white = H.pick(['#f6f5f1', '#eeece4', '#e4e6e5'], 30), wood = H.pick(['#b98b5a', '#a87646', '#7a5a3f'], 31), stone = '#9b958a', main = H.main, back = (main + 2) % 4, dark = '#2f3437', flip = H.chance(0.5, 32);
  const lower = H.q, upper = offsetQuad(subQuad(H.q, flip ? 0.22 : 0, flip ? 1 : 0.78, 0, 1), [main === 0 ? 1.1 : -0.8, 0.5, main === 2 ? 1.1 : -0.8, 0.5]), vols = [[lower, 0, 0, K.PANEL, stone], [upper, 1, Math.min(1, f - 1), K.STUCCO, white]]; if (f > 2) vols.push([offsetQuad(subQuad(H.q, flip ? 0.1 : 0.3, flip ? 0.7 : 0.9, 0.15, 0.8), 0), 2, 2, K.WOOD, wood]);
  vols.forEach(([q, a, b, kind, color], vi) => {
    const y0 = H.levels[a].v, y1 = H.levels[b].v + H.levels[b].h; quadFrames(q).forEach((F, i) => {
      g.set(kind, color, { a: kind === K.PANEL ? 24 : 0, b: 12, seed: H.seed & 255 }); g.wall(F, 0, F.L, a ? y0 - 0.25 : H.skirt, y1); const big = i === back || (i === main && vi === 1), B = bays(F, 0.7, big ? 4.2 : 4.8);
      for (let k = 0; k < B.n; k++) { const u = B.at(k), r = H.r(40 + vi * 4 + i, k); if (H.groundAt(F, u, 0.5) > y0 + 0.4) continue; if (i === main && vi === 0 && k === Math.floor(B.n / 2)) continue; if (big) win(H, F, u, y0 + 0.1, B.step - 0.45, 2.85, W.WIDE, dark, { unit: vi * 2 + 1, n: k }); else if (r > 0.35) win(H, F, u, y0 + (r > 0.7 ? 1.9 : 0.5), r > 0.7 ? 2.4 : 1.1, r > 0.7 ? 0.8 : 2.2, W.MODERN, dark, { unit: vi * 2, n: k }); }
    });
    g.set(K.PLAIN, '#dcd9d0'); if (a) { g.ao = 0.7; g.cap(q, y0 - 0.25, false); g.ao = 1; } const flat = flatRoof(H, { q, y: y1, wall: kind === K.WOOD ? wood : white, parapet: 0.35, kind: vi === vols.length - 1 ? K.GRAVEL : K.GREEN, color: '#a9a59b' }); if (vi === vols.length - 1) { H.lastFlat = flat; }
  });
  const F = H.edges[main].F, B = bays(F, 0.7, 4.8), u = B.at(Math.floor(B.n / 2)); g.set(K.WOOD, wood, { a: 0, layer: 1 }); g.panel(F, u - 1.6, u + 1.6, 0, 3.0, 0.03); win(H, F, u, 0.05, 1.3, 2.6, W.FRENCH, dark, { off: 0.05, layer: 2, unit: 0 }); g.set(K.PLAIN, '#e9e7e0'); g.box(F, u - 2.4, u + 2.4, 3.0, 3.2, 0, 2.2); stoop(H, F, u, { half: 2.2, depth: 2.2, width: 1.6, color: '#b9b5ab', gravel: '#c9c5bb', railKind: K.RAILPLAIN });
  const [rq, , rs] = vols[vols.length - 1], ry = H.levels[rs].v + H.levels[rs].h, rot = Math.atan2(H.edges[main].F.tz, H.edges[main].F.tx), dome = inQuad(rq, 0.32, 0.5), flue = inQuad(rq, 0.72, 0.3); // Lichtkuppel und Kaminrohr
  if (H.view.solar && H.lastFlat) solar(H, { flat: H.lastFlat }); else { g.set(K.PLAIN, white); g.block(dome.x, ry - 0.1, dome.z, 2.6, 0.5, 1.7, rot); g.set(K.METAL, '#8fb0bd'); g.block(dome.x, ry + 0.4, dome.z, 2.3, 0.12, 1.4, rot); }
  g.set(K.PLAIN, '#d9d5cb'); g.block(flue.x, ry - 0.1, flue.z, 0.9, 1.2, 0.6, rot); g.set(K.METAL, dark); g.block(flue.x, ry + 1.1, flue.z, 1.05, 0.1, 0.75, rot);
  const D = H.edges[back].F, len = Math.min(9.5, D.L - 3); deck(H, D, 0, D.L, 7.2, { color: '#b08a60', kind: K.WOOD, balustrade: false }); H.c.level = 0; if (H.groundAt(D, D.L / 2, 7.2) < -0.9) railBox(H, D, 0.1, D.L - 0.1, 0, 1, 7.1, '#9fb4b6', K.RAILPLAIN); pool(H, D, D.L / 2, 4.6, len, 3.0);
}

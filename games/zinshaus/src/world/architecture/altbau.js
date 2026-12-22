/** Altbau: Barock, Gründerzeit, Jugendstil. Gemeinsame Fassadengliederung, je Stil eigenes Kleid und Dach. */
import { K, W } from './kinds.js';
import { shiftFrame, makeFrame, mixColor, FACE } from './geo.js';
import { PALETTE } from '../env.js';
import { win, surround, sill, hood, shutters, flowerBox, balcony, portal, shopfront, terrace, consoles, downpipe, erker, CORNICE, SIDES, ovalPoints } from './parts.js';
import { hipRoof, mansardRoof, dormer, chimney, solar, glassAttic } from './roofs.js';

/** Achsen einer Fassade. */
function bays(F, margin, pitch) { const n = Math.max(2, Math.round((F.L - 2 * margin) / pitch)), step = (F.L - 2 * margin) / n; return { n, step, at: (k) => margin + (k + 0.5) * step }; }

/** Straßenseite nach Thema T. */
function streetFacade(H, e, T) {
  const { g, levels: lv } = H, F = e.F, L = F.L, B = bays(F, T.margin, T.pitch), last = H.floors - 1, main = e.i === H.main, gh = lv[0].h;
  g.set(T.baseKind, T.base); g.wall(F, 0, L, H.skirt, gh); g.set(T.wallKind, H.wall, { seed: H.seed & 255 }); g.wall(F, 0, L, gh, H.eave);
  g.level = 1; g.set(K.PLAIN, T.plinth); g.box(F, 0, L, H.skirt, 0.55, 0, 0.09, FACE.FRONT | FACE.TOP); g.level = 0;
  // Erker und Mittelbetonung
  const taken = new Set(), wantsErker = H.chance(T.erker, 1, e.i) && L > 12.5 && H.floors > 3, spots = wantsErker ? (B.n > 8 ? [Math.round(B.n * 0.25), Math.round(B.n * 0.75) - 1] : [Math.floor(B.n / 2)]) : [];
  for (const k of spots) {
    const wide = B.step < 2.4 || H.chance(0.45, 2, e.i), u = wide && k + 1 < B.n ? (B.at(k) + B.at(k + 1)) / 2 : B.at(k), w = wide ? B.step * 2 - 0.5 : B.step - 0.25; taken.add(k); if (wide) taken.add(k + 1);
    erker(H, F, u, w, 1, Math.max(1, last - 1), T.erkerDepth, { wall: mixColor(H.wall, T.trim, 0.35), trim: T.trim, winColor: T.win, type: T.type, wh: T.wh, roofColor: T.accentRoof, topBalcony: H.chance(0.5, 3, e.i), ornament: T.ornament });
  }
  // Obergeschoße
  for (let j = 1; j <= last; j++) {
    const bel = j === 1, top = j === last && last > 1, h = Math.min(T.wh, lv[j].h - 1.25) * (top ? T.topScale : 1), v = lv[j].v + (T.sillH ?? 0.85), style = top ? T.hoods[2] : bel ? T.hoods[0] : T.hoods[1];
    for (let k = 0; k < B.n; k++) {
      if (taken.has(k) && j < Math.max(2, last)) continue; const u = B.at(k), unit = (j * 9 + Math.floor(k / 3)) & 63, type = top ? T.topType ?? T.type : T.type, w = T.ww;
      if (T.surround) surround(H, F, u, v, w, h, T.trim, T.pad);
      win(H, F, u, v, w, h, type, T.win, { unit, n: k });
      if (T.shutters && !bel) shutters(H, F, u, v, w, h, T.shutters);
      sill(H, F, u, v - (T.surround ? 0.05 : 0), w + 0.4, T.trim);
      const kind = style === 'alt' ? (k % 2 ? 'seg' : 'tri') : style; hood(H, F, u, v + h + (T.surround ? T.pad - 0.02 : 0.04), w + 0.45, kind, T.trim);
      if (T.fields && !top) { g.set(K.ORNAMENT, T.ornamentBg ?? H.wall, { a: 0.7 * 20, b: 0.5 * 20, layer: 1 }); g.panel(F, u - w / 2 - 0.1, u + w / 2 + 0.1, v - 0.68, v - 0.18, 0.02); }
      if (H.chance(T.flowers, 60 + j, k + e.i * 40)) flowerBox(H, F, u, v, w - 0.1);
    }
  }
  // Balkon auf der Beletage
  if (!wantsErker && H.floors > 3 && H.chance(T.balcony, 4, e.i)) { const k = Math.floor(B.n / 2), two = B.n % 2 === 0; const u = two ? (B.at(k - 1) + B.at(k)) / 2 : B.at(k); balcony(H, F, u, B.step * (two ? 2 : 1) - 0.2, lv[1].v + 0.12, 1.15, { slab: T.trim, consoles: true, color: T.iron ?? '#2b2d30' }); }
  // Wandvorlagen
  if (T.pilasters) {
    const every = T.pilasters === 'ends' ? null : 2, us = [T.margin * 0.5, L - T.margin * 0.5]; if (every) for (let k = every; k < B.n; k += every) us.push(T.margin + k * B.step);
    const pw = Math.min(0.62, T.margin * 0.9), y0 = gh + 0.28, y1 = H.eave - 0.05;
    g.set(K.STUCCO, T.trim); for (const u of us) g.box(F, u - pw / 2, u + pw / 2, y0, y1, 0, 0.13, SIDES);
    g.level = 1; g.set(K.PLAIN, T.trim); for (const u of us) { g.box(F, u - pw / 2 - 0.1, u + pw / 2 + 0.1, y0, y0 + 0.4, 0, 0.2); g.box(F, u - pw / 2 - 0.05, u + pw / 2 + 0.05, y1 - 0.62, y1 - 0.45, 0, 0.19); g.box(F, u - pw / 2 - 0.13, u + pw / 2 + 0.13, y1 - 0.38, y1 - 0.02, 0, 0.24); } g.level = 0;
  } else if (T.quoins) { g.set(K.RUSTIC, T.trim); for (const u of [0.42, L - 0.42]) g.box(F, u - 0.42, u + 0.42, gh, H.eave, 0, 0.08, SIDES); }
  if (T.bands) { g.level = 1; g.set(K.PLAIN, T.trim); for (let j = 2; j <= last; j++) g.prof(F, 0, L, lv[j].v + 0.32, CORNICE.thin); g.level = 0; }
  if (T.frieze) { g.set(K.ORNAMENT, T.frieze, { a: 1.1 * 20, b: 0.9 * 20, layer: 1 }); g.panel(F, 0.05, L - 0.05, H.eave - 0.95, H.eave - 0.05, 0.025); }
  if (T.consoles) consoles(H, F, 0.3, L - 0.3, H.eave + T.cornice[3][1] + 0.02, T.consoles, T.trim);
  groundFloor(H, e, T, B, main);
  downpipe(H, F, 0.18, 0, H.eave); if (L > 22) downpipe(H, F, L - 0.18, 0, H.eave);
}
function groundFloor(H, e, T, B, main) {
  const { g } = H, F = e.F, gh = H.levels[0].h, door = main ? Math.floor(B.n / 2) : -1, shops = H.chance(T.shops, 5, e.i), steep = Math.abs(H.groundAt(F, 0) - H.groundAt(F, F.L)) > 0.6; let idx = e.i * 5, served = 0;
  if (door >= 0) portal(H, F, B.at(door), { w: Math.min(1.9, B.step - 0.75), h: gh - 1.25, trim: T.portalTrim ?? T.trim, door: T.door, hoodKind: T.portalHood });
  for (let k = 0; k < B.n; k++) {
    if (k === door) continue; const u = B.at(k), pair = k + 1 < B.n && k + 1 !== door;
    if (shops && pair && !steep && H.chance(0.8, 6, k + e.i * 30)) { const a = B.at(k) - B.step / 2 + 0.32, b = B.at(k + 1) + B.step / 2 - 0.32; shopfront(H, F, a, b, gh - 0.45, idx); if (H.r(7, idx) < 0.3 && served++ < 1) terrace(H, F, a + 0.9, 2); idx++; k++; continue; }
    const w = T.ww * 0.98, h = Math.min(gh - 2.1, T.wh); if (T.gfArch) { win(H, F, u, 1.15, w, h, W.ARCH, T.win, { unit: k >> 1, n: k }); g.level = 1; g.set(K.PLAIN, T.trim); g.prism(F, [[u - 0.14, 1.15 + h - 0.06], [u + 0.14, 1.15 + h - 0.06], [u + 0.2, 1.15 + h + 0.36], [u - 0.2, 1.15 + h + 0.36]], 0, 0.15); g.level = 0; }
    else { win(H, F, u, 1.15, w, h, T.type, T.win, { unit: k >> 1, n: k }); hood(H, F, u, 1.15 + h + 0.03, w + 0.3, 'key', T.trim); }
    sill(H, F, u, 1.13, w + 0.3, T.trim);
  }
}

/** Hofseite: schlichter Putz, einfache Fenster, Stiegenhaus, bei alten Häusern Pawlatschen. */
export function courtFacade(H, e, { wall = mixColor(H.wall, '#cdbfa8', 0.45), type = W.CASE, winColor = '#eae5da', ww = 1.05, wh = 1.75, pitch = 3.1, galleries = false, kind = K.STUCCO } = {}) {
  const { g, levels: lv } = H, F = e.F, L = F.L, n = Math.max(2, Math.round((L - 1.4) / pitch)), step = (L - 1.4) / n, open = Array.from({ length: n }, (_, k) => H.free(e, 0.7 + k * step + 0.3, 0.7 + (k + 1) * step - 0.3)), stair = open.indexOf(true) + (open.filter(Boolean).length >> 1);
  g.set(kind, wall, { seed: H.seed >> 8 }); g.wall(F, 0, L, H.skirt, H.eave, 0, 0.8);
  for (let j = 0; j < H.floors; j++) for (let k = 0; k < n; k++) {
    if (!open[k]) continue; const u = 0.7 + (k + 0.5) * step;
    if (k === stair) { if (j === 0) { g.set(K.DOOR, '#5a4633', { a: 24, b: 48, layer: 1 }); g.panel(F, u - 0.6, u + 0.6, 0, 2.4, 0.02); } if (j < H.floors - 1) win(H, F, u, lv[j].v + lv[j].h * 0.72, 0.95, Math.min(2, lv[j].h * 0.55), W.STAIR, winColor, { unit: 62 }); continue; }
    const v = lv[j].v + 0.95, h = Math.min(wh, lv[j].h - 1.25); win(H, F, u, v, ww, h, type, winColor, { unit: (j * 9 + 5 + (k >> 1)) & 63, n: k }); g.level = 2; g.set(K.PLAIN, '#b7ad9c'); g.box(F, u - ww / 2 - 0.1, u + ww / 2 + 0.1, v - 0.08, v, 0, 0.12, FACE.FRONT | FACE.TOP); g.level = 0;
  }
  const a = open.indexOf(true), b = open.lastIndexOf(true); if (a < 0) return;
  if (galleries) for (let j = 1; j < H.floors; j++) balcony(H, F, 0.7 + ((a + b + 1) / 2) * step, (b - a + 1) * step - 0.4, lv[j].v + 0.02, 1.15, { slab: '#9d978b', color: '#33383a', kind: K.RAILPLAIN, thick: 0.14 });
  downpipe(H, F, 0.7 + b * step + step - 0.1, 0, H.eave);
}
export function partyWall(H, e, { kind = K.RAW, color = '#b8a88e', up = 0 } = {}) { H.g.set(kind, color, { seed: H.seed >> 4 }); H.g.wall(e.F, 0, e.F.L, H.skirt, H.eave + up); }

function shell(H, T, court) { for (const e of H.edges) e.kind === 'front' ? streetFacade(H, e, T) : e.kind === 'party' ? partyWall(H, e, { up: T.atticWall ?? 0 }) : e.kind === 'rear' ? courtFacade(H, e, court) : streetFacade(H, e, { ...T, shops: 0, erker: 0 }); }
/** Kamine an Feuermauern und First. */
function chimneys(H, roof, color) {
  for (const e of H.edges) if (e.kind === 'party') for (const t of e.F.L > 9 ? [0.3, 0.68] : [0.5]) { const p = H.g.at(e.F, e.F.L * t, 0, -0.42), y = roof.height(p[0], p[2]); chimney(H, p[0], p[2], y - 0.8, Math.max(y + 1.1, H.roofTop - 0.2), { rot: Math.atan2(e.F.tz, e.F.tx), len: 1.5 + H.r(20, e.i) * 1.1, color }); }
  if (!H.edges.some((e) => e.kind === 'party') || H.chance(0.5, 21)) { const y = roof.height(0.4, 0.4); chimney(H, 0.4, 0.4, y - 1, y + 1.2, { rot: H.edges[0].F.L > H.edges[1].F.L ? Math.PI / 2 : 0, color }); }
}
const slopesFor = (H, front, rear = front) => H.edges.map((e) => (e.kind === 'party' ? 0 : e.kind === 'rear' ? rear : front));
/** Straßenseitiges Dach: Gauben, ausgebautes Dachgeschoß oder (während des Ausbaus) nichts, weil dort die Planen liegen. */
function addAttic(H, e, roof, F, regular) {
  const margin = (n) => (H.fronts[n % 4] ? 3.5 : H.edges[n % 4].kind === 'party' ? 1.4 : 2.4); // Platz für Türmchen und Grate
  if (H.view.attic) glassAttic(H, F, roof, { u0: margin(e.i + 1), u1: F.L - margin(e.i + 3) });
  else if (H.view.works?.kind !== 'attic') regular();
}

/** Ecken, an denen zwei Straßenseiten zusammenstoßen: Eckpunkt und Richtung nach außen. */
function streetCorners(H) {
  const out = []; for (let i = 0; i < 4; i++) { const p = (i + 3) % 4; if (H.fronts[i] && H.fronts[p]) { const A = H.edges[p].F, B = H.edges[i].F, l = Math.hypot(A.nx + B.nx, A.nz + B.nz); out.push({ ...H.q[i], dx: (A.nx + B.nx) / l, dz: (A.nz + B.nz) / l }); } } return out;
}
/** Ecktürmchen mit Kupferhaube. */
function turret(H, c, T, { r = 2.15, from = 1, extra = 2.6, dome = 'onion' } = {}) {
  const { g, levels: lv } = H, x = c.x - c.dx * 0.9, z = c.z - c.dz * 0.9, a0 = Math.atan2(c.dz, c.dx), seg = 8, ap = r * Math.cos(Math.PI / seg), y0 = lv[from].v - 0.1, y1 = H.eave + extra, off = a0 + Math.PI / seg, wall = mixColor(H.wall, T.trim, 0.3);
  g.set(T.wallKind === K.MAJOLICA ? K.STUCCO : T.wallKind, wall); g.lathe(x, z, [[r, y0], [r, y1]], seg, off, off + 6.28319, false);
  g.set(K.PLAIN, T.trim); g.lathe(x, z, [[0.35, y0 - 1.5], [1.2, y0 - 0.8], [r + 0.12, y0 - 0.12], [r + 0.12, y0 + 0.12], [r, y0 + 0.14]], seg, off, off + 6.28319, false);
  const ring = (y, k) => g.lathe(x, z, [[r, y], [r + 0.34 * k, y + 0.22 * k], [r + 0.34 * k, y + 0.45 * k], [r - 0.1, y + 0.55 * k]], seg, off, off + 6.28319, false);
  ring(H.eave + 0.3, 0.8); ring(y1 - 0.1, 1.1); g.level = 1; for (let j = from + 1; j < H.floors; j++) ring(lv[j].v + 0.1, 0.4); g.level = 0;
  for (let i = -3; i <= 3; i++) {
    const a = a0 + (i * 2 * Math.PI) / seg, nx = Math.cos(a), nz = Math.sin(a), half = r * Math.sin(Math.PI / seg), cx = x + nx * ap, cz = z + nz * ap, E = makeFrame(cx - nz * half, cz + nx * half, cx + nz * half, cz - nx * half), w = 0.95;
    if (Math.abs(i) <= 2) for (let j = from; j < H.floors; j++) { const h = Math.min(T.wh, lv[j].h - 1.3); surround(H, E, half, lv[j].v + 0.9, w, h, T.trim, 0.14); win(H, E, half, lv[j].v + 0.9, w, h, T.type, T.win, { unit: j * 9 + 8, n: i + 3 }); }
    win(H, E, half, H.eave + 0.95, 0.75, extra - 1.35, W.ARCH, T.win, { unit: 60, n: i + 3 });
  }
  const P = dome === 'onion' ? [[r + 0.2, 0], [r + 0.3, 0.35], [r + 0.12, 0.9], [r - 0.35, 1.7], [r - 1.05, 2.5], [0.5, 3.1], [0.42, 3.9], [0.62, 4.05], [0.5, 4.5], [0.16, 5.1], [0.06, 5.6], [0.05, 7]] : [[r + 0.25, 0], [r + 0.02, 0.8], [r - 0.5, 2.2], [r - 1.15, 3.8], [0.4, 5.6], [0.12, 6.8], [0.05, 8]];
  g.set(K.SEAM, PALETTE.copper, { a: 14 }); g.lathe(x, z, P.map(([a, b]) => [a, y1 + 0.42 + b]), 12);
  g.set(K.PLAIN, '#e0b040'); const tip = y1 + 0.42 + P[P.length - 1][1]; g.lathe(x, z, [[0, tip - 0.1], [0.2, tip + 0.1], [0.2, tip + 0.22], [0, tip + 0.42]], 6); H.top = Math.max(H.top, tip - 1);
}

export function baroque(H) {
  H.storeys(4, 3.55, 3.2); H.wall = H.chance(0.34, 30) ? '#e8b94f' : H.wall; const trim = H.chance(0.75, 31) ? '#f6f0e2' : mixColor(H.wall, '#fff8ea', 0.65);
  const T = { margin: 1.15, pitch: 2.85, ww: 1.1, wh: 1.85, topScale: 0.78, type: W.SMALL, win: '#f4f1e8', trim, surround: true, pad: 0.17, hoods: ['alt', 'flat', 'none'], shutters: H.chance(0.62, 32) ? H.pick(['#55705c', '#6d8278', '#7c5a44', '#5c6f86'], 33) : null, pilasters: H.chance(0.6, 34) ? 'all' : null, quoins: true, bands: false, erker: 0, flowers: 0.32, balcony: 0.35, consoles: 0,
    baseKind: K.RUSTIC, base: mixColor(H.wall, '#efe5d0', 0.55), wallKind: K.STUCCO, plinth: '#a69c8b', portalTrim: '#d9cdb6', door: H.pick(['#3f5b45', '#5b3421', '#364a63'], 35), portalHood: 'seg', shops: H.district === 'altstadt' ? 0.7 : 0.3, gfArch: true, cornice: CORNICE.plain, accentRoof: PALETTE.copper };
  shell(H, T, { galleries: H.chance(0.5, 36), type: W.SMALL });
  H.g.set(K.PLAIN, trim); H.g.ring(H.q, H.levels[0].h - 0.02, CORNICE.band, H.fronts); H.g.ring(H.q, H.eave - 0.5, CORNICE.plain, H.fronts); H.g.ring(H.q, H.eave - 0.34, CORNICE.eave, H.edges.map((e) => e.kind === 'rear' || e.kind === 'side'));
  const s = 0.95, slopes = slopesFor(H, s, s * 0.9), roof = hipRoof(H, slopes, { over: 0.5, soffit: trim }); H.roofTop = H.top;
  const D = { y: roof.y, slope: s, f: null };
  for (const e of H.edges) if (e.kind === 'front' || e.kind === 'rear') { const F = shiftFrame(e.F, 0, 0.5), n = Math.max(1, Math.floor((F.L - 5) / 4.4)), front = e.kind === 'front', R = { ...D, slope: slopes[e.i] };
    const draw = () => { for (let k = 0; k < n; k++) { const u = 2.5 + ((k + 0.5) * (F.L - 5)) / n; if (front || H.free(e, u - 1, u + 1)) dormer(H, F, u, R, { d0: 1.6, w: 1.35, h: 1.55, lift: 0.1, kind: H.chance(0.5, 37) ? 'seg' : 'tri', wall: trim, roofColor: H.tile, type: W.SMALL, unit: 50 + k }); } };
    if (front) addAttic(H, e, { ...R, y: roof.y + 1.2 }, shiftFrame(F, 0, -1.2 / slopes[e.i]), draw); else draw(); }
  chimneys(H, roof, '#cbb99c');
  if (H.view.solar) solar(H, { solarFaces: H.edges.filter((e) => e.kind !== 'party').map((e) => ({ F: shiftFrame(e.F, 0, 0.5), y: roof.y + 3.6 * slopes[e.i], slope: slopes[e.i], d0: 3.6, d1: 6.6 })) });
}

export function gruenderzeit(H) {
  const five = H.floors >= 5; H.storeys(4.5, 3.75, five ? 3.35 : 3.6); const light = H.chance(0.6, 30), trim = light ? '#f1e9d9' : mixColor(H.wall, '#f7efe0', 0.55), rust = mixColor(H.wall, H.chance(0.5, 31) ? '#cbbfa9' : '#b7aa96', 0.6);
  const T = { margin: 1.0, pitch: 2.75, ww: 1.2, wh: 2.2, topScale: 0.88, type: W.CASE, win: H.chance(0.75, 32) ? '#f1ece0' : '#7a5236', trim, surround: true, pad: 0.18, hoods: [H.pick(['alt', 'tri', 'seg'], 33), H.pick(['flat', 'flat', 'tri'], 34), 'key'], pilasters: H.chance(0.4, 35) ? 'all' : null, quoins: true, bands: H.chance(0.5, 36), erker: 0.5, erkerDepth: 1.05, flowers: 0.08, balcony: 0.6, consoles: 0.95,
    baseKind: K.RUSTIC, base: rust, wallKind: H.chance(0.16, 37) ? K.BRICK : K.STUCCO, plinth: '#8f877a', door: H.pick(['#4a2f1f', '#3a2a22', '#2f4a3e'], 38), portalHood: H.pick(['seg', 'tri', 'flat'], 39), shops: { altstadt: 0.85, josefigrund: 0.55, bahnhof: 0.7 }[H.district] ?? 0.4, cornice: CORNICE.rich, atticWall: 0.5, accentRoof: H.chance(0.6, 50) ? PALETTE.copper : '#6d757c' };
  if (T.wallKind === K.BRICK) { H.wall = H.pick(['#a8694c', '#b98a5c', '#9c5f4a'], 51); T.trim = '#e8dcc5'; }
  shell(H, T, { galleries: H.chance(0.3, 52), wall: mixColor(T.wallKind === K.BRICK ? '#cdb391' : H.wall, '#c9bba4', 0.5) });
  H.g.set(K.PLAIN, T.trim); H.g.ring(H.q, H.levels[0].h - 0.04, CORNICE.band, H.fronts); H.g.ring(H.q, H.eave - 0.55, CORNICE.rich, H.fronts); H.g.ring(H.q, H.eave - 0.3, CORNICE.eave, H.edges.map((e) => e.kind === 'rear' || e.kind === 'side'));
  mansard(H, T, { low: 2.9, wall: T.trim, topKind: H.chance(0.45, 56) ? K.TILE : K.SEAM }); chimneys(H, H.roof, '#b9a58c');
  for (const c of streetCorners(H)) if (H.chance(0.55, 53) && H.floors > 3) turret(H, c, T, { dome: H.chance(0.6, 54) ? 'onion' : 'spire' });
}
function mansard(H, T, { low, wall, color, kinds = ['tri', 'seg', 'flat'], winColor = '#f1ece0', topColor, topKind = K.SEAM }) {
  const y = H.eave + 0.5, on = H.edges.map((e) => e.kind !== 'party'), roof = (H.roof = mansardRoof(H, on, { y, low, color, topKind, topColor: topColor ?? (topKind === K.TILE ? H.tile : undefined) })); H.roofTop = H.top;
  H.g.set(K.PLAIN, T.trim); H.g.ring(H.q, H.eave, [[0, 0], [0, 0.5]], on.map((o, i) => o && !H.fronts[i]));
  const kind = H.pick(kinds, 55), corner = streetCorners(H).length > 0;
  for (const e of H.edges) { if (e.kind === 'party') continue; const F = shiftFrame(e.F, 0, 0.1), B = bays(e.F, T.margin, T.pitch * (e.kind === 'front' ? 1 : 1.25)), front = e.kind === 'front';
    const draw = () => { for (let k = 0; k < B.n; k++) { if ((B.n > 6 && k % 2 === 0) || (corner && (k === 0 || k === B.n - 1))) continue; const u = B.at(k); if (front || H.free(e, u - 1, u + 1)) dormer(H, F, u, roof, { kind, wall, roofColor: color ?? H.slate, winColor, unit: 50 + (k >> 1), h: 1.8 }); } };
    if (front) addAttic(H, e, roof, F, draw); else draw(); }
  if (H.view.solar) solar(H, { solarFaces: H.edges.filter((e) => e.kind !== 'party').map((e) => ({ F: shiftFrame(e.F, 0, 0.1), y: roof.y + low, slope: roof.slope, d0: roof.inset, d1: roof.inset + 5.2 })) });
}

/** Geschwungener Jugendstilgiebel über der Mittelachse. */
function curvedGable(H, e, T, w, h) {
  const { g } = H, F = e.F, u = F.L / 2, y = H.eave + 0.45, a = w / 2, n = 9, right = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [u + a * (1 - t), y + h * (0.22 * Math.min(1, t * 5) + 0.78 * Math.pow(Math.sin((t * Math.PI) / 2), 2.2))]; });
  // nicht konvex: in senkrechte Streifen zerlegen
  const wallAt = (w0, w1) => { for (let i = 0; i < n; i++) for (const s of [1, -1]) { const [xa, va] = right[i], [xb, vb] = right[i + 1], X = (x) => (s > 0 ? x : 2 * u - x); g.fan([[...g.at(F, X(xb), y, w1), X(xb), y], [...g.at(F, X(xa), y, w1), X(xa), y], [...g.at(F, X(xa), va, w1), X(xa), va], [...g.at(F, X(xb), vb, w1), X(xb), vb]], F.nx, 0, F.nz); g.fan([[...g.at(F, X(xb), y, w0), 0, 0], [...g.at(F, X(xa), y, w0), 1, 0], [...g.at(F, X(xa), va, w0), 1, 1], [...g.at(F, X(xb), vb, w0), 0, 1]], -F.nx, 0, -F.nz); } };
  g.set(K.STUCCO, H.wall === T.trim ? '#e9dcc0' : mixColor(H.wall, T.trim, 0.25)); wallAt(-0.35, 0.12);
  g.set(K.SEAM, PALETTE.copper, { a: 9 }); for (let i = 0; i < n; i++) for (const s of [1, -1]) { const [xa, va] = right[i], [xb, vb] = right[i + 1], X = (x) => (s > 0 ? x : 2 * u - x), l = Math.hypot(xb - xa, vb - va) || 1, nu = (s * (vb - va)) / l, nv = -(xb - xa) / l; g.fan([[...g.at(F, X(xa), va, 0.26), 0, 0], [...g.at(F, X(xb), vb, 0.26), l, 0], [...g.at(F, X(xb), vb, -0.45), l, 0.7], [...g.at(F, X(xa), va, -0.45), 0, 0.7]], F.tx * nu, nv, F.tz * nu); g.fan([[...g.at(F, X(xa), va - 0.14, 0.26), 0, 0], [...g.at(F, X(xb), vb - 0.14, 0.26), l, 0], [...g.at(F, X(xb), vb, 0.26), l, 0.2], [...g.at(F, X(xa), va, 0.26), 0, 0.2]], F.nx, 0, F.nz); }
  win(H, F, u, y + h * 0.28, Math.min(2.2, w * 0.3), h * 0.42, W.OVAL, '#2f5a48', { off: 0.14, unit: 58 });
  g.level = 1; g.set(K.PLAIN, '#d9a93c'); for (const s of [-1, 1]) { const x = u + s * w * 0.27; g.poly(F, ovalPoints(x, y + h * 0.3, 0.32, 0.32, 10), 0.16); g.box(F, x - 0.04, x + 0.04, y - 0.9, y + h * 0.3, 0.13, 0.17, SIDES); } g.level = 0; H.top = Math.max(H.top, y + h);
}

export function jugendstil(H) {
  const maj = H.chance(0.3, 30); H.storeys(4.5, 3.6, 3.3); H.wall = maj ? '#efe9dc' : H.pick(['#e9dfc8', '#d3dccd', '#efd9b4', '#dfe3d6', '#e6cdb6'], 31); const trim = '#f7f2e4', green = H.pick(['#2f6350', '#3c7a63', '#35566a'], 32);
  const T = { margin: 0.95, pitch: 3.1, ww: 1.55, wh: 2.1, topScale: 0.85, type: W.SECESSION, win: green, trim, surround: true, pad: 0.12, hoods: ['none', 'none', 'none'], erker: 0.6, erkerDepth: 1.1, flowers: 0.1, balcony: 0.7, consoles: 0, fields: !maj, ornamentBg: mixColor(H.wall, '#ffffff', 0.35), frieze: mixColor(H.wall, '#f4edd8', 0.5), ornament: '#e9e2cc', quoins: false, pilasters: 'ends', iron: '#27503f',
    baseKind: H.chance(0.5, 33) ? K.RUSTIC : K.STUCCO, base: '#c9c2b1', wallKind: maj ? K.MAJOLICA : K.STUCCO, plinth: '#8b8f86', door: green, portalTrim: '#dfe0d0', portalHood: 'flat', shops: H.district === 'altstadt' ? 0.8 : 0.5, cornice: CORNICE.rich, atticWall: 0.5, accentRoof: PALETTE.copper };
  shell(H, T, { wall: '#ddd5c4', winColor: '#e8e6dc' });
  H.g.set(K.PLAIN, trim); H.g.ring(H.q, H.levels[0].h - 0.04, CORNICE.band, H.fronts); H.g.set(K.SEAM, PALETTE.copper, { a: 12 }); H.g.ring(H.q, H.eave - 0.1, [[0, 0], [0.75, 0.2], [0.8, 0.3], [0.8, 0.42], [0, 0.55]], H.fronts); H.g.set(K.PLAIN, trim); H.g.ring(H.q, H.eave - 0.3, CORNICE.eave, H.edges.map((e) => e.kind === 'rear' || e.kind === 'side'));
  mansard(H, T, { low: 2.6, wall: trim, color: H.chance(0.45, 34) ? PALETTE.copper : H.slate, kinds: ['seg'], winColor: green, topColor: '#74857f' });
  const main = H.edges[H.main]; if (main.F.L < 27 || H.chance(0.6, 35)) curvedGable(H, main, T, Math.min(9, main.F.L * 0.42), 4.1);
  chimneys(H, H.roof, '#d8cfbd');
  for (const c of streetCorners(H)) if (H.chance(0.4, 53) && H.floors > 3) turret(H, c, T, { dome: 'onion', r: 2.0 });
}
export { bays };

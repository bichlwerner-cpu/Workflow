/**
 * Dächer über beliebigen Vierecken. Geneigte Seiten steigen gleichmäßig an, die Dachflächen sind die untere Hülle dieser Ebenen;
 * an senkrechten Seiten (Neigung 0) entstehen Giebel bzw. Feuermauern.
 */
import { K, W } from './kinds.js';
import { offsetQuad, quadFrames, shiftFrame, sideFrame, shade, FACE } from './geo.js';
import { win, surround, railBox, SIDES } from './parts.js';

/** Dachform aus Viereck und Neigungen je Seite; h(x, z) liefert die Höhe über der Traufe. */
function roofShape(q, slopes) {
  const fr = quadFrames(q), E = fr.map((F, i) => ({ F, s: slopes[i], d: (x, z) => (F.ox - x) * F.nx + (F.oz - z) * F.nz })), on = E.filter((e) => e.s > 0);
  const h = (x, z) => on.reduce((m, e) => Math.min(m, e.d(x, z) * e.s), 1e9), faces = [];
  let peak = 0;
  for (const e of on) {
    let poly = q.map((p) => ({ x: p.x, z: p.z }));
    for (const o of on) {
      if (o === e) continue; const f = (p) => e.d(p.x, p.z) * e.s - o.d(p.x, p.z) * o.s, out = [];
      poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b); if (fa <= 1e-6) out.push(a); if ((fa < -1e-6 && fb > 1e-6) || (fa > 1e-6 && fb < -1e-6)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }); } });
      poly = out;
    }
    for (const p of poly) peak = Math.max(peak, h(p.x, p.z));
    faces.push({ e, poly });
  }
  /** Umriss entlang einer senkrechten Seite: [[u, h], …] */
  const profile = (i) => {
    const F = fr[i], at = (u) => h(F.ox + F.tx * u, F.oz + F.tz * u), us = [0, F.L];
    for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const g = (u) => { const x = F.ox + F.tx * u, z = F.oz + F.tz * u; return on[a].d(x, z) * on[a].s - on[b].d(x, z) * on[b].s; }, g0 = g(0), g1 = g(F.L); if (g0 * g1 < 0) { const u = (F.L * g0) / (g0 - g1); if (Math.abs(at(u) - on[a].d(F.ox + F.tx * u, F.oz + F.tz * u) * on[a].s) < 1e-3) us.push(u); } }
    return us.sort((a, b) => a - b).map((u) => [u, Math.max(0, at(u))]);
  };
  return { q, fr, h, faces, peak, profile };
}
function drawFaces(g, shape, y) {
  for (const { e, poly } of shape.faces) { const l = Math.hypot(e.s, 1), F = e.F; g.fan(poly.map((p) => { const d = e.d(p.x, p.z); return [p.x, y + shape.h(p.x, p.z), p.z, (p.x - F.ox) * F.tx + (p.z - F.oz) * F.tz, d * l]; }), (F.nx * e.s) / l, 1 / l, (F.nz * e.s) / l); }
}
/** Giebelwand bzw. überstehende Feuermauer entlang einer senkrechten Dachseite. pts: [[u, h], …] über y. */
function gableWall(H, F, pts, y, { raise = 0.35, kind = K.RAW, color = '#b8a88e', thick = 0.35 } = {}) {
  const g = H.g, up = pts.map(([u, h]) => [u, h + raise]);
  g.set(kind, color); g.fan([[...g.at(F, 0, y, 0), 0, y], [...g.at(F, F.L, y, 0), F.L, y], ...up.slice().reverse().map(([u, h]) => [...g.at(F, u, y + h, 0), u, y + h])], F.nx, 0, F.nz);
  if (!raise) return;
  for (let i = 0; i < up.length - 1; i++) {
    const [ua, ha] = up[i], [ub, hb] = up[i + 1], l = Math.hypot(ub - ua, hb - ha) || 1, nu = -(hb - ha) / l, nv = (ub - ua) / l;
    g.set(K.PLAIN, '#a59d90'); g.fan([[...g.at(F, ua, y + ha, 0.05), ua, 0], [...g.at(F, ub, y + hb, 0.05), ub, 0], [...g.at(F, ub, y + hb, -thick), ub, thick], [...g.at(F, ua, y + ha, -thick), ua, thick]], F.tx * nu, nv, F.tz * nu);
    g.set(kind, color); g.fan([[...g.at(F, ua, y + ha, -thick), ua, y + ha], [...g.at(F, ub, y + hb, -thick), ub, y + hb], [...g.at(F, ub, y + hb - raise - 0.3, -thick), ub, y + hb - raise], [...g.at(F, ua, y + ha - raise - 0.3, -thick), ua, y + ha - raise]], -F.nx, 0, -F.nz);
  }
}
const joined = (H, i) => H.data.attached && !H.fronts[i];

/** Walm-, Pult- oder Satteldach. slopes je Seite, 0 = senkrecht. */
export function hipRoof(H, slopes, { y = H.eave, q = H.q, over = 0.45, kind = K.TILE, color = H.tile, gable = {}, soffit = '#d9d0bf' } = {}) {
  const g = H.g, o = slopes.map((s, i) => (s > 0 ? over : joined(H, i) ? 0 : over * 0.7)), oq = offsetQuad(q, o), shape = roofShape(oq, slopes), y0 = y;
  g.set(kind, color); drawFaces(g, shape, y0);
  if (over > 0.1) { // Traufe: Stirnbrett und Untersicht
    g.set(K.PLAIN, soffit); g.ring(q, y0 - 0.16, [[0, 0], [over * 0.98, 0], [over, 0.16]], slopes.map((s) => s > 0));
    g.level = 1; g.set(K.METAL, '#8d8f8c'); g.ring(oq, y0 - 0.06, [[0, 0], [0.12, 0], [0.12, 0.1], [0, 0.1]], slopes.map((s) => s > 0)); g.level = 0;
  }
  slopes.forEach((s, i) => {
    if (s) return; const F = shape.fr[i], prof = shape.profile(i);
    if (!o[i]) { gableWall(H, F, prof, y0, gable); return; }
    const W0 = quadFrames(q)[i], l = o[(i + 1) % 4], r = o[(i + 3) % 4], inner = prof.map(([u, h], k) => (k === 0 ? [0, l * slopes[(i + 1) % 4]] : k === prof.length - 1 ? [W0.L, r * slopes[(i + 3) % 4]] : [u - l, h]));
    gableWall(H, W0, inner, y0, { ...gable, raise: 0 }); verge(H, F, prof, y0, o[i]);
  });
  H.top = Math.max(H.top, y0 + shape.peak); return (H.pitched = { ...shape, y: y0, at: (i, d) => y0 + d * slopes[i], knee: 0, height: (x, z) => y0 + shape.h(x, z) });
}
/** Ortgang bei überstehendem Giebeldach. */
function verge(H, F, pts, y, d) {
  const g = H.g; g.set(K.PLAIN, '#e6ddcc');
  for (let i = 0; i < pts.length - 1; i++) { const [ua, ha] = pts[i], [ub, hb] = pts[i + 1]; g.fan([[...g.at(F, ua, y + ha - 0.2, 0), ua, 0], [...g.at(F, ub, y + hb - 0.2, 0), ub, 0], [...g.at(F, ub, y + hb + 0.03, 0), ub, 0.2], [...g.at(F, ua, y + ha + 0.03, 0), ua, 0.2]], F.nx, 0, F.nz);
    const l = Math.hypot(ub - ua, hb - ha) || 1, s = hb > ha ? 1 : -1; g.ao = 0.6; g.fan([[...g.at(F, ua, y + ha - 0.2, 0), 0, 0], [...g.at(F, ub, y + hb - 0.2, 0), 1, 0], [...g.at(F, ub, y + hb - 0.2, -d), 1, 1], [...g.at(F, ua, y + ha - 0.2, -d), 0, 1]], (F.tx * s * Math.abs(hb - ha)) / l, -Math.abs(ub - ua) / l, (F.tz * s * Math.abs(hb - ha)) / l); g.ao = 1; }
}
/** Mansarddach: steiler Teil mit Schiefer, oben flach geneigt. Rückgabe enthält f(d): Höhe in Abstand d von der Traufe. */
export function mansardRoof(H, on, { y = H.eave, q = H.q, low = 2.9, inset = 1.05, slope = 0.42, over = 0.1, kind = K.SLATE, color = H.slate, topKind = K.SEAM, topColor = '#7d8489' } = {}) {
  const g = H.g, oq = offsetQuad(q, on.map((f) => (f ? over : 0))), uq = offsetQuad(oq, on.map((f) => (f ? -inset : 0))), fr = quadFrames(oq), l = Math.hypot(low, inset);
  g.set(kind, color);
  for (let i = 0; i < 4; i++) if (on[i]) { const F = fr[i], j = (i + 1) % 4, u = (p) => (p.x - F.ox) * F.tx + (p.z - F.oz) * F.tz; g.fan([[oq[j].x, y, oq[j].z, u(oq[j]), 0], [oq[i].x, y, oq[i].z, u(oq[i]), 0], [uq[i].x, y + low, uq[i].z, u(uq[i]), l], [uq[j].x, y + low, uq[j].z, u(uq[j]), l]], (F.nx * low) / l, inset / l, (F.nz * low) / l); }
  g.set(K.METAL, shade(color, 1.25)); g.ring(uq, y + low - 0.1, [[-0.02, 0], [0.16, 0.05], [0.16, 0.2], [-0.05, 0.24]], on);
  const upper = roofShape(uq, on.map((f) => (f ? slope : 0))); g.set(topKind, topColor, { a: 12 }); drawFaces(g, upper, y + low);
  for (let i = 0; i < 4; i++) if (!on[i]) { // Feuermauer mit geknicktem Umriss
    const F = fr[i], L = F.L, left = on[(i + 1) % 4], right = on[(i + 3) % 4], du = left ? inset : 0, pts = [];
    if (left) pts.push([0, 0]); for (const [u, h] of upper.profile(i)) pts.push([u + du, low + h]); if (right) pts.push([L, 0]);
    gableWall(H, F, pts, y);
  }
  H.top = Math.max(H.top, y + low + upper.peak);
  const f = (d) => (d < inset ? (d / inset) * low : low + (d - inset) * slope);
  return (H.pitched = { y, f, fr, inset, low, slope, at: (i, d) => y + f(d), knee: inset, height: (x, z) => { const d = Math.min(...fr.map((F, i) => (on[i] ? (F.ox - x) * F.nx + (F.oz - z) * F.nz : 1e9))); return y + f(Math.max(0, d)); } });
}
/** Abstand d von der Traufe, in dem das Dach die Höhe t (über Traufe) erreicht. */
const reach = (roof, t) => (roof.f ? (t < roof.low ? (t / roof.low) * roof.inset : roof.inset + (t - roof.low) / roof.slope) : t / roof.slope);

/** Dachgaube. kind: 'tri' | 'seg' | 'flat'; d0: Rückversatz der Vorderseite. */
export function dormer(H, F, u, roof, { w = 1.5, h = 1.95, d0 = 0.35, kind = 'tri', wall = '#e8e0d0', roofColor = H.slate, winColor = '#f3efe6', type = W.CASE, unit = 50, lift = 0.35 } = {}) {
  const g = H.g, limit = roof.f ? roof.inset + 0.95 : 6.5, bottom = Math.max(0, roof.f ? roof.f(d0) : d0 * roof.slope), y0 = roof.y + bottom, y1 = roof.y + bottom + lift + h, back = Math.min(limit, reach(roof, y1 - roof.y + 0.1)), D = shiftFrame(F, u - w / 2, -d0, w), dep = back - d0;
  g.set(K.PLAIN, wall); g.wall(D, 0, w, y0 - 0.05, y1);
  g.set(K.SEAM, shade(roofColor, 0.95), { a: 9 }); for (const [x, s] of [[0, -1], [w, 1]]) { const S = sideFrame(D, x, -dep, 0, s), near = s > 0 ? 0 : S.L, far = S.L - near; const yb = roof.y + (roof.f ? roof.f(d0 + 0.02) : bottom); g.fan([[...g.at(S, near, yb, 0), near, yb], [...g.at(S, far, y1, 0), far, y1], [...g.at(S, near, y1, 0), near, y1]], S.nx, 0, S.nz); }
  const ww = w - 0.46, wh = h - 0.42; surround(H, D, w / 2, y0 + lift - 0.05, ww, wh, wall, 0.12); win(H, D, w / 2, y0 + lift - 0.05, ww, wh, type, winColor, { unit });
  const o = 0.14, R = (x, yy, ww2) => g.at(D, x, yy, ww2); g.set(K.SEAM, roofColor, { a: 9 });
  if (kind === 'flat') { g.box(D, -o, w + o, y1, y1 + 0.16, -dep - 0.4, o + 0.12); }
  else {
    const n = kind === 'tri' ? 2 : 6, prof = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return kind === 'tri' ? [-o + t * (w + 2 * o), y1 + (0.5 - Math.abs(t - 0.5)) * w * 0.8] : [w / 2 - Math.cos(t * Math.PI) * (w / 2 + o), y1 + Math.sin(t * Math.PI) * w * 0.34]; });
    for (let i = 0; i < n; i++) { const [xa, ya] = prof[i], [xb, yb] = prof[i + 1], l = Math.hypot(xb - xa, yb - ya), nu = -(yb - ya) / l, nv = (xb - xa) / l, rb = (yy) => -Math.min(limit, reach(roof, yy - roof.y)) + d0 - 0.1; g.fan([[...R(xa, ya, o), 0, 0], [...R(xb, yb, o), 0, l], [...R(xb, yb, rb(yb)), o - rb(yb), l], [...R(xa, ya, rb(ya)), o - rb(ya), 0]], D.tx * nu, nv, D.tz * nu); }
    if (roof.f) g.fan(prof.map(([x, v]) => [...R(x, v, d0 - limit - 0.09), x, v]), -D.nx, 0, -D.nz); // Rückseite, wo die Gaube über den Dachknick ragt
    g.set(K.PLAIN, wall); g.poly(D, prof, 0.02);
    const rim = ([x, v]) => (kind === 'tri' ? [x, v - 0.15] : [w / 2 + (x - w / 2) * 0.86, y1 - 0.08 + (v - y1) * 0.86]); // Stirnblende
    g.level = 1; for (let i = 0; i < n; i++) g.poly(D, [rim(prof[i]), rim(prof[i + 1]), prof[i + 1], prof[i]], o + 0.01); g.level = 0;
  }
  H.top = Math.max(H.top, y1);
}
/** Kamin mit Putz, Abdeckung und Tonrohren. */
export function chimney(H, x, z, y0, y1, { len = 1.7, wid = 0.6, rot = 0, color = '#b9a58c', kind = K.STUCCO } = {}) {
  const g = H.g; g.set(kind, color); g.block(x, y0, z, len, y1 - y0, wid, rot, SIDES | FACE.BACK); g.set(K.PLAIN, '#8f877a'); g.block(x, y1, z, len + 0.2, 0.14, wid + 0.2, rot);
  g.level = 2; g.set(K.PLAIN, '#a8583c'); const n = Math.max(2, Math.floor(len / 0.5)); for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n - 0.5) * (len - 0.15), px = x + Math.cos(rot) * t, pz = z + Math.sin(rot) * t; g.lathe(px, pz, [[0.13, y1 + 0.14], [0.11, y1 + 0.6], [0, y1 + 0.6]], 6); } g.level = 0;
  H.top = Math.max(H.top, y1 + 0.4);
}
/** Flachdach mit Attika. */
export function flatRoof(H, { q = H.q, y = H.eave, kind = K.GRAVEL, color = '#a9a59b', parapet = 0.7, wall = '#dedbd3', wallKind = K.PLAIN, coping = '#8f969b', on = [1, 1, 1, 1] } = {}) {
  const g = H.g, t = 0.3; g.set(wallKind, wall); g.ring(q, y, [[0, 0], [0, parapet]], on); g.set(K.METAL, coping); g.ring(q, y + parapet, [[0, 0], [0.06, 0], [0.06, 0.08], [-t, 0.08], [-t, 0]], on);
  const iq = offsetQuad(q, -t); g.set(wallKind, shade(wall, 0.85)); quadFrames(iq).forEach((F, i) => on[i] && g.fan([[...g.at(F, 0, y + 0.1, 0), 0, 0], [...g.at(F, F.L, y + 0.1, 0), F.L, 0], [...g.at(F, F.L, y + parapet, 0), F.L, parapet], [...g.at(F, 0, y + parapet, 0), 0, parapet]], -F.nx, 0, -F.nz));
  g.set(kind, color, { seed: H.seed & 255 }); g.cap(iq, y + 0.1); H.top = Math.max(H.top, y + parapet); return { iq, y: y + 0.1 };
}
/** Photovoltaik: auf Schrägdächern flach aufliegend, auf Flachdächern aufgeständerte Reihen. */
export function solar(H, roof) {
  const g = H.g;
  if (roof.flat) {
    const { iq, y } = roof.flat, fr = quadFrames(iq), F = fr[2], D = Math.min(fr[1].L, fr[3].L), rows = Math.min(7, Math.floor((D - 2.5) / 2.4)), n = Math.min(14, Math.floor((F.L - 2.6) / 1.05));
    for (let i = 0; i < rows; i++) { const w = -1.4 - i * 2.4, u0 = (F.L - n * 1.05) / 2, u1 = u0 + n * 1.05; if (roof.keep?.(g.at(F, (u0 + u1) / 2, 0, w))) continue; const s = Math.sin(0.35) * 1.7, c = Math.cos(0.35) * 1.7; g.set(K.SOLAR, '#0c1830'); g.fan([[...g.at(F, u0, y + 0.25, w), 0, 0], [...g.at(F, u1, y + 0.25, w), n * 1.05, 0], [...g.at(F, u1, y + 0.25 + s, w - c), n * 1.05, 1.7], [...g.at(F, u0, y + 0.25 + s, w - c), 0, 1.7]], F.nx * 0.343, 0.939, F.nz * 0.343); g.level = 1; g.set(K.METAL, '#9ba1a6'); g.fan([[...g.at(F, u0, y, w - c), 0, 0], [...g.at(F, u1, y, w - c), n, 0], [...g.at(F, u1, y + 0.25 + s, w - c), n, 1], [...g.at(F, u0, y + 0.25 + s, w - c), 0, 1]], -F.nx, 0, -F.nz); g.level = 0; }
    return;
  }
  // die am stärksten nach Süden geneigte freie Fläche
  const face = roof.solarFaces?.slice().sort((a, b) => b.F.nz * 2 + b.F.L * 0.02 - (a.F.nz * 2 + a.F.L * 0.02))[0]; if (!face) return;
  const { F, y, slope, d0, d1 } = face, l = Math.hypot(1, slope), rows = Math.max(1, Math.min(3, Math.floor(((d1 - d0) * l - 0.5) / 1.7))), n = Math.floor((F.L - 5) / 1.05); if (n < 3) return;
  const u0 = (F.L - n * 1.05) / 2, P = (u, s, k) => { const d = d0 + (0.3 + s) / l; return [...g.at(F, u, y + (d - d0) * slope + 0.14, -d), u - u0, k]; };
  g.set(K.SOLAR, '#0c1830'); g.fan([P(u0, 0, 0), P(u0 + n * 1.05, 0, 0), P(u0 + n * 1.05, rows * 1.7, rows * 1.7), P(u0, rows * 1.7, rows * 1.7)], (F.nx * slope) / l, 1 / l, (F.nz * slope) / l);
}
/** Notdach beim Dachausbau: Planen und offene Sparren folgen der Dachfläche der Seite i bis zu First und Grat. */
export function tarpRoof(H, i) {
  const g = H.g, R = H.pitched, F = R.fr[i], lift = 0.28, n = Math.max(3, Math.round(F.L / 2.9)), s = F.L / n;
  const reachUp = (u) => { let d = 0; while (d < 12) { const [x, , z] = g.at(F, u, 0, -(d + 0.25)); if (Math.abs(R.height(x, z) - R.at(i, d + 0.25)) > 0.05) break; d += 0.25; } return d; };
  for (let k = 0; k < n; k++) {
    const open = H.r(350, k) < 0.25, a = k * s + 0.04, b = (k + 1) * s - 0.04, P = (u, d) => [...g.at(F, u, R.at(i, d) + lift, -d), u, d], da = reachUp(a), db = reachUp(b);
    for (const [lo, hi] of R.knee ? [[0.1, R.knee], [R.knee, 12]] : [[0.1, 12]]) {
      const ha = Math.min(da, hi), hb = Math.min(db, hi); if (Math.max(ha, hb) - lo < 0.3) continue; const t = (R.at(i, lo + 0.2) - R.at(i, lo)) / 0.2, l = Math.hypot(t, 1), normal = [(F.nx * t) / l, 1 / l, (F.nz * t) / l];
      if (!open) { g.set(K.NET, H.r(351, k) > 0.5 ? '#e3e6e6' : '#4b83b8', { seed: k * 9 }); g.fan([P(a, Math.min(lo, ha)), P(b, Math.min(lo, hb)), P(b, hb), P(a, ha)], ...normal); continue; }
      g.set(K.WOOD, '#3a2c20', { a: 0 }); g.fan([P(a, Math.min(lo, ha)), P(b, Math.min(lo, hb)), P(b, hb), P(a, ha)].map((p) => [p[0], p[1] - 0.2, p[2], p[3], p[4]]), ...normal); g.set(K.WOOD, '#d2a868', { a: 1 }); for (let m = 0; m <= 3; m++) { const u = a + ((b - a) * m) / 3, top = Math.min(hi, ha + ((hb - ha) * m) / 3); if (top > lo) g.beam(P(u, lo).slice(0, 3), P(u, top).slice(0, 3), 0.07); }
    }
  }
}
/** Ausgebautes Dachgeschoß: durchlaufende Glasgauben mit Zinkrahmen und kleiner Dachterrasse. */
export function glassAttic(H, F, roof, { u0 = 1.4, u1 = F.L - 1.4 } = {}) {
  const g = H.g, n = Math.max(1, Math.round((u1 - u0) / 4.6)), step = (u1 - u0) / n;
  for (let i = 0; i < n; i++) {
    const w = step - 0.9, u = u0 + (i + 0.5) * step, d0 = 0.55, b = roof.f ? roof.f(d0) : d0 * roof.slope, y0 = roof.y + b, y1 = roof.y + Math.max(b + 2.35, (roof.low ?? 0) + 0.25), back = Math.min(6.5, reach(roof, y1 - roof.y)), D = shiftFrame(F, u - w / 2, -d0, w);
    g.set(K.METAL, '#3d444b'); g.box(D, 0, w, y0 - 0.1, y1, -(back - d0), 0, SIDES); g.box(D, -0.12, w + 0.12, y1, y1 + 0.2, -(back - d0) - 0.5, 0.35);
    const m = Math.max(1, Math.round(w / 1.6)), pw = (w - 0.2) / m; for (let k = 0; k < m; k++) win(H, D, 0.1 + pw * (k + 0.5), y0 + 0.1, pw - 0.06, y1 - y0 - 0.2, W.DORMER, '#2f353b', { unit: 54 + i, n: k });
    H.top = Math.max(H.top, y1 + 0.2);
    if (i % 2 === 0) { H.c.level = 1; railBox(H, D, 0.05, w - 0.05, y0 - 0.05, 0.95, 0.45, '#30363b', K.RAILPLAIN); }
  }
}
/** Dachflächenfenster, liegt in der Dachebene. d: Abstand von der Traufe. */
export function skylight(H, F, roof, u, d, w = 0.9, len = 1.3) {
  const g = H.g, s = roof.slope, l = Math.hypot(1, s), P = (x, k, a, b) => [...g.at(F, x, roof.y + (d + k / l) * s + 0.07 * l, -(d + k / l)), a, b];
  g.set(K.WIN + W.DORMER, '#4a4f54', { a: w * 20, b: len * 20, seed: (H.r(91, Math.round(u * 3)) * 255) | 0, layer: 1 }); g.fan([P(u - w / 2, 0, 0, 0), P(u + w / 2, 0, w, 0), P(u + w / 2, len, w, len), P(u - w / 2, len, 0, len)], (F.nx * s) / l, 1 / l, (F.nz * s) / l);
}

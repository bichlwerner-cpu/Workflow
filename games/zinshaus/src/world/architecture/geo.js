/**
 * Geometrieschreiber für die Häuser. Alles wird in vorbelegte Felder geschrieben, damit ein Umbau nur Millisekunden dauert.
 * Fassaden rechnen in einem Fassadenrahmen: u = Meter nach rechts (von außen gesehen), v = Höhe, w = Meter nach außen.
 * Drei Detailstufen (level 0..2) landen hintereinander im Index; die Stadt zeichnet je nach Entfernung nur den Anfang.
 */
const LEVELS = 3;

const colors = new Map();
/** '#rrggbb' → [r, g, b] in 0..255 */
export function rgb(hex) {
  if (typeof hex !== 'string') return hex;
  let c = colors.get(hex);
  if (!c) colors.set(hex, (c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))));
  return c;
}
export const mixColor = (a, b, t) => { a = rgb(a); b = rgb(b); return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t); };
export const shade = (c, f) => rgb(c).map((x) => Math.min(255, x * f));

/** Höchster Punkt eines fertigen Netzes (Geo.finish) senkrecht über (x, z), nur grobe Detailstufe. null, wenn dort nichts ist. */
export function netHeight({ pos: p, index, counts }, x, z) {
  let best = null;
  for (let k = 0; k < counts[0]; k += 3) {
    const a = index[k] * 3, b = index[k + 1] * 3, c = index[k + 2] * 3, ax = p[a] - x, az = p[a + 2] - z, bx = p[b] - x, bz = p[b + 2] - z, cx = p[c] - x, cz = p[c + 2] - z, area = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(area) < 1e-6) continue; const u = (bx * cz - cx * bz) / area, v = (cx * az - ax * cz) / area, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
    const y = u * p[a + 1] + v * p[b + 1] + w * p[c + 1]; if (best == null || y > best) best = y;
  }
  return best;
}

/** Rahmen einer Vierecksseite: Ursprung links (von außen gesehen). */
export function makeFrame(ax, az, bx, bz) {
  const L = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / L, tz = (bz - az) / L;
  return { ox: ax, oz: az, tx, tz, nx: -tz, nz: tx, L };
}
/** Rahmen parallel verschoben: du nach rechts, dw nach außen, neue Länge L. */
export const shiftFrame = (F, du, dw, L = F.L) => ({ ...F, ox: F.ox + F.tx * du + F.nx * dw, oz: F.oz + F.tz * du + F.nz * dw, L });
/** Rahmen um 90° gedreht: dir = 1 rechte Flanke (blickt nach +t), dir = -1 linke Flanke. */
export function sideFrame(F, u, w0, w1, dir) {
  const a = [F.ox + F.tx * u + F.nx * w0, F.oz + F.tz * u + F.nz * w0], b = [F.ox + F.tx * u + F.nx * w1, F.oz + F.tz * u + F.nz * w1];
  return dir > 0 ? makeFrame(...b, ...a) : makeFrame(...a, ...b);
}

/** Verschiebt die Kanten eines Vierecks um d[i] nach außen; Ecken bleiben sauber auf Gehrung. */
export function offsetQuad(q, d) {
  const E = q.map((a, i) => { const b = q[(i + 1) % 4], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = (b.z - a.z) / L, nz = -(b.x - a.x) / L; return { nx, nz, c: nx * a.x + nz * a.z + (Array.isArray(d) ? d[i] : d) }; });
  return q.map((_, i) => { const A = E[(i + 3) % 4], B = E[i], det = A.nx * B.nz - B.nx * A.nz; return { x: (A.c * B.nz - B.c * A.nz) / det, z: (A.nx * B.c - B.nx * A.c) / det }; });
}
/** Punkt im Viereck: u West→Ost, v Nord→Süd. */
export function inQuad(q, u, v) {
  const m = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  return m(m(q[0], q[1], u), m(q[3], q[2], u), v);
}
export const subQuad = (q, u0, u1, v0, v1) => [inQuad(q, u0, v0), inQuad(q, u1, v0), inQuad(q, u1, v1), inQuad(q, u0, v1)];
/** Fassadenrahmen aller vier Seiten eines Vierecks. */
export const quadFrames = (q) => q.map((a, i) => { const b = q[(i + 1) % 4]; return makeFrame(b.x, b.z, a.x, a.z); });

export const FACE = { FRONT: 1, TOP: 2, BOTTOM: 4, LEFT: 8, RIGHT: 16, BACK: 32 };
const OPEN = 1 | 2 | 4 | 8 | 16;

export class Geo {
  constructor(size = 24000) {
    this.room = 0; this.lists = Array.from({ length: LEVELS + 1 }, () => ({ a: new Uint32Array(size), n: 0 }));
    this.grow(size); this.reset();
  }
  grow(size) {
    const next = (C, k, old) => { const a = new C(size * k); if (old) a.set(old); return a; };
    this.pos = next(Float32Array, 3, this.pos); this.nrm = next(Int8Array, 4, this.nrm); this.tint = next(Uint8Array, 4, this.tint);
    this.uv = next(Float32Array, 2, this.uv); this.mat = next(Uint8Array, 4, this.mat); this.room = size;
  }
  reset() { this.n = 0; for (const l of this.lists) l.n = 0; this.level = 0; this.bounds = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; this.set(0, '#ffffff'); return this; }

  /** Aktuelles Material. a, b: Parameter je Art (0..255), seed 0..255, ao 0..1, layer 0..3 zieht Auflagen im Tiefenpuffer nach vorn. */
  set(kind, color, { a = 0, b = 0, seed = 0, ao = 1, layer = 0 } = {}) {
    const c = rgb(color);
    this.k = kind; this.cr = c[0]; this.cg = c[1]; this.cb = c[2]; this.pa = Math.max(0, Math.min(255, Math.round(a))); this.pb = Math.max(0, Math.min(255, Math.round(b)));
    this.sd = seed & 255; this.ao = ao; this.layer = layer; return this;
  }
  vert(x, y, z, nx, ny, nz, u, v, ao = this.ao) {
    const i = this.n++; if (i >= this.room) this.grow(this.room * 2);
    const p = i * 3, q = i * 4, t = i * 2, B = this.bounds;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z; this.nrm[q] = nx * 127; this.nrm[q + 1] = ny * 127; this.nrm[q + 2] = nz * 127;
    this.tint[q] = this.cr; this.tint[q + 1] = this.cg; this.tint[q + 2] = this.cb; this.tint[q + 3] = Math.round(Math.max(0, Math.min(1, ao)) * 63) * 4 + this.layer;
    this.uv[t] = u; this.uv[t + 1] = v; this.mat[q] = this.k; this.mat[q + 1] = this.sd; this.mat[q + 2] = this.pa; this.mat[q + 3] = this.pb;
    if (x < B[0]) B[0] = x; if (y < B[1]) B[1] = y; if (z < B[2]) B[2] = z; if (x > B[3]) B[3] = x; if (y > B[4]) B[4] = y; if (z > B[5]) B[5] = z;
    return i;
  }
  tri(a, b, c) {
    const l = this.lists[this.level === 0 ? (this.layer ? 0 : 1) : this.level + 1]; // Auflagen zuerst, spart Überzeichnung
    if (l.n + 3 > l.a.length) { const n = new Uint32Array(l.a.length * 2); n.set(l.a); l.a = n; }
    l.a[l.n++] = a; l.a[l.n++] = b; l.a[l.n++] = c;
  }
  quadIdx(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Ebenes Vieleck (konvex) mit vorgegebener Normale; Punkte [x, y, z, u, v, ao?]. Umlaufsinn wird selbst bestimmt. */
  fan(pts, nx, ny, nz) {
    if (pts.length < 3) return;
    let ax = 0, ay = 0, az = 0; const o = pts[0];
    for (let i = 1; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], x1 = p[0] - o[0], y1 = p[1] - o[1], z1 = p[2] - o[2], x2 = q[0] - o[0], y2 = q[1] - o[1], z2 = q[2] - o[2]; ax += y1 * z2 - z1 * y2; ay += z1 * x2 - x1 * z2; az += x1 * y2 - y1 * x2; }
    const flip = ax * nx + ay * ny + az * nz < 0, first = this.n;
    for (const p of pts) this.vert(p[0], p[1], p[2], nx, ny, nz, p[3], p[4], p[5] ?? this.ao);
    for (let i = 1; i < pts.length - 1; i++) flip ? this.tri(first, first + i + 1, first + i) : this.tri(first, first + i, first + i + 1);
  }
  /** Punkt im Fassadenrahmen → Weltkoordinaten */
  at(F, u, v, w) { return [F.ox + F.tx * u + F.nx * w, v, F.oz + F.tz * u + F.nz * w]; }
  fv(F, u, v, w, n, tu, tv, ao) { // n: 0 vorn, 1 oben, 2 unten, 3 links, 4 rechts, 5 hinten
    const nx = n === 0 ? F.nx : n === 5 ? -F.nx : n === 3 ? -F.tx : n === 4 ? F.tx : 0, nz = n === 0 ? F.nz : n === 5 ? -F.nz : n === 3 ? -F.tz : n === 4 ? F.tz : 0;
    return this.vert(F.ox + F.tx * u + F.nx * w, v, F.oz + F.tz * u + F.nz * w, nx, n === 1 ? 1 : n === 2 ? -1 : 0, nz, tu, tv, ao);
  }
  /** Wandfläche; uv in Metern, damit Muster über die ganze Fassade laufen. */
  wall(F, u0, u1, v0, v1, w = 0, ao = this.ao) {
    const a = this.fv(F, u0, v0, w, 0, u0, v0, ao), b = this.fv(F, u1, v0, w, 0, u1, v0, ao), c = this.fv(F, u1, v1, w, 0, u1, v1, this.ao), d = this.fv(F, u0, v1, w, 0, u0, v1, this.ao);
    this.quadIdx(a, b, c, d);
  }
  /** Auflage mit eigenem Ursprung: uv läuft von (0,0) unten links in Metern. */
  panel(F, u0, u1, v0, v1, w) {
    const a = this.fv(F, u0, v0, w, 0, 0, 0), b = this.fv(F, u1, v0, w, 0, u1 - u0, 0), c = this.fv(F, u1, v1, w, 0, u1 - u0, v1 - v0), d = this.fv(F, u0, v1, w, 0, 0, v1 - v0);
    this.quadIdx(a, b, c, d);
  }
  /** Auflage mit uv 0..1 (Schilder). */
  sign(F, u0, u1, v0, v1, w) {
    const a = this.fv(F, u0, v0, w, 0, 0, 0), b = this.fv(F, u1, v0, w, 0, 1, 0), c = this.fv(F, u1, v1, w, 0, 1, 1), d = this.fv(F, u0, v1, w, 0, 0, 1);
    this.quadIdx(a, b, c, d);
  }
  /** Quader im Fassadenrahmen. faces: Bitmaske aus FACE. */
  box(F, u0, u1, v0, v1, w0, w1, faces = OPEN) {
    const q = (n, A, B, C, D, ao) => { const a = this.fv(F, ...A, n, ...this.boxUv(n, A), ao), b = this.fv(F, ...B, n, ...this.boxUv(n, B), ao), c = this.fv(F, ...C, n, ...this.boxUv(n, C), ao), d = this.fv(F, ...D, n, ...this.boxUv(n, D), ao); this.quadIdx(a, b, c, d); };
    if (faces & 1) q(0, [u0, v0, w1], [u1, v0, w1], [u1, v1, w1], [u0, v1, w1], this.ao);
    if (faces & 2) q(1, [u0, v1, w1], [u1, v1, w1], [u1, v1, w0], [u0, v1, w0], this.ao);
    if (faces & 4) q(2, [u0, v0, w0], [u1, v0, w0], [u1, v0, w1], [u0, v0, w1], this.ao * 0.55);
    if (faces & 8) q(3, [u0, v0, w0], [u0, v0, w1], [u0, v1, w1], [u0, v1, w0], this.ao);
    if (faces & 16) q(4, [u1, v0, w1], [u1, v0, w0], [u1, v1, w0], [u1, v1, w1], this.ao);
    if (faces & 32) q(5, [u1, v0, w0], [u0, v0, w0], [u0, v1, w0], [u1, v1, w0], this.ao);
  }
  boxUv(n, p) { return n === 0 || n === 5 ? [p[0], p[1]] : n < 3 ? [p[0], p[2]] : [p[2], p[1]]; }
  /** Freistehender Quader: Mitte (x, z), Unterkante y, Maße, Drehung. */
  block(x, y, z, sx, sy, sz, rot = 0, faces = OPEN | 32) {
    const c = Math.cos(rot), s = Math.sin(rot);
    this.box({ ox: x - (c * sx) / 2, oz: z - (s * sx) / 2, tx: c, tz: s, nx: -s, nz: c, L: sx }, 0, sx, y, y + sy, -sz / 2, sz / 2, faces);
  }
  /** Gesims: Profil [[w, v], …] von unten nach oben entlang u gezogen. */
  prof(F, u0, u1, v, pts, caps = true) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [w0, a] = pts[i], [w1, b] = pts[i + 1], dl = Math.hypot(w1 - w0, b - a) || 1, nw = (b - a) / dl, ny = -(w1 - w0) / dl, nx = F.nx * nw, nz = F.nz * nw, ao = ny < -0.5 ? this.ao * 0.55 : this.ao;
      const p = (u, w, y, tv) => this.vert(F.ox + F.tx * u + F.nx * w, v + y, F.oz + F.tz * u + F.nz * w, nx, ny, nz, u, tv, ao);
      this.quadIdx(p(u0, w0, a, a), p(u1, w0, a, a), p(u1, w1, b, b), p(u0, w1, b, b));
    }
    if (caps) for (const [u, s] of [[u0, -1], [u1, 1]]) this.fan(pts.map(([w, y]) => [...this.at(F, u, v + y, w), w, y]), F.tx * s, 0, F.tz * s);
  }
  /** Vieleck [[u, v], …] vor der Fassade, uv in Metern ab (ou, ov). */
  poly(F, pts, w, ou = 0, ov = 0) { this.fan(pts.map(([u, v]) => [...this.at(F, u, v, w), u - ou, v - ov]), F.nx, 0, F.nz); }
  /** Vieleck mit Dicke: Vorderseite bei w1, Mantel bis w0. closed: auch Unterkante. */
  prism(F, pts, w0, w1, { back = false } = {}) {
    this.poly(F, pts, w1);
    if (back) this.fan(pts.map(([u, v]) => [...this.at(F, u, v, w0), u, v]), -F.nx, 0, -F.nz);
    for (let i = 0; i < pts.length; i++) {
      const [ua, va] = pts[i], [ub, vb] = pts[(i + 1) % pts.length], l = Math.hypot(ub - ua, vb - va); if (l < 1e-4) continue;
      const nu = (vb - va) / l, nv = -(ub - ua) / l; if (nv < -0.99 && va < 0.02) continue;
      this.fan([[...this.at(F, ua, va, w1), 0, 0], [...this.at(F, ub, vb, w1), l, 0], [...this.at(F, ub, vb, w0), l, w1 - w0], [...this.at(F, ua, va, w0), 0, w1 - w0]], F.tx * nu, nv, F.tz * nu);
    }
  }
  /** Gesims rund um ein Viereck, auf Gehrung. on: welche Seiten; Stirnflächen dort, wo die Nachbarseite fehlt. */
  ring(q, y, pts, on = [1, 1, 1, 1]) {
    const qs = pts.map(([w]) => offsetQuad(q, on.map((f) => (f ? w : 0)))), fr = quadFrames(q);
    for (let i = 0; i < 4; i++) {
      if (!on[i]) continue;
      const F = fr[i], j = (i + 1) % 4;
      for (let s = 0; s < pts.length - 1; s++) {
        const [w0, a] = pts[s], [w1, b] = pts[s + 1], dl = Math.hypot(w1 - w0, b - a) || 1, nw = (b - a) / dl, ny = -(w1 - w0) / dl, ao = ny < -0.5 ? this.ao * 0.55 : this.ao;
        const p = (c, h) => this.vert(c.x, y + h, c.z, F.nx * nw, ny, F.nz * nw, (c.x - F.ox) * F.tx + (c.z - F.oz) * F.tz, y + h, ao);
        this.quadIdx(p(qs[s][j], a), p(qs[s][i], a), p(qs[s + 1][i], b), p(qs[s + 1][j], b));
      }
      if (!on[j]) this.fan(pts.map(([w, h], s) => [qs[s][j].x, y + h, qs[s][j].z, w, h]), -F.tx, 0, -F.tz);
      if (!on[(i + 3) % 4]) this.fan(pts.map(([w, h], s) => [qs[s][i].x, y + h, qs[s][i].z, w, h]), F.tx, 0, F.tz);
    }
  }
  /** Waagrechte Fläche über einem Viereck. */
  cap(q, y, up = true) { this.fan(q.map((c) => [c.x, y, c.z, c.x, c.z]), 0, up ? 1 : -1, 0); }
  /** Körper über einem Viereck: vier Wände und Deckel. */
  volume(q, y0, y1, { top = true, bottom = false, on = [1, 1, 1, 1] } = {}) {
    quadFrames(q).forEach((F, i) => on[i] && this.wall(F, 0, F.L, y0, y1)); if (top) this.cap(q, y1); if (bottom) this.cap(q, y0, false);
  }
  /** Mantel über einem geschlossenen konvexen Umriss [{x, z}, …] (im Uhrzeigersinn von oben), weich schattiert; base = Nullpunkt der Musterhöhe. */
  loop(pts, y0, y1, base = 0) {
    const n = pts.length, ring = []; let u = 0;
    for (let i = 0; i <= n; i++) { const a = pts[(i + n - 1) % n], p = pts[i % n], b = pts[(i + 1) % n], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = dz / l, nz = -dx / l; if (i) u += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z); ring.push([this.vert(p.x, y0, p.z, nx, 0, nz, -u, y0 - base), this.vert(p.x, y1, p.z, nx, 0, nz, -u, y1 - base)]); }
    for (let i = 0; i < n; i++) this.quadIdx(ring[i + 1][0], ring[i][0], ring[i][1], ring[i + 1][1]);
  }
  /** Drehkörper: Profil [[r, y], …] von unten nach oben, a0..a1 im Bogenmaß. */
  lathe(cx, cz, pts, seg = 8, a0 = 0, a1 = Math.PI * 2, smooth = true) {
    for (let s = 0; s < pts.length - 1; s++) {
      const [r0, y0] = pts[s], [r1, y1] = pts[s + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = -(r1 - r0) / l, rm = Math.max(r0, r1);
      let prev = null;
      for (let k = 0; k <= seg; k++) {
        const a = a0 + ((a1 - a0) * k) / seg, c = Math.cos(a), sn = Math.sin(a);
        if (smooth) { const lo = this.vert(cx + c * r0, y0, cz + sn * r0, c * nr, ny, sn * nr, a * rm, y0), hi = this.vert(cx + c * r1, y1, cz + sn * r1, c * nr, ny, sn * nr, a * rm, y1); if (prev) this.quadIdx(lo, prev[0], prev[1], hi); prev = [lo, hi]; }
        else { if (prev) { const m = (a + prev[2]) / 2, nx = Math.cos(m) * nr, nz = Math.sin(m) * nr, p = prev; this.fan([[cx + p[0] * r0, y0, cz + p[1] * r0, p[2] * rm, y0], [cx + p[0] * r1, y1, cz + p[1] * r1, p[2] * rm, y1], [cx + c * r1, y1, cz + sn * r1, a * rm, y1], [cx + c * r0, y0, cz + sn * r0, a * rm, y0]], nx, ny, nz); } prev = [c, sn, a]; }
      }
    }
  }
  /** Stab zwischen zwei Raumpunkten mit quadratischem Querschnitt (r = halbe Breite). */
  beam(a, b, r) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, x = d.map((c) => c / l), up = Math.abs(x[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (p) => { const m = Math.hypot(...p); return p.map((c) => c / m); };
    const s = unit(cross(x, up)), t = cross(s, x);
    for (const [n, m] of [[s, t], [t, s], [s.map((c) => -c), t], [t.map((c) => -c), s]]) {
      const c = (base, sg) => [0, 1, 2].map((i) => base[i] + n[i] * r + m[i] * r * sg);
      this.fan([[...c(a, -1), 0, 0], [...c(a, 1), 0, 2 * r], [...c(b, 1), l, 2 * r], [...c(b, -1), l, 0]], ...n);
    }
  }
  /** Schnappschuss für die Stadt: Felder in passender Länge, Index nach Detailstufen, Zähler je Stufe. */
  finish() {
    if (!this.n) { this.set(0, '#000000'); for (let i = 0; i < 3; i++) this.vert(0, 0, 0, 0, 1, 0, 0, 0); this.tri(0, 1, 2); }
    const index = new Uint32Array(this.lists.reduce((a, l) => a + l.n, 0)), counts = []; let n = 0;
    this.lists.forEach((l, i) => { index.set(l.a.subarray(0, l.n), n); n += l.n; if (i) counts.push(n); });
    const v = this.n;
    return { n: v, pos: this.pos.slice(0, v * 3), nrm: this.nrm.slice(0, v * 4), tint: this.tint.slice(0, v * 4), uv: this.uv.slice(0, v * 2), mat: this.mat.slice(0, v * 4), index, counts, box: [...this.bounds] };
  }
}

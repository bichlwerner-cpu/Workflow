/**
 * Geometrie-Baukasten der Umgebung: sammelt Dreiecke mit Farbe und Oberflächenkennung in einem einzigen Netz,
 * damit hunderte Kleinteile (Bänke, Marktstände, Dom, Brücken) in wenigen Zeichenaufrufen landen.
 *
 * Alle Körper stehen auf ihrer Grundfläche (y = Unterkante). push/pop setzt ein lokales Koordinatensystem.
 */
import * as THREE from 'three';

/** Oberflächenkennung für den Shader in materials.js. */
export const FX = { matte: 0, window: 1, lamp: 2, stone: 3, tiles: 4, dom: 5, metal: 6, wood: 7, leaf: 8, bulbs: 9, brick: 10, glass: 11, pool: 12, slate: 13 };

const colors = new Map(), tmp = new THREE.Color();
/** Farbe '#rrggbb' → lineares [r, g, b] */
export function rgb(hex) {
  let c = colors.get(hex);
  if (!c) { tmp.set(hex); c = [tmp.r, tmp.g, tmp.b]; colors.set(hex, c); }
  return c;
}
export const TAU = Math.PI * 2;
const V = new THREE.Vector3(), N = new THREE.Vector3(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();

export class Kit {
  constructor() {
    this.pos = []; this.nor = []; this.col = []; this.fxs = []; this.idx = [];
    this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.stack = [];
    this.c = [1, 1, 1]; this.f = 0; this.phase = 0; this.foot = 1; // foot: Abdunklung am Fuß senkrechter Flächen
  }
  get empty() { return !this.idx.length; }
  get triangles() { return this.idx.length / 3; }

  // ── Zustand ──
  /** Farbe und Oberfläche; shade hellt auf oder dunkelt ab, phase (0..1) streut Lichter und Fenster. */
  use(hex, fx = 0, shade = 1, phase = 0) { const c = rgb(hex); this.c = shade === 1 ? c : [c[0] * shade, c[1] * shade, c[2] * shade]; this.f = fx; this.phase = phase; return this; }
  push(x, y, z, ry = 0, scale = 1, rx = 0, rz = 0) {
    this.stack.push(this.m.clone());
    typeof scale === 'number' ? S.set(scale, scale, scale) : S.set(...scale);
    this.m.multiply(M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S)); this.nm.getNormalMatrix(this.m);
    return this;
  }
  pop() { this.m = this.stack.pop(); this.nm.getNormalMatrix(this.m); return this; }
  /** Führt fn in einem verschobenen/gedrehten System aus. */
  at(x, y, z, ry, fn, scale = 1) { this.push(x, y, z, ry, scale); fn(this); return this.pop(); }

  // ── Grundbausteine ──
  vert(x, y, z, nx, ny, nz, dark = 1) {
    V.set(x, y, z).applyMatrix4(this.m); N.set(nx, ny, nz).applyMatrix3(this.nm).normalize();
    this.pos.push(V.x, V.y, V.z); this.nor.push(N.x, N.y, N.z);
    this.col.push(this.c[0] * dark, this.c[1] * dark, this.c[2] * dark); this.fxs.push(this.f, this.phase);
    return this.pos.length / 3 - 1;
  }
  /** Ebenes Polygon (gegen den Uhrzeigersinn von vorne gesehen), Punkte [x, y, z]; dark je Ecke. */
  face(points, dark) {
    const [a, b, c] = points, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const first = points.map((p, i) => this.vert(p[0], p[1], p[2], nx, ny, nz, dark?.[i] ?? 1))[0];
    for (let i = 1; i < points.length - 1; i++) this.idx.push(first, first + i, first + i + 1);
    return this;
  }
  /** Quader: Mitte (x, z), Unterkante y. */
  box(x, y, z, w, h, d, { top = true, bottom = false, taper = 1 } = {}) {
    const a = w / 2, b = d / 2, A = a * taper, B = b * taper, t = y + h, f = this.foot, s = [f, f, 1, 1];
    this.face([[x - a, y, z + b], [x + a, y, z + b], [x + A, t, z + B], [x - A, t, z + B]], s);
    this.face([[x + a, y, z - b], [x - a, y, z - b], [x - A, t, z - B], [x + A, t, z - B]], s);
    this.face([[x + a, y, z + b], [x + a, y, z - b], [x + A, t, z - B], [x + A, t, z + B]], s);
    this.face([[x - a, y, z - b], [x - a, y, z + b], [x - A, t, z + B], [x - A, t, z - B]], s);
    if (top) this.face([[x - A, t, z + B], [x + A, t, z + B], [x + A, t, z - B], [x - A, t, z - B]]);
    if (bottom) this.face([[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]]);
    return this;
  }
  /** Extrudiertes Vieleck: points [[x, z], …] in beliebigem Umlaufsinn. */
  prism(points, y0, y1, { cap = true, base = false, taper = 1 } = {}) {
    let area = 0; const n = points.length;
    for (let i = 0; i < n; i++) { const p = points[i], q = points[(i + 1) % n]; area += p[0] * q[1] - q[0] * p[1]; }
    const pts = area > 0 ? points : [...points].reverse(), f = this.foot; // im Uhrzeigersinn (z nach Süden)
    let cx = 0, cz = 0; if (taper !== 1) { for (const p of pts) { cx += p[0] / n; cz += p[1] / n; } }
    const up = taper === 1 ? pts : pts.map((p) => [cx + (p[0] - cx) * taper, cz + (p[1] - cz) * taper]);
    for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], P2 = up[i], Q2 = up[(i + 1) % n]; this.face([[q[0], y0, q[1]], [p[0], y0, p[1]], [P2[0], y1, P2[1]], [Q2[0], y1, Q2[1]]], [f, f, 1, 1]); }
    if (cap) this.lid(up, y1, true);
    if (base) this.lid(pts, y0, false);
    return this;
  }
  /** Waagrechter Deckel über ein Vieleck, auch konkav. */
  lid(points, y, up = true) {
    const contour = points.map((p) => new THREE.Vector2(p[0], p[1])), tris = THREE.ShapeUtils.triangulateShape(contour, []);
    const at = points.map((p) => this.vert(p[0], y, p[1], 0, up ? 1 : -1, 0));
    for (const [a, b, c] of tris) {
      const A = points[a], B = points[b], C = points[c], cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      cw === up ? this.idx.push(at[a], at[c], at[b]) : this.idx.push(at[a], at[b], at[c]);
    }
    return this;
  }
  /** Drehkörper: profile [[r, y], …] von unten nach oben. */
  lathe(x, z, profile, seg = 10, { smooth = true, arc = TAU, start = 0 } = {}) {
    for (let k = 0; k < profile.length - 1; k++) {
      const [r0, y0] = profile[k], [r1, y1] = profile[k + 1], dy = y1 - y0, dr = r0 - r1, len = Math.hypot(dy, dr) || 1, ny = dr / len, nr = dy / len;
      for (let i = 0; i < seg; i++) {
        const a0 = start + (i / seg) * arc, a1 = start + ((i + 1) / seg) * arc, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), am = (a0 + a1) / 2;
        const n0 = smooth ? [c0, s0] : [Math.cos(am), Math.sin(am)], n1 = smooth ? [c1, s1] : n0;
        const a = this.vert(x + c0 * r0, y0, z + s0 * r0, n0[0] * nr, ny, n0[1] * nr), b = this.vert(x + c1 * r0, y0, z + s1 * r0, n1[0] * nr, ny, n1[1] * nr);
        const c = this.vert(x + c1 * r1, y1, z + s1 * r1, n1[0] * nr, ny, n1[1] * nr), d = this.vert(x + c0 * r1, y1, z + s0 * r1, n0[0] * nr, ny, n0[1] * nr);
        if (r0 > 1e-4) this.idx.push(a, c, b); if (r1 > 1e-4) this.idx.push(a, d, c);
      }
    }
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 8, { cap = true, smooth = true } = {}) { return this.lathe(x, z, cap && r1 > 0 ? [[r0, y], [r1, y + h], [0, y + h]] : [[r0, y], [r1, y + h]], seg, { smooth }); }
  ball(x, y, z, r, seg = 8, rings = 5, squash = 1) { const p = []; for (let i = 0; i <= rings; i++) { const a = -Math.PI / 2 + (i / rings) * Math.PI; p.push([Math.cos(a) * r, y + Math.sin(a) * r * squash]); } return this.lathe(x, z, p, seg); }
  /** Satteldach: First entlang x. */
  gable(x, y, z, w, h, d, { over = 0, ends = true } = {}) {
    const a = w / 2 + over, b = d / 2 + over, dy = (over * h) / (d / 2 || 1), lo = y - dy, t = y + h;
    this.face([[x - a, lo, z + b], [x + a, lo, z + b], [x + a, t, z], [x - a, t, z]]); this.face([[x + a, lo, z - b], [x - a, lo, z - b], [x - a, t, z], [x + a, t, z]]);
    if (ends) { this.face([[x + a, lo, z + b], [x + a, lo, z - b], [x + a, t, z]]); this.face([[x - a, lo, z - b], [x - a, lo, z + b], [x - a, t, z]]); }
    return this;
  }
  /** Walm- oder Zeltdach; ridge = Firstlänge entlang x. */
  hip(x, y, z, w, h, d, ridge = 0, over = 0) {
    const a = w / 2 + over, b = d / 2 + over, r = ridge / 2, t = y + h;
    this.face(r ? [[x - a, y, z + b], [x + a, y, z + b], [x + r, t, z], [x - r, t, z]] : [[x - a, y, z + b], [x + a, y, z + b], [x, t, z]]);
    this.face(r ? [[x + a, y, z - b], [x - a, y, z - b], [x - r, t, z], [x + r, t, z]] : [[x + a, y, z - b], [x - a, y, z - b], [x, t, z]]);
    this.face([[x + a, y, z + b], [x + a, y, z - b], [x + r, t, z]]); this.face([[x - a, y, z - b], [x - a, y, z + b], [x - r, t, z]]);
    return this;
  }
  /** Balken mit quadratischem Querschnitt zwischen zwei Punkten. */
  beam(a, b, w = 0.2, h = w) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(...d) || 1, f = d.map((x) => x / len);
    let s = Math.abs(f[1]) > 0.999 ? [1, 0, 0] : [-f[2], 0, f[0]]; const sl = Math.hypot(...s); s = s.map((x) => (x / sl) * w * 0.5);
    const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]], ul = Math.hypot(...u) || 1, up = u.map((x) => (x / ul) * h * 0.5);
    const c = (p, i, j) => [p[0] + s[0] * i + up[0] * j, p[1] + s[1] * i + up[1] * j, p[2] + s[2] * i + up[2] * j], ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [p, q] = [ring[i], ring[(i + 1) % 4]]; this.face([c(a, ...p), c(b, ...p), c(b, ...q), c(a, ...q)]); }
    this.face([c(a, -1, -1), c(a, 1, -1), c(a, 1, 1), c(a, -1, 1)]); this.face([c(b, 1, -1), c(b, -1, -1), c(b, -1, 1), c(b, 1, 1)]);
    return this;
  }
  /** Balkenzug durch mehrere Punkte. */
  rail(points, w = 0.12, h = w) { for (let i = 0; i < points.length - 1; i++) this.beam(points[i], points[i + 1], w, h); return this; }
  /**
   * Mauer mit Bogenöffnung in der x/y-Ebene (Vorderseite +z, Rückseite −z): Breite w, Höhe h, Öffnung ow × oh (Scheitel).
   * pointed = gotischer Spitzbogen; leibung wird mitgebaut.
   */
  archWall(x, y, z, w, h, d, ow, oh, { seg = 8, pointed = false, back = true, top = true } = {}) {
    const r = ow / 2, rise = pointed ? r * 1.7 : r, spring = Math.max(0, oh - rise), arc = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      if (pointed) { const s = t < 0.5 ? t * 2 : (1 - t) * 2, a = s * Math.PI / 2; arc.push([(t < 0.5 ? -1 : 1) * r * (1 - Math.pow(1 - Math.cos(a), 0.9)), spring + rise * Math.sin(a) * (0.75 + 0.25 * s)]); }
      else { const a = Math.PI * (1 - t); arc.push([Math.cos(a) * r, spring + Math.sin(a) * r]); }
    }
    const open = [[-r, 0], ...arc, [r, 0]], a = w / 2, b = d / 2;
    for (const s of back ? [1, -1] : [1]) {
      const put = (p) => [x + p[0] * s, y + p[1], z + b * s];
      if (a > r) { this.face([put([-a, 0]), put([-r, 0]), put([-r, spring]), put([-r, h]), put([-a, h])]); this.face([put([r, 0]), put([a, 0]), put([a, h]), put([r, h]), put([r, spring])]); }
      for (let i = 0; i < arc.length - 1; i++) this.face([put(arc[i]), put(arc[i + 1]), put([arc[i + 1][0], h]), put([arc[i][0], h])]);
    }
    for (let i = 0; i < open.length - 1; i++) { const p = open[i], q = open[i + 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) this.face([[x + p[0], y + p[1], z + b], [x + p[0], y + p[1], z - b], [x + q[0], y + q[1], z - b], [x + q[0], y + q[1], z + b]]); }
    this.face([[x + a, y, z + b], [x + a, y, z - b], [x + a, y + h, z - b], [x + a, y + h, z + b]]); this.face([[x - a, y, z - b], [x - a, y, z + b], [x - a, y + h, z + b], [x - a, y + h, z - b]]);
    if (top) this.face([[x - a, y + h, z + b], [x + a, y + h, z + b], [x + a, y + h, z - b], [x - a, y + h, z - b]]);
    return this;
  }
  /** Fensterreihe auf einer Wand in Richtung +z des lokalen Systems. */
  windows(x0, x1, y, z, n, w, h, { frame = '#efe8da', arched = false, sill = true } = {}) {
    const c = this.c, f = this.f, ph = this.phase;
    for (let i = 0; i < n; i++) {
      const x = x0 + ((i + 0.5) / n) * (x1 - x0), t = 0.14;
      this.use(frame); this.box(x, y - t, z + 0.05, w + t * 2, h + t * 2, 0.1); if (sill) this.box(x, y - t - 0.14, z + 0.14, w + t * 3, 0.14, 0.28);
      this.use('#39505f', FX.window, 1, ((Math.sin(x * 12.9 + y * 7.1 + this.m.elements[12] * 3.1) * 43758.5) % 1 + 1) % 1);
      this.face([[x - w / 2, y, z + 0.11], [x + w / 2, y, z + 0.11], [x + w / 2, y + h, z + 0.11], [x - w / 2, y + h, z + 0.11]]);
      if (arched) { this.use(frame); this.push(x, y + h, z + 0.02, 0, 1, Math.PI / 2); this.lathe(0, 0, [[w / 2 + t, 0], [w / 2 + t, 0.1], [0, 0.1]], 8, { arc: Math.PI, start: Math.PI }); this.pop(); }
    }
    this.c = c; this.f = f; this.phase = ph;
    return this;
  }
  /** Fertige BufferGeometry übernehmen. */
  add(geometry) {
    const p = geometry.attributes.position, n = geometry.attributes.normal, base = this.pos.length / 3, ix = geometry.index;
    for (let i = 0; i < p.count; i++) this.vert(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i));
    for (let i = 0; i < (ix ? ix.count : p.count); i++) this.idx.push(base + (ix ? ix.getX(i) : i));
    return this;
  }
  /** Hängt den Inhalt eines anderen Baukastens im aktuellen System an. */
  stamp(kit) {
    const base = this.pos.length / 3, c = this.c, f = this.f, ph = this.phase;
    for (let i = 0; i < kit.pos.length / 3; i++) { this.c = [kit.col[i * 3], kit.col[i * 3 + 1], kit.col[i * 3 + 2]]; this.f = kit.fxs[i * 2]; this.phase = kit.fxs[i * 2 + 1]; this.vert(kit.pos[i * 3], kit.pos[i * 3 + 1], kit.pos[i * 3 + 2], kit.nor[i * 3], kit.nor[i * 3 + 1], kit.nor[i * 3 + 2]); }
    for (const i of kit.idx) this.idx.push(base + i);
    this.c = c; this.f = f; this.phase = ph;
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor, (x) => Math.round(x * 127)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(this.col, (x) => Math.round(Math.min(1, Math.max(0, x)) * 65535)), 3, true));
    g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.fxs, 2));
    g.setIndex(this.pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// ── Rauschen (deterministisch, auch für Gelände und Felder) ──
const h2 = (x, z) => { let h = Math.imul(x, 374761393) + Math.imul(z, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, z) {
  const i = Math.floor(x), k = Math.floor(z), f = x - i, g = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return (h2(i, k) * (1 - u) + h2(i + 1, k) * u) * (1 - v) + (h2(i, k + 1) * (1 - u) + h2(i + 1, k + 1) * u) * v;
}
export function fbm(x, z, oct = 4) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x, z); x = x * 2.03 + 17.1; z = z * 2.03 - 9.7; a *= 0.5; } return s; }
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

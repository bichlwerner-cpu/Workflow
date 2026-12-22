/**
 * Die Donau: bewegtes Wasser mit Strömung, Ufer- und Häuserspiegelung, Schaum an Pfeilern, nachts mit Lichtstreifen;
 * dazu Kaimauern, Brüstungen, Treppelweg mit Stiegen und vertäute Boote.
 */
import * as THREE from 'three';
import { FX } from './kit.js';
import { LIFT, along, mix, unit, sub, dist } from './layout.js';

export const WALL = 9; // Abstand der Kaimauer von der Straßenmitte
export const LEDGE = { y: -3.7, width: 4 };

/** Punkt auf dem Nord- (side 0) oder Südufer: Rasterposition u, Abstand off von der Straßenmitte zum Wasser hin. */
export function quayPoint(layout, side, u, off) {
  const i = Math.min(layout.plan.cols - 1, Math.max(0, Math.floor(u))), t = u - i, j = layout.quayLine;
  const at = (k) => { const n = layout.node(k, j), s = layout.node(k, j + 1), d = unit(sub(s, n)); return side ? along(s, d, -off) : along(n, d, off); };
  return mix(at(i), at(i + 1), t);
}

/** Wasserfläche samt Verlauf über den Stadtrand hinaus. */
export function buildWater(layout, land, mats, env) {
  const cols = land.colsU.filter((c) => Math.abs(c.out) !== 7), N = 8, pos = [], bank = [], idx = [];
  cols.forEach((c) => {
    const x0 = land.point(c, { at: layout.quayLine, out: 0 }).x, x1 = land.point(c, { at: layout.quayLine + 1, out: 0 }).x, a = c.out ? layout.banks(x0).n : land.point(c, { at: layout.quayLine, out: 0 }).z, b = c.out ? layout.banks(x1).s : land.point(c, { at: layout.quayLine + 1, out: 0 }).z, wall = c.out ? 13 : WALL;
    for (let k = 0; k <= N; k++) { const t = k / N; pos.push(x0 + (x1 - x0) * t, 0, a + (b - a) * t); bank.push(t * (b - a) - wall, (1 - t) * (b - a) - wall); }
  });
  for (let i = 0; i < cols.length - 1; i++) for (let k = 0; k < N; k++) { const a = i * (N + 1) + k, b = a + N + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aBank', new THREE.Float32BufferAttribute(bank, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial(), { shared } = mats;
  m.onBeforeCompile = (s) => {
    for (const k of ['uTime', 'uNight', 'uSunDir', 'uSunColor', 'uSkyHorizon', 'uSkyZenith', 'uSnow', 'uRain', 'uCloud']) s.uniforms[k] = env.uniforms[k];
    s.uniforms.uPiers = shared.uPiers; s.uniforms.uCity = shared.uCity;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aBank; varying vec2 vBank; varying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvBank = aBank; vP = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec2 vBank; varying vec3 vP; uniform float uTime, uNight, uSnow, uRain, uCloud; uniform vec3 uSunDir, uSunColor, uSkyHorizon, uSkyZenith; uniform vec3 uPiers[12]; uniform vec4 uCity;
      float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
      float waves(vec2 p, float px){ float t = uTime; float w = vn(p * vec2(0.055, 0.12) - vec2(t * 0.09, 0.0)) * 1.5; w += vn(p * vec2(0.19, 0.34) - vec2(t * 0.3, t * 0.04)) * 0.62 * smoothstep(3.2, 0.8, px); w += vn(p * vec2(0.62, 0.95) + vec2(-t * 0.75, t * 0.17)) * 0.2 * smoothstep(1.1, 0.25, px); w += vn(p * 2.1 + vec2(-t * 1.3, t * 0.5)) * 0.055 * smoothstep(0.34, 0.08, px); return w; }
      // Gespiegelte Häuserzeile: Kaimauer, Fassaden, darüber Himmel
      vec4 quayside(float hx, float hy, float row){ float inCity = smoothstep(uCity.x - 30.0, uCity.x + 20.0, hx) * smoothstep(uCity.y + 30.0, uCity.y - 20.0, hx); float id = floor(hx / 21.0 + row * 3.7), top = 15.0 + 13.0 * vn(vec2(hx * 0.055, row * 7.0));
        vec3 wall = mix(vec3(0.62, 0.49, 0.30), vec3(0.56, 0.52, 0.47), h1(vec2(id, 3.0 + row))) * (0.75 + 0.4 * h1(vec2(id, 9.0))); float win = step(0.35, fract(hx / 3.1)) * step(fract(hx / 3.1), 0.72) * step(0.3, fract(hy / 3.4)) * step(fract(hy / 3.4), 0.75);
        wall = mix(wall, vec3(0.12, 0.16, 0.2), win * 0.4); vec3 lit = vec3(0.13, 0.08, 0.04) * h1(vec2(id, 5.0 + row)); float sun = 0.35 + 0.65 * max(uSunColor.r, 0.0) * 0.8;
        vec3 c = mix(wall * sun, wall * 0.05 + lit, uNight); c = mix(vec3(0.27, 0.25, 0.22) * mix(sun, 0.06, uNight), c, smoothstep(4.2, 5.6, hy));
        float lamp = smoothstep(2.2, 0.0, abs(hy - 9.6)) * smoothstep(1.5, 0.0, abs(mod(hx, 25.0) - 12.5)); c += vec3(1.0, 0.68, 0.34) * lamp * uNight * 7.0;
        vec3 wood = vec3(0.10, 0.15, 0.07) * mix(sun, 0.08, uNight); c = mix(wood, c, inCity); top = mix(9.0 + 5.0 * vn(vec2(hx * 0.13, row)), top, inCity); return vec4(c, smoothstep(top + 7.0, top - 4.0, hy)); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec2 wp = vP.xz; float px = max(length(fwidth(wp)) * 0.72, 0.01), e = max(0.35, px * 0.8); float w0 = waves(wp, px), wx = waves(wp + vec2(e, 0.0), px), wz = waves(wp + vec2(0.0, e), px);
      vec3 vd = normalize(cameraPosition - vP), n = normalize(vec3((w0 - wx) / e * 0.42, 1.0, (w0 - wz) / e * 0.42)); float edge = min(vBank.x, vBank.y);
      vec3 body = mix(vec3(0.075, 0.175, 0.16), vec3(0.028, 0.098, 0.125), smoothstep(1.0, 17.0, edge)); body *= 0.86 + 0.3 * vn(wp * vec2(0.012, 0.05) - vec2(uTime * 0.02, 0.0)); diffuseColor.rgb = body;
      float foam = smoothstep(1.1, 0.0, edge + (vn(wp * 1.4 + vec2(-uTime * 0.6, 0.0)) - 0.5) * 1.5) * 0.4;
      for (int i = 0; i < 12; i++) { vec2 q = wp - uPiers[i].xy; float r = uPiers[i].z; float ring = smoothstep(1.5, 0.0, abs(length(q * vec2(1.0, 0.72)) - r) + (vn(wp * 1.9 - vec2(uTime * 1.2, 0.0)) - 0.5) * 1.6); float wake = step(0.0, q.x) * smoothstep(34.0, 0.0, q.x) * smoothstep(1.4, 0.0, abs(abs(q.y) - r * 0.62 - q.x * 0.09) + (vn(wp * vec2(0.55, 1.6) - vec2(uTime * 1.1, 0.0)) - 0.42) * 2.4); foam = max(foam, max(ring * 0.75, wake * 0.5)); }
      foam *= smoothstep(1.6, 0.3, px); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.83, 0.82), foam);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float calmer = smoothstep(0.08, 0.5, px); vec3 r = reflect(-vd, normalize(vec3(n.x * (1.0 - 0.75 * calmer), n.y, n.z * (1.0 - 0.75 * calmer)))); r.x *= mix(1.0, 0.3, uNight); r.y = max(r.y, 0.02); float flat2 = length(r.xz) + 1e-4, up = r.y / flat2; vec3 sky = mix(uSkyHorizon, uSkyZenith, 1.0 - exp(-r.y * 3.0)); float cloud = smoothstep(0.5, 0.8, vn((r.xz / (r.y + 0.2)) * 1.4 + uTime * 0.01)) * uCloud * 1.6; sky = mix(sky, vec3(dot(sky, vec3(0.333))) * 1.18, cloud);
        float toBank = (r.z < 0.0 ? vBank.x + 9.0 : vBank.y + 9.0) / max(abs(r.z), 0.05); vec4 q = quayside(vP.x + r.x * toBank, toBank * r.y, r.z < 0.0 ? 0.0 : 1.0); vec3 blur = mix(vec3(0.30, 0.27, 0.22) * (0.3 + 0.7 * max(uSunColor.r, 0.0)), vec3(0.13, 0.085, 0.05), uNight); vec3 seen = mix(sky, mix(q.rgb, blur, calmer * 0.8 * (1.0 - uNight * 0.4)), q.a * mix(0.86, 0.6, calmer));
        float fr = 0.05 + 0.95 * pow(1.0 - max(dot(vd, n), 0.0), 4.2); fr = min(fr * 1.25 + 0.06, 0.92) * (1.0 - foam);
        vec3 depth = diffuseColor.rgb * (1.0 - fr * 0.6); diffuseColor.rgb = depth * 0.45; totalEmissiveRadiance += seen * fr + depth * 0.6 * uSunColor * max(uSunDir.y, 0.0); // tiefes Wasser zeigt Schatten nur matt
        
        vec3 hv = normalize(vd + uSunDir); float gl = pow(max(dot(normalize(vec3(n.x * 1.7, n.y, n.z * 1.7)), hv), 0.0), 220.0); totalEmissiveRadiance += uSunColor * gl * mix(4.5, 1.2, uNight) * (1.0 - uRain * 0.8) * smoothstep(0.0, 1.0, edge); }`);
  };
  m.customProgramCacheKey = () => 'umgebung-wasser';
  const mesh = new THREE.Mesh(g, m); mesh.position.y = layout.river; mesh.receiveShadow = true; mesh.name = 'donau';
  return mesh;
}

/** Kaimauern, Brüstung, Treppelweg, Stiegen, Boote. k = Baukasten mit Schatten, d = Kleinteile, g = Boden. */
export function buildQuays(k, d, g, layout, SURF) {
  const { cols } = layout.plan, bridges = layout.bridges.map((s) => s.a[0]), y1 = -7.5, anchors = { moor: [], lamps: [] };
  const stairs = { 0: [3.55, 6.3, 8.55, 1.2], 1: [3.4, 6.5] }, ledges = { 0: [[3.12, 4.86], [5.14, 6.9], [8.14, 9.8], [0.3, 1.86]], 1: [[2.14, 4.86], [5.6, 7.4]] };
  for (const side of [0, 1]) {
    const P = (u, off) => quayPoint(layout, side, u, off), flip = side ? -1 : 1;
    // Mauer: läuft über die ganze Stadt durch, an den Enden mit Flügelmauern zurück ins Ufer
    const face = (a, b, hi, lo) => { const q = [[a.x, lo, a.z], [b.x, lo, b.z], [b.x, hi, b.z], [a.x, hi, a.z]]; k.face(side ? [q[1], q[0], q[3], q[2]] : q, [0.62, 0.62, 1, 1]); };
    const line = []; for (let i = 0; i <= cols * 4; i++) line.push(P(i / 4, WALL));
    k.use('#a39b8b', FX.stone); for (let i = 0; i < line.length - 1; i++) face(line[i], line[i + 1], LIFT - 0.02, y1);
    for (const [u, s] of [[0, -1], [cols, 1]]) { const c = P(u, WALL), n = P(u, 0), w = { x: c.x + s * 7, z: c.z }, v = { x: n.x + s * 7, z: n.z }; if (s < 0) { face(w, c, LIFT, y1); face(v, w, LIFT, y1); } else { face(c, w, LIFT, y1); face(w, v, LIFT, y1); } g.set('#b5ae9f', SURF.pavement).poly([P(u, 8), c, w, { x: w.x, z: P(u, 8).z }], LIFT); }
    // Abdeckplatte zwischen Gehsteig und Mauerkante
    g.set('#c2bbab', SURF.kerb); for (let i = 0; i < cols * 4; i++) g.patch([P(i / 4, 8), P((i + 1) / 4, 8), P((i + 1) / 4, WALL + 0.12), P(i / 4, WALL + 0.12)], LIFT, 1);
    // Brüstung mit Lücken an Brücken und Stiegen
    const gaps = [...bridges.map((i) => [i, 8.3]), ...stairs[side].map((u) => [u, 1.1])];
    for (let i = 0; i < cols; i++) {
      const old = side === 0 && i >= 3 && i < 7, A = P(i, 8.5), B = P(i + 1, 8.5), L = dist(A, B), dir = unit(sub(B, A)), cuts = gaps.filter(([u]) => u >= i - 0.2 && u <= i + 1.2).map(([u, r]) => [(u - i) * L - r, (u - i) * L + r]).sort((a, b) => a[0] - b[0]);
      let s = 0; const runs = []; for (const [a, b] of cuts) { if (a > s) runs.push([s, a]); s = Math.max(s, b); } if (s < L) runs.push([s, L]);
      for (const [a, b] of runs) {
        const p = along(A, dir, a), q = along(A, dir, b), ry = Math.atan2(-dir.z, dir.x), l = b - a; if (l < 0.6) continue;
        if (old) {
          k.use('#c9bfa9', FX.stone).at(p.x, LIFT, p.z, ry, () => { k.box(l / 2, 0, 0, l, 0.3, 0.5); k.box(l / 2, 0.82, 0, l, 0.18, 0.56, { bottom: true }); const n = Math.max(1, Math.round(l / 6)); for (let t = 0; t <= n; t++) k.box((t / n) * (l - 0.7) + 0.35, 0, 0, 0.7, 1.12, 0.62); });
          d.use('#c9bfa9', FX.matte).at(p.x, LIFT + 0.3, p.z, ry, () => { const n = Math.round(l / 0.62); for (let t = 1; t < n; t++) d.box((t / n) * l, 0, 0, 0.2, 0.52, 0.2, { top: false }); });
        } else {
          d.use('#3f4a4d', FX.metal).at(p.x, LIFT, p.z, ry, () => { const n = Math.max(1, Math.round(l / 2.6)); for (let t = 0; t <= n; t++) d.box((t / n) * (l - 0.1) + 0.05, 0, 0, 0.09, 1.02, 0.09, { top: false }); for (const y of [0.38, 0.7, 1.0]) d.box(l / 2, y, 0, l, 0.07, y > 0.9 ? 0.12 : 0.05, { bottom: true }); });
        }
      }
    }
    // Treppelweg am Wasser
    for (const [u0, u1] of ledges[side]) {
      const n = Math.ceil((u1 - u0) * 5); k.use('#978f80', FX.stone);
      for (let i = 0; i < n; i++) { const a = u0 + ((u1 - u0) * i) / n, b = u0 + ((u1 - u0) * (i + 1)) / n; face(P(a, WALL + LEDGE.width), P(b, WALL + LEDGE.width), LEDGE.y, y1); const q = [P(a, WALL - 0.1), P(b, WALL - 0.1), P(b, WALL + LEDGE.width), P(a, WALL + LEDGE.width)].map((p) => [p.x, LEDGE.y, p.z]); k.face(side ? q : [q[3], q[2], q[1], q[0]], [0.85, 0.85, 1.12, 1.12]); }
      for (const [u, s] of [[u0, 1], [u1, -1]]) { const a = P(u, WALL - 0.1), b = P(u, WALL + LEDGE.width), q = [[a.x, y1, a.z], [b.x, y1, b.z], [b.x, LEDGE.y, b.z], [a.x, LEDGE.y, a.z]]; k.face(s * flip > 0 ? q : [q[1], q[0], q[3], q[2]]); }
      const mid = (u0 + u1) / 2, len = dist(P(u0, 14), P(u1, 14)), m = Math.round(len / 11);
      for (let i = 1; i < m; i++) { const p = P(u0 + ((u1 - u0) * i) / m, WALL + LEDGE.width - 0.4); d.use('#3b3f41', FX.metal).cyl(p.x, LEDGE.y, p.z, 0.16, 0.2, 0.42, 6); }
      anchors.moor.push({ side, u0, u1, mid });
    }
    // Stiegen hinunter
    for (const u of stairs[side]) {
      const ledge = ledges[side].some(([a, b]) => u > a && u < b), a = P(u, WALL), dir = unit(sub(P(u + 0.05, WALL), a)), ry = Math.atan2(-dir.z, dir.x); if (!ledge) continue;
      k.use('#b7ae9d', FX.stone).at(a.x, 0, a.z, ry, () => { const n = 13, h = (LIFT - LEDGE.y) / n; for (let i = 0; i < n; i++) k.box(-0.6 + i * 0.36 + 0.9, LEDGE.y, flip * 0.95, i ? 0.36 : 1.9, (n - i) * h, 1.9); });
    }
  }
  return anchors;
}

/** Schiffsrumpf entlang x, Bug bei +x; Wasserlinie bei y = 0. */
function hull(k, L, W, H, tone, deck = '#a98f6d') {
  const out = [[-L / 2, -W * 0.42], [-L * 0.44, -W / 2], [L * 0.24, -W / 2], [L * 0.4, -W * 0.3], [L / 2, 0], [L * 0.4, W * 0.3], [L * 0.24, W / 2], [-L * 0.44, W / 2], [-L / 2, W * 0.42]];
  k.use(tone).prism(out, -0.6, H, { cap: false }); k.use('#e9e4d8').prism(out.map(([x, z]) => [x * 1.008, z * 1.03]), H - 0.22, H, { cap: false }); k.use(deck, FX.wood).lid(out, H - 0.12);
}
/** Vertäute Boote: Restaurantschiff, Frachtkahn, Zillen, Motorboote, Hausboot. */
export function buildBoats(k, layout, rng) {
  const place = (side, u, off, fn, rev) => { const p = quayPoint(layout, side, u, off), q = quayPoint(layout, side, u + 0.02, off), ry = Math.atan2(-(q.z - p.z), q.x - p.x) + (rev ? Math.PI : 0); k.at(p.x, layout.river, p.z, ry, fn); };
  // Restaurantschiff mit Schaufelrad
  place(0, 4.3, WALL + LEDGE.width + 4.3, () => {
    hull(k, 40, 7.6, 1.5, '#23373f'); k.use('#f1ece0').box(-1.5, 1.4, 0, 27, 2.6, 6); k.windows(-14.5, 11.5, 2.1, 3.0, 13, 1.1, 1.2, { frame: '#b8a27a', sill: false }); k.at(0, 0, 0, Math.PI, () => k.windows(-11.5, 14.5, 2.1, 3.0, 13, 1.1, 1.2, { frame: '#b8a27a', sill: false }));
    k.use('#8d3b2e').box(-1.5, 4.0, 0, 28, 0.22, 7); k.use('#f1ece0').box(4, 4.2, 0, 8, 2.1, 4.2).use('#8d3b2e').box(4, 6.3, 0, 8.8, 0.2, 5); k.use('#20262a').cyl(-3, 4.2, 0, 0.75, 0.7, 5.2, 10).use('#c8402f').cyl(-3, 7.4, 0, 0.78, 0.76, 1.1, 10);
    for (const s of [-1, 1]) { k.use('#b8322a').push(0, 1.0, s * 4.1, 0, 1, Math.PI / 2).cyl(0, -0.5, 0, 2.3, 2.3, 1.0, 14).pop(); k.use('#e9d9a8').push(0, 1.0, s * 4.66, 0, 1, Math.PI / 2).cyl(0, -0.06, 0, 1.5, 1.5, 0.12, 14).pop(); }
    for (let i = 0; i < 7; i++) k.use(['#e8d9b0', '#c94f3d'][i % 2]).cyl(-13 + i * 1.6, 4.2, rng.range(-2, 2), 0.05, 0.05, 1.9, 4, { cap: false }).cyl(-13 + i * 1.6, 5.9, rng.range(-2, 2), 1.0, 0, 0.5, 8);
    for (let i = 0; i < 22; i++) k.use(['#ffd27a', '#ffb35c', '#fff0c0'][i % 3], FX.bulbs, 1, i / 22).ball(-15 + i * 1.32, 4.5, i % 2 ? 3.4 : -3.4, 0.13, 4, 3);
  });
  // Frachtkahn mit Schotter
  place(1, 6.55, WALL + 8.6, () => { hull(k, 52, 8.6, 1.3, '#30465c', '#5f646a'); for (let i = 0; i < 3; i++) { k.use('#4d5861').box(-9 + i * 12.5, 1.2, 0, 11.4, 0.9, 6.8); k.use('#a89a82').hip(-9 + i * 12.5, 2.0, 0, 10.6, 1.5, 6.2, 5); } k.use('#e8e4da').box(-21, 1.2, 0, 6.5, 2.8, 5.4).use('#b8322a').box(-21, 4.0, 0, 7, 0.25, 6); k.windows(-23.5, -18.5, 2.3, 2.7, 3, 1.1, 1, { sill: false }); });
  // Hausboot
  place(0, 1.05, WALL + LEDGE.width + 3.2, () => { hull(k, 17, 5, 1, '#5d4a3a'); k.use('#d7c9a3', FX.wood).box(-1.5, 0.9, 0, 10.5, 2.4, 3.9).use('#4d565f').gable(-1.5, 3.3, 0, 10.5, 1, 3.9, { over: 0.3 }); k.windows(-6, 3, 1.6, 1.95, 4, 1.1, 0.9); k.at(0, 0, 0, Math.PI, () => k.windows(-3, 6, 1.6, 1.95, 4, 1.1, 0.9)); for (let i = 0; i < 5; i++) k.use('#5f8a42', FX.leaf, 1, i / 5).ball(5 + i * 0.6, 1, i % 2 ? 1.2 : -1.2, 0.35, 5, 3); });
  // Kleine Boote
  const paints = ['#b8322a', '#f1ece0', '#2f5f8f', '#e0b040', '#3f6f5a', '#e9e4d8'];
  for (const [side, u0, u1, n] of [[0, 5.3, 5.95, 4], [0, 9.1, 9.7, 3], [0, 3.2, 3.8, 3], [1, 2.4, 4.6, 8]]) for (let i = 0; i < n; i++) {
    const s = rng.range(0.8, 1.25), off = WALL + LEDGE.width + 1.5 * s; place(side, u0 + ((u1 - u0) * (i + 0.5)) / n, off, () => { hull(k, 6.4 * s, 2.1 * s, 0.75, rng.pick(paints)); if (rng.chance(0.55)) { k.use('#f4f1e8').box(0.4, 0.6, 0, 2.0 * s, 0.8, 1.4 * s, { taper: 0.82 }); k.use('#39505f', FX.window).box(0.5, 1.0, 0, 1.75 * s, 0.32, 1.32 * s); } else for (const x of [-1.2, 0.2]) k.use('#8a6a48', FX.wood).box(x * s, 0.66, 0, 0.4, 0.08, 1.6 * s); }, rng.chance(0.4));
  }
  return k;
}

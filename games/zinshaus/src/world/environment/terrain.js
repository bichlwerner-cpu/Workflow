/**
 * Umland: Gelände bis zum Horizont, Felder, Wälder, Landstraßen und die Alpenkette.
 * Felder und Wege werden einmal auf eine Karte gemalt (Leinwand) und im Shader mit Ackerfurchen und Jahreszeit belebt.
 */
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.js';
import { MARGIN, unit } from './layout.js';
import { edgeFields } from './outskirts.js';
import { fbm, noise2, smoothstep, TAU } from './kit.js';

const STEPS = [60, 75, 90, 106, 122, 140, 160, 182, 206, 232, 262, 296, 336, 384, 440, 508, 590, 690, 810, 950, 1130, 1350, 1620, 1950, 2350, 2800, 3300];
const REACH = 3400, NEAR = 950, SHARE = 0.72; // Karte: innen fein, außen gestaucht
const warp = (v) => { const a = Math.abs(v); return Math.sign(v) * (a < NEAR ? (a / NEAR) * SHARE : SHARE + ((Math.min(a, REACH) - NEAR) / (REACH - NEAR)) * (1 - SHARE)); };

/** Dichte des Waldes 0..1 an einem Punkt des Umlands. */
export function createCountryside(layout) {
  const { plan, node, banks, outside } = layout, rng = makeRng(4711), { cols, rows } = plan;
  // ── Landstraßen: vom Stadtrand sanft geschwungen zum Horizont ──
  const roads = [];
  for (const s of layout.streets.values()) {
    if (s.kind !== 'exit') continue;
    const A = layout.node(...s.a), B = layout.node(...s.b), out = A.i < 0 || A.j < 0 ? [B, A] : [A, B], d = unit({ x: out[1].x - out[0].x, z: out[1].z - out[0].z });
    let a = Math.atan2(d.z, d.x), p = { x: out[1].x, z: out[1].z }; const base = a, pts = [out[0], p], bias = rng.range(-0.3, 0.3), phase = rng() * 9;
    for (let t = 0; t < 2600; t += 20) { a = base + bias * smoothstep(0, 500, t) + 0.34 * Math.sin(t * 0.006 + phase) * smoothstep(0, 240, t); p = { x: p.x + Math.cos(a) * 20, z: p.z + Math.sin(a) * 20 }; pts.push(p); }
    roads.push({ points: pts, width: 7 });
  }
  // Abstand zur nächsten Landstraße, genau bis rund 40 m
  const net = new Map(); for (const r of roads) for (const p of r.points) { const k = `${Math.floor(p.x / 45)},${Math.floor(p.z / 45)}`; net.has(k) ? net.get(k).push(p) : net.set(k, [p]); }
  const roadGap = (x, z) => { let d = 99; const a = Math.floor(x / 45), b = Math.floor(z / 45); for (let i = a - 1; i <= a + 1; i++) for (let k = b - 1; k <= b + 1; k++) for (const p of net.get(`${i},${k}`) ?? []) d = Math.min(d, Math.hypot(p.x - x, p.z - z)); return d; };
  const spots = []; // Dörfer und Höfe
  const quiet = (x, z) => spots.every((s) => Math.hypot(s.x - x, s.z - z) > s.r);
  function forest(x, z) {
    const d = outside(x, z); if (d < 20 + 90 * noise2(x * 0.011 + 4, z * 0.011) || !quiet(x, z) || layout.kept(x, z, 14)) return 0;
    const b = banks(x), shore = Math.max(b.n - z, z - b.s), hill = layout.plan.heightAt(x, z);
    if (shore < 34 || hill > 7) return 0;
    const n = fbm(x * 0.0024 + 3.7, z * 0.0024 + 1.9, 3) + smoothstep(700, 2400, Math.hypot(x, z)) * 0.1 + (z < -340 ? 0.045 : 0);
    return n < 0.47 ? 0 : smoothstep(0.47, 0.53, n) * smoothstep(12, 30, roadGap(x, z));
  }
  // Orte an den Landstraßen
  for (const [r, at, size] of [[0, 28, 95], [1, 40, 80], [3, 26, 100], [4, 44, 85], [6, 24, 90], [7, 38, 80]]) { const p = roads[r]?.points[at]; if (p) spots.push({ x: p.x, z: p.z, r: size, road: roads[r], at, village: true }); }
  for (let i = 0; i < 90 && spots.length < 18; i++) {
    const a = rng() * TAU, d = rng.range(560, 1300), x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9, b = banks(x);
    if (outside(x, z) < 70 || (z > b.n - 60 && z < b.s + 60) || plan.heightAt(x, z) > 2 || roadGap(x, z) < 45 || !quiet(x, z) || layout.kept(x, z, 60)) continue;
    spots.push({ x, z, r: 48, farm: true, turn: rng() * TAU });
  }

  // ── Gitter: Rasterlinien der Stadt, nach außen verlängert ──
  const lines = (n, sub) => [...[...STEPS].reverse().map((e) => ({ at: 0, out: -e })), { at: 0, out: -MARGIN }, ...(sub === 'x' ? [{ at: 0, out: -7 }] : []), ...Array.from({ length: n * 4 + 1 }, (_, i) => ({ at: i / 4, out: 0 })), ...(sub === 'x' ? [{ at: n, out: 7 }] : []), { at: n, out: MARGIN }, ...STEPS.map((e) => ({ at: n, out: e }))];
  const L = plan.river, colsU = lines(cols, 'x'), rowsV = lines(rows, 'z');
  const base = (u, v) => { const i = Math.min(cols - 1, Math.floor(u)), j = Math.min(rows - 1, Math.floor(v)), a = u - i, b = v - j, p = node(i, j), q = node(i + 1, j), r = node(i, j + 1), s = node(i + 1, j + 1); return { x: (p.x * (1 - a) + q.x * a) * (1 - b) + (r.x * (1 - a) + s.x * a) * b, z: (p.z * (1 - a) + q.z * a) * (1 - b) + (r.z * (1 - a) + s.z * a) * b }; };
  const point = (c, r) => {
    const p = base(c.at, r.at), x = p.x + c.out, z0 = p.z + r.out;
    if (!c.out) return { x, z: z0 };
    const b = banks(x), n0 = node(c.at, layout.quayLine).z, s0 = node(c.at, layout.quayLine + 1).z;
    if (z0 <= n0) return { x, z: z0 + (b.n - n0) * Math.exp(-(((n0 - z0) / 640) ** 2)) };
    if (z0 >= s0) return { x, z: z0 + (b.s - s0) * Math.exp(-(((z0 - s0) / 640) ** 2)) };
    const t = (z0 - n0) / (s0 - n0); return { x, z: b.n + (b.s - b.n) * t };
  };
  return { roads, spots, forest, roadGap, colsU, rowsV, point, rng };
}

/** Karte der Felder, Wiesen, Wälder und Straßen. */
function paintMap(size, layout, land) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = size;
  const g = canvas.getContext('2d'), rng = makeRng(88), px = (v) => (0.5 + warp(v) * 0.5) * size;
  g.fillStyle = '#86a857'; g.fillRect(0, 0, size, size);
  const shape = (pts) => { g.beginPath(); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / 60)); for (let k = 0; k < n; k++) { const x = px(p.x + ((q.x - p.x) * k) / n), y = px(p.z + ((q.z - p.z) * k) / n); i || k ? g.lineTo(x, y) : g.moveTo(x, y); } }); g.closePath(); };
  // Fluren: Blöcke im verlängerten Stadtraster, jeder in Riemenparzellen geteilt
  const CROPS = [['#d8bb62', 4], ['#c9a94f', 3], ['#a9b85a', 4], ['#7f9f49', 5], ['#8fb158', 5], ['#6f9446', 3], ['#a58a63', 2.4], ['#93744f', 1.6], ['#d9cf5c', 1.3], ['#b7c274', 3]], total = CROPS.reduce((a, c) => a + c[1], 0);
  const crop = () => { let r = rng() * total; for (const [c, w] of CROPS) if ((r -= w) <= 0) return c; return CROPS[0][0]; };
  const cutsX = [], cutsZ = []; for (let v = -3300; v < 3300; v += rng.range(170, 320)) cutsX.push(v); for (let v = -3300; v < 3300; v += rng.range(150, 290)) cutsZ.push(v);
  const bent = (x, z) => ({ x: x + 46 * Math.sin(z * 0.0042 + 1) + 20 * Math.sin(x * 0.009), z: z + 40 * Math.sin(x * 0.0047) + 22 * Math.sin(z * 0.008 + 2) });
  for (let i = 0; i < cutsX.length - 1; i++) for (let k = 0; k < cutsZ.length - 1; k++) {
    const [x0, x1, z0, z1] = [cutsX[i], cutsX[i + 1], cutsZ[k], cutsZ[k + 1]], n = rng.int(2, 7), flip = rng.chance(0.5);
    for (let s = 0; s < n; s++) {
      const a = s / n, b = (s + 1) / n, q = flip ? [[x0 + (x1 - x0) * a, z0], [x0 + (x1 - x0) * b, z0], [x0 + (x1 - x0) * b, z1], [x0 + (x1 - x0) * a, z1]] : [[x0, z0 + (z1 - z0) * a], [x1, z0 + (z1 - z0) * a], [x1, z0 + (z1 - z0) * b], [x0, z0 + (z1 - z0) * b]];
      const pts = q.map(([x, z]) => bent(x, z)), tone = crop(); shape(pts); g.fillStyle = tone; g.fill(); g.strokeStyle = 'rgba(70,92,40,0.5)'; g.lineWidth = size / 2600; g.stroke();
      // Bearbeitungsspuren
      if (size > 1500 && Math.abs(x0) < NEAR && Math.abs(z0) < NEAR) { g.save(); shape(pts); g.clip(); g.strokeStyle = rng.chance(0.5) ? 'rgba(255,250,210,0.12)' : 'rgba(60,60,20,0.12)'; g.lineWidth = size / 1700; g.beginPath(); for (let t = 0; t < 1; t += 0.09) { const m = (p, r) => ({ x: p.x + (r.x - p.x) * t, z: p.z + (r.z - p.z) * t }), A = flip ? m(pts[0], pts[1]) : m(pts[0], pts[3]), B = flip ? m(pts[3], pts[2]) : m(pts[1], pts[2]); g.moveTo(px(A.x), px(A.z)); g.lineTo(px(B.x), px(B.z)); } g.stroke(); g.restore(); }
    }
  }
  // Wälder, Auen und Stadtrand als weiche Maske
  const M = 512, mask = document.createElement('canvas'); mask.width = mask.height = M; const mg = mask.getContext('2d'), img = mg.createImageData(M, M);
  const inv = (t) => { const a = Math.abs(t); return Math.sign(t) * (a < SHARE ? (a / SHARE) * NEAR : NEAR + ((a - SHARE) / (1 - SHARE)) * (REACH - NEAR)); };
  for (let k = 0; k < M; k++) for (let i = 0; i < M; i++) {
    const x = inv(((i + 0.5) / M) * 2 - 1), z = inv(((k + 0.5) / M) * 2 - 1), f = land.forest(x, z), b = layout.banks(x), shore = Math.max(b.n - z, z - b.s), o = (k * M + i) * 4, meadow = Math.max(1 - smoothstep(26, 60, shore), 1 - smoothstep(10, 50, layout.outside(x, z)), layout.kept(x, z) ? 1 : 0, smoothstep(4, 9, layout.plan.heightAt(x, z)));
    const c = f > 0.02 ? [62, 82, 40] : [122, 152, 80]; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255 * Math.max(f, f > 0.02 ? 0 : meadow);
  }
  mg.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(mask, 0, 0, size, size);
  // Riemenparzellen und Feldweg gleich hinter dem Stadtrand
  const near = edgeFields(layout, land), between = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
  for (const { pts, tone, rows } of near.fields) { shape(pts); g.fillStyle = tone; g.fill(); g.strokeStyle = 'rgba(70,92,40,0.55)'; g.lineWidth = size / 2400; g.stroke(); g.lineWidth = size / 3600; g.strokeStyle = tone === '#8d7152' ? 'rgba(60,40,20,0.22)' : 'rgba(62,70,24,0.2)'; g.beginPath(); for (let t = 0.5; t < rows; t++) { const a = between(pts[0], pts[1], t / rows), b = between(pts[3], pts[2], t / rows); g.moveTo(px(a.x), px(a.z)); g.lineTo(px(b.x), px(b.z)); } g.stroke(); }
  // Fleckige Helligkeit, dann Straßen
  for (let i = 0; i < 700; i++) { const x = rng() * size, y = rng() * size, r = rng.range(0.004, 0.02) * size, a = g.createRadialGradient(x, y, 0, x, y, r); const v = rng.chance(0.5) ? '255,250,200' : '40,60,20'; a.addColorStop(0, `rgba(${v},0.07)`); a.addColorStop(1, `rgba(${v},0)`); g.fillStyle = a; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const strip = (pts, w, style) => { const l = [], r = []; pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], d = unit({ x: b.x - a.x, z: b.z - a.z }), h = (w / 2) * (1 + Math.hypot(p.x, p.z) / 2600); l.push({ x: p.x - d.z * h, z: p.z + d.x * h }); r.unshift({ x: p.x + d.z * h, z: p.z - d.x * h }); }); shape([...l, ...r]); g.fillStyle = style; g.fill(); };
  for (const p of near.paths) { strip(p, 5.5, 'rgba(142,164,96,0.85)'); strip(p, 3, '#b8a57c'); strip(p, 0.7, 'rgba(130,150,86,0.8)'); }
  for (const r of land.roads) { strip(r.points, r.width + 5, 'rgba(150,170,100,0.8)'); strip(r.points, r.width, '#6b6e72'); strip(r.points, 0.5, 'rgba(217,216,208,0.6)'); }
  for (const s of land.spots) { const a = g.createRadialGradient(px(s.x), px(s.z), 0, px(s.x), px(s.z), px(s.x + s.r) - px(s.x)); a.addColorStop(0, 'rgba(176,164,134,0.9)'); a.addColorStop(0.55, 'rgba(150,170,100,0.7)'); a.addColorStop(1, 'rgba(140,170,90,0)'); g.fillStyle = a; const r = px(s.x + s.r) - px(s.x); g.fillRect(px(s.x) - r, px(s.z) - r, r * 2, r * 2); }
  if (land.track) { strip(land.track, 9, 'rgba(140,150,100,0.9)'); strip(land.track, 6, '#857a6e'); }
  const tex = new THREE.CanvasTexture(canvas); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function buildTerrain(layout, land, mats, env, quality) {
  const group = new THREE.Group(), { colsU, rowsV, point } = land, pos = [], nor = [], idx = [], at = new Map(), city = (l) => l.out === 0, rim = (l) => Math.abs(l.out) < MARGIN;
  const H = layout.land;
  const put = (x, y, z, key) => {
    if (at.has(key)) return at.get(key);
    const e = 6, n = new THREE.Vector3((H(x - e, z) - H(x + e, z)) / (2 * e), 1, (H(x, z - e) - H(x, z + e)) / (2 * e)).normalize();
    pos.push(x, y, z); nor.push(n.x, n.y, n.z); at.set(key, pos.length / 3 - 1); return pos.length / 3 - 1;
  };
  const RIVER = layout.quayLine, shoreV = [0, 5, 11, 17], dropY = [0, 1.1, 4.3, 7];
  for (let i = 0; i < colsU.length - 1; i++) for (let k = 0; k < rowsV.length - 1; k++) {
    const a = colsU[i], b = colsU[i + 1], r = rowsV[k], s = rowsV[k + 1];
    const inRiver = r.out === 0 && s.out === 0 && r.at >= RIVER && s.at <= RIVER + 1, inCity = rim(a) && rim(b) || (Math.abs(a.out) <= MARGIN && Math.abs(b.out) <= MARGIN), inRows = Math.abs(r.out) <= MARGIN && Math.abs(s.out) <= MARGIN;
    if (inRiver || (inCity && inRows)) continue;
    // Am Stadtrand leicht unter die Randflächen geschoben, damit keine Fuge bleibt
    const v = (c, w) => { const p = point(c, w), edge = Math.abs(c.out) <= MARGIN && Math.abs(w.out) <= MARGIN; return put(p.x, H(p.x, p.z) - (edge ? 0.06 : 0), p.z, `${c.at}|${c.out}|${w.at}|${w.out}`); };
    const p = v(a, r), q = v(b, r), t = v(b, s), u = v(a, s); idx.push(p, u, q, q, u, t);
  }
  // Schürze am Stadtrand: senkrecht nach unten gezogen, damit zwischen Gelände und Randstreifen nie Himmel durchscheint
  const onEdge = [...at].filter(([key]) => { const [, c, , r] = key.split('|').map(Number); return Math.max(Math.abs(c), Math.abs(r)) === MARGIN && Math.min(Math.abs(c), Math.abs(r)) <= MARGIN; }).map(([, i]) => i), ring = new Set(onEdge), low = new Map();
  const sunk = (i) => { if (!low.has(i)) { pos.push(pos[i * 3], pos[i * 3 + 1] - 2.5, pos[i * 3 + 2]); nor.push(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]); low.set(i, pos.length / 3 - 1); } return low.get(i); };
  const uses = new Map(); for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + ((e + 1) % 3)]; if (ring.has(a) && ring.has(b)) { const key = a < b ? `${a},${b}` : `${b},${a}`; uses.set(key, uses.has(key) ? null : [a, b]); } }
  for (const e of uses.values()) if (e) { const [a, b] = e, c = sunk(a), d = sunk(b); idx.push(a, c, b, b, c, d, a, b, c, b, d, c); }
  // Uferböschungen außerhalb der Kaimauern
  for (let i = 0; i < colsU.length - 1; i++) {
    const a = colsU[i], b = colsU[i + 1]; if ((city(a) && city(b))) continue; if ((city(a) && Math.abs(b.out) === 7) || (city(b) && Math.abs(a.out) === 7)) continue;
    for (const side of [1, -1]) for (let s = 0; s < 3; s++) {
      const v = (c, w) => { const x = point(c, { at: RIVER, out: 0 }).x, k = banks(layout, x), z = side > 0 ? k.n + shoreV[w] : k.s - shoreV[w]; return put(x, -dropY[w] - (w ? noise2(x * 0.11, w * 3.1 + side) * 0.7 : 0), z, `b${c.at}|${c.out}|${side}|${w}`); };
      const p = v(a, s), q = v(b, s), t = v(b, s + 1), u = v(a, s + 1); side > 0 ? idx.push(p, u, q, q, u, t) : idx.push(p, q, u, q, t, u);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); g.computeBoundingSphere();
  const tex = { value: paintMap(quality === 'high' ? 4096 : 2048, layout, land) }, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); m.userData.uniforms = { uMap: tex };
  mats.rig(m, 'umland', {
    amount: 0.8,
    pars: `uniform sampler2D uMap; ${mats.SEASON}
      float wp1(float v){ float a = abs(v); return sign(v) * (a < ${NEAR}.0 ? a / ${NEAR}.0 * ${SHARE} : ${SHARE} + (min(a, ${REACH}.0) - ${NEAR}.0) / ${REACH - NEAR}.0 * ${(1 - SHARE).toFixed(2)}); }`,
    before: `{ vec2 w = vWorldP.xz, uv = 0.5 + 0.5 * vec2(wp1(w.x), wp1(w.y)); float px = max(length(fwidth(w)) * 0.72, 0.01); vec3 c = texture2D(uMap, uv).rgb; float green = smoothstep(0.0, 0.12, c.g - c.r * 0.92);
      c = season(c, 0.35 + 0.65 * green); c *= 0.84 + 0.2 * vn(w * 0.02) + 0.14 * vn(w * 0.19) + (vn(w * 1.6) - 0.5) * 0.22 * (1.0 - smoothstep(0.3, 1.4, px));
      if (vWorldP.y < -0.8) c = mix(c, vec3(0.36, 0.33, 0.26) * (0.8 + 0.4 * vn(w * 0.8)), smoothstep(-1.4, -3.6, vWorldP.y)); diffuseColor.rgb = c; }`,
    final: `{ float far = smoothstep(1250.0, 3300.0, length(vWorldP.xz)); 
      #ifdef USE_FOG
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, far * far * 0.96 + far * 0.04);
      #endif
    }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; group.add(mesh, buildMountains(mats, env, quality));
  return group;
}
const banks = (layout, x) => layout.banks(x);

/** Alpenkette als Höhenfeld im Ring: bewaldete Vorberge, dahinter schroffe Gipfel – im Süden höher, im Norden sanfter. */
function buildMountains(mats, env, quality) {
  const A = quality === 'low' ? 220 : 380, R = quality === 'low' ? 12 : 20, r0 = 2750, r1 = 6300, pos = [], idx = [];
  const ridge = (x, z) => { let s = 0, a = 0.5, f = 0.00085, w = 1; for (let o = 0; o < 5; o++) { const n = 1 - Math.abs(noise2(x * f + o * 7.3 + 11, z * f - o * 3.1 + 5) * 2 - 1), v = n * n * w; s += v * a; w = Math.min(1, v * 1.6 + 0.3); f *= 2.1; a *= 0.52; } return s; };
  for (let k = 0; k <= R; k++) for (let i = 0; i <= A; i++) {
    const a = (i / A) * TAU, t = k / R, r = r0 + (r1 - r0) * t, x = Math.cos(a) * r, z = Math.sin(a) * r, south = 0.5 + 0.5 * Math.sin(a), alpine = 0.42 + 0.34 * south + 0.2 * Math.max(0, Math.cos(a * 3 + 1));
    const hills = smoothstep(0, 0.2, t) * (90 + 260 * noise2(x * 0.0012 + 3, z * 0.0012 + 9)) * (1 - 0.5 * smoothstep(0.3, 0.5, t)), peaks = smoothstep(0.24, 0.66, t) * (1 - 0.45 * smoothstep(0.78, 1, t));
    pos.push(x, -30 + hills + peaks * alpine * (190 + 1080 * ridge(x, z)), z);
  }
  for (let k = 0; k < R; k++) for (let i = 0; i < A; i++) { const a = k * (A + 1) + i, b = a + 1, c = a + A + 1; idx.push(a, b, c, b, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.MeshLambertMaterial({ fog: false });
  m.onBeforeCompile = (shader) => {
    for (const k of ['uSkyHorizon', 'uSnow', 'uNight', 'uAutumn', 'uSkyZenith']) shader.uniforms[k] = env.uniforms[k];
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vN = normal;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vP; varying vec3 vN; uniform vec3 uSkyHorizon, uSkyZenith; uniform float uSnow, uNight, uAutumn;
      float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 n = normalize(vN); float ny = abs(n.y), rough = vn(vP.xz * 0.008 + vP.y * vec2(0.013, -0.011)) * 0.6 + vn(vP.xz * 0.021 + vP.y * vec2(-0.031, 0.036)) * 0.4, // Höhe mitgeführt, damit an Steilwänden nichts verläuft
           y = vP.y + (rough - 0.5) * 190.0;
        vec3 wood = vec3(0.075, 0.125, 0.07) * (0.7 + 0.7 * rough), alm = vec3(0.21, 0.27, 0.12), rock = vec3(0.33, 0.33, 0.35) * (0.7 + 0.6 * rough);
        vec3 c = mix(wood, alm, smoothstep(300.0, 420.0, y)); c = mix(c, rock, max(smoothstep(430.0, 560.0, y), smoothstep(0.62, 0.45, ny) * smoothstep(240.0, 420.0, y)));
        float line = mix(560.0, -260.0, uSnow); c = mix(c, vec3(0.92, 0.95, 1.0), smoothstep(line, line + 110.0, y + ny * 110.0 - 60.0) * smoothstep(0.24, 0.5, ny + rough * 0.3) * mix(1.0, 0.62 + 0.3 * rough, uSnow * (1.0 - smoothstep(330.0, 460.0, y)))); diffuseColor.rgb = c; }`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      { float haze = clamp(0.86 - vP.y * 0.00062, 0.3, 0.92) * mix(0.84, 1.0, smoothstep(3200.0, 6000.0, length(vP.xz))); gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uSkyHorizon, uSkyZenith, clamp(vP.y * 0.00028, 0.0, 0.35)), haze); }`);
  };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5;
  return mesh;
}

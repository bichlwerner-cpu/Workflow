/**
 * Bäume: jede Art ein einziges, vielfach gesetztes Netz aus Stamm, Ästen und Laubballen.
 * Laub fällt ballenweise (Schwelle je Ballen gegen env.leaf), färbt sich im Herbst je Baum verschieden, blüht im Frühling
 * und wiegt sich im Wind. Ferne Wälder bestehen aus groben Kronen mit derselben Färbung.
 */
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.js';
import { rgb, TAU } from './kit.js';

/** Kronenform: Ballen [x, y, z, Radius, Höhenfaktor]; Maße in Metern bei Größe 1. */
const SPECIES = {
  linde: { trunk: [0.26, 3.2, '#6b5a48'], crown: 7.2, leaf: '#6f9a45', fall: '#d9a62c', bloom: null, balls: [[0, 6.6, 0, 2.7, 1.12], [1.7, 5.6, 0.6, 1.8, 1], [-1.5, 5.7, 1.0, 1.8, 1], [0.2, 5.4, -1.8, 1.8, 1], [-0.7, 8.2, -0.5, 1.7, 1], [0.9, 7.8, 0.9, 1.5, 1]] },
  kastanie: { trunk: [0.34, 2.9, '#5e4c3d'], crown: 6.8, leaf: '#55813b', fall: '#b8622a', bloom: '#f3ead6', lush: 0.5, balls: [[0, 6.2, 0, 3.2, 0.95], [2.3, 5.2, 0.4, 2.1, 0.95], [-2.1, 5.3, 1.1, 2.1, 0.95], [0.1, 5.1, -2.3, 2.1, 0.95], [0.6, 5.0, 2.2, 1.9, 0.95], [0.1, 8.1, 0.1, 1.8, 0.9]] },
  birke: { trunk: [0.15, 4.0, '#d8d4c8'], crown: 7.4, leaf: '#94b255', fall: '#e9c43a', bloom: null, balls: [[0, 6.8, 0, 1.7, 1.45], [0.9, 5.4, 0.4, 1.2, 1.3], [-0.8, 5.7, -0.5, 1.2, 1.3], [0.1, 8.8, 0.1, 1.1, 1.4], [-0.3, 4.6, 0.8, 0.9, 1.2]] },
  pappel: { trunk: [0.24, 2.6, '#746a58'], crown: 9, leaf: '#6d9a4a', fall: '#dcb23a', bloom: null, balls: [[0, 6.2, 0, 1.5, 2.0], [0, 10.0, 0, 1.25, 2.1], [0.3, 4.0, 0.2, 1.2, 1.4], [0, 13.2, 0, 0.75, 2.0]] },
  obst: { trunk: [0.15, 1.5, '#5d4c40'], crown: 3.2, leaf: '#7da24c', fall: '#cf7a33', bloom: '#f6cdd8', balls: [[0, 3.1, 0, 1.45, 0.95], [0.9, 2.7, 0.3, 1.0, 0.95], [-0.8, 2.8, 0.5, 1.0, 0.95], [0.1, 2.6, -0.95, 1.0, 0.95]] },
  busch: { trunk: null, crown: 0.9, leaf: '#6c934a', fall: '#b9803a', bloom: '#f1d9e4', balls: [[0, 0.7, 0, 0.95, 0.9], [0.75, 0.5, 0.2, 0.65, 0.9], [-0.6, 0.5, -0.35, 0.65, 0.9]] },
  fichte: { conifer: true, trunk: [0.22, 1.6, '#4f4035'], leaf: '#3f6640', tiers: [[1.2, 2.7, 4.2], [3.6, 2.1, 4.0], [6.0, 1.45, 3.8], [8.2, 0.85, 3.4]] },
};
/** Grobe Kronen für ferne Wälder. */
const FAR = { laubwald: { leaf: '#5f8a42', fall: '#c78a2e' }, nadelwald: { conifer: true, leaf: '#3c6140' } };

const RAW = [0, 1].map((d) => { const g = new THREE.IcosahedronGeometry(1, d), p = g.attributes.position, seen = new Map(), v = [], idx = []; for (let i = 0; i < p.count; i++) { const k = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; if (!seen.has(k)) { seen.set(k, v.length); v.push([p.getX(i), p.getY(i), p.getZ(i)]); } idx.push(seen.get(k)); } return { v, idx }; });

/** aBall: xyz = Ballenmitte, w = Laubschwelle (0..1); −1 = Holz, −2 = Nadeln */
function createShape() {
  const pos = [], nor = [], col = [], ball = [], idx = [];
  const vert = (p, n, c, b) => { pos.push(...p); const l = Math.hypot(...n) || 1; nor.push(n[0] / l, n[1] / l, n[2] / l); col.push(...c); ball.push(...b); return pos.length / 3 - 1; };
  return {
    cone(a, b, r0, r1, seg, c, mark, inner = false) { // Kegelstumpf zwischen zwei Punkten
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), f = d.map((x) => x / l), s = Math.abs(f[1]) > 0.95 ? [1, 0, 0] : [f[2], 0, -f[0]], sl = Math.hypot(...s), S = s.map((x) => x / sl), T = [f[1] * S[2] - f[2] * S[1], f[2] * S[0] - f[0] * S[2], f[0] * S[1] - f[1] * S[0]], base = pos.length / 3;
      for (let i = 0; i <= seg; i++) { const an = (i / seg) * TAU, n = [0, 1, 2].map((k) => S[k] * Math.cos(an) + T[k] * Math.sin(an)), up = (r0 - r1) / l; for (const [p, r, dark] of [[a, r0, 0.75], [b, r1, 1]]) vert(p.map((x, k) => x + n[k] * r), [n[0], n[1] + up, n[2]], c.map((x) => x * dark), mark); }
      for (let i = 0; i < seg; i++) { const o = base + i * 2; inner ? idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2) : idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
    },
    ball([x, y, z, r, sy], detail, c, top, low, threshold, rough) {
      const { v, idx: tri } = RAW[detail], base = pos.length / 3;
      for (const p of v) { const k = 1 + rough * (Math.sin(p[0] * 7.1 + x * 3 + p[1] * 5.3) * 0.5 + Math.sin(p[2] * 8.7 + y * 2) * 0.5), q = [x + p[0] * r * k, y + p[1] * r * sy * k, z + p[2] * r * k], h = Math.min(1, Math.max(0, (q[1] - low) / (top - low))), shade = 0.52 + 0.58 * h + 0.1 * p[1]; vert(q, [p[0] + x * 0.25, p[1] + 0.35, p[2] + z * 0.25], c.map((t) => t * shade), [x, y, z, threshold]); }
      for (const i of tri) idx.push(base + i);
    },
    build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aBall', new THREE.Float32BufferAttribute(ball, 4)); g.setIndex(idx); return g; },
  };
}

function treeGeometry(def, detail, seed) {
  const s = createShape(), rng = makeRng(seed), leaf = rgb(def.leaf);
  if (def.trunk) { const [r, h, tone] = def.trunk, wood = rgb(tone); s.cone([0, -0.4, 0], [0, def.conifer ? h : h + 1.2, 0], r * 1.25, r * 0.7, detail ? 6 : 4, wood, [0, 0, 0, -1]);
    if (!def.conifer) for (const b of def.balls.slice(0, detail ? 6 : 4)) s.cone([0, h * 0.75, 0], [b[0] * 1.15, b[1] + b[3] * 0.55, b[2] * 1.15], r * 0.5, r * 0.08, 3, wood, [0, 0, 0, -1]); }
  if (def.conifer) for (const [y, r, h] of def.tiers) { const seg = detail ? 9 : 6, c = leaf; s.cone([0, y, 0], [0, y + h, 0], r, 0.02, seg, c.map((x) => x * (0.72 + y * 0.045)), [0, y, 0, -2]); if (detail) s.cone([0, y, 0], [0, y + 0.5, 0], r, r * 0.3, seg, c.map((x) => x * 0.35), [0, y, 0, -2], true); }
  else { const low = Math.min(...def.balls.map((b) => b[1] - b[3] * b[4])), top = Math.max(...def.balls.map((b) => b[1] + b[3] * b[4])); def.balls.slice(0, detail ? 9 : 4).forEach((b, i) => s.ball(b, detail && i === 0 ? 1 : 0, leaf, top, low, i ? 0.24 + 0.22 * rng() : 0.2, 0.16)); } // erst die Mitte, dann knapp danach die übrigen: So hängt nie eine Kugel allein in der Luft

  return s.build();
}
function farGeometry(def, fine = 0) {
  const s = createShape(), leaf = rgb(def.leaf);
  if (def.conifer) { s.cone([0, 0.5, 0], [0, 11, 0], 3.0, 0.02, fine ? 9 : 6, leaf.map((x) => x * 0.95), [0, 1, 0, -2]); if (fine) for (const [y, r, h] of [[-0.6, 3.6, 5], [4, 2.3, 4.6]]) s.cone([0, y, 0], [0, y + h, 0], r, 0.02, 9, leaf.map((x) => x * (0.7 + y * 0.03)), [0, y, 0, -2]); return s.build(); }
  s.ball([0, 5.2, 0, 4.4, 1.05], fine, leaf, 9.6, 0.8, 0.3, fine ? 0.13 : 0.22); if (fine) for (const [x, y, z, r] of [[2.4, 4.0, 1.2, 2.3], [-2.2, 4.2, -1.4, 2.4], [0.3, 7.6, -0.6, 2.4]]) s.ball([x, y, z, r, 1], 0, leaf, 9.6, 0.8, 0.45, 0.16);
  return s.build();
}

/** Laubverlust, Windbewegung; bare = Restgröße der kahlen Ballen (Wälder bleiben als Geäst stehen). */
const windOf = (bare) => `
  vec4 tb = aBall; vec3 origin = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float seed = fract(sin(dot(origin.xz, vec2(12.9898, 78.233))) * 43758.5453);
  if (tb.w >= 0.0) { float keep = smoothstep(tb.w * 0.75, tb.w * 0.75 + 0.22, uLeaf + (seed - 0.5) * 0.12); transformed = tb.xyz + (transformed - tb.xyz) * mix(${bare}, 1.0, keep);${bare > 0.5 ? ' transformed.y = mix(max(transformed.y * 1.12 - 1.4, 0.0), transformed.y, keep);' : ''} }
  float sway = uWind * max(transformed.y, 0.0) * 0.009; transformed.xz += sway * vec2(sin(uTime * 1.1 + origin.x * 0.09 + transformed.y * 0.3), cos(uTime * 0.9 + origin.z * 0.08 + transformed.x * 0.4));
  if (tb.w > -0.5) transformed += normal * 0.05 * uWind * sin(uTime * 2.6 + position.x * 3.0 + position.z * 2.0 + seed * 9.0);`;

export function createTrees(mats, env, scatter) {
  const lists = {}, uniforms = env.uniforms, shared = mats.shared;
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => { s.uniforms.uTime = uniforms.uTime; s.uniforms.uWind = uniforms.uWind; s.uniforms.uLeaf = shared.uLeaf; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBall; uniform float uTime, uWind, uLeaf;').replace('#include <begin_vertex>', `vec3 transformed = position; { ${windOf(0.02)} }`); };
  const material = (def, key) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
    m.userData.uniforms = { uFall: { value: new THREE.Color(def.fall ?? def.leaf) }, uBloom: { value: new THREE.Color(def.bloom ?? def.leaf) }, uBloomOn: { value: def.bloom ? def.lush ?? 1 : 0 } };
    return mats.rig(m, `baum-${key}`, {
      amount: key === 'fern' ? 0.5 : 0.86, vertex: 'attribute vec4 aBall; uniform float uTime, uWind, uLeaf; varying float vKind; varying vec3 vLocal; varying float vSeed;',
      begin: `{ ${windOf(key === 'fern' ? 0.84 : 0.02)} vSeed = seed; vKind = tb.w; } vLocal = position;`,
      pars: `varying float vKind; varying vec3 vLocal; varying float vSeed; uniform vec3 uFall, uBloom; uniform float uBloomOn;
        float h3(vec3 p){ p = fract(p * vec3(0.1031, 0.1130, 0.0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
        float vn3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }`,
      before: `
        float near = 1.0 - smoothstep(0.06, 0.34, length(fwidth(vLocal))), tuft = vn3(vLocal * 2.7 + 20.0) * 0.6 + vn3(vLocal * 5.9 + 50.0) * 0.4;
        if (vKind > -0.5) {
          float turn = clamp(uAutumn * 1.5 - vSeed * 0.5, 0.0, 1.0); vec3 c = diffuseColor.rgb, lit = c / max(c.g, 0.001);
          vec3 fall = mix(uFall, uFall * vec3(0.72, 0.45, 0.4), step(0.72, vSeed)); c = mix(c, fall * (c.g * 2.6 + 0.12), turn * 0.92);
          c = mix(c, c * vec3(1.12, 1.22, 0.78), uSpring * 0.55 * (1.0 - turn));
          float bloom = 0.0;
          if (uBloomOn > 0.9) bloom = smoothstep(0.34, 0.62, vn3(vLocal * 5.2 + 20.0) * 0.7 + vn3(vLocal * 11.0) * 0.3 + 0.1 * vSeed) * 0.9;
          else if (uBloomOn > 0.1) { vec3 q = vLocal * vec3(1.9, 1.35, 1.9) + vSeed * 9.0, ci = floor(q); vec3 cf = fract(q) - 0.5 - (vec3(h3(ci + 3.1), h3(ci + 7.7), h3(ci + 11.3)) - 0.5) * 0.5; bloom = mix(0.16, (1.0 - smoothstep(0.17, 0.27, length(cf * vec3(1.0, 0.55, 1.0)))) * step(0.3, h3(ci)), near); } // Kerzen der Kastanie
          bloom *= uSpring; c = mix(c, uBloom * (0.62 + c.g * 1.4), bloom);
          ${key === 'fern' ? 'float twigs = 1.0 - smoothstep(0.15, 0.45, uLeaf); c = mix(c, mix(vec3(0.22, 0.195, 0.185), vec3(0.19, 0.155, 0.135) * (0.55 + 0.7 * tuft), near), twigs); if (twigs > 0.3 && near > 0.25 && vn3(vLocal * vec3(1.5, 0.8, 1.5) + vSeed * 40.0 + 60.0) > 0.56) discard;' : ''}
          c *= mix(1.0, 0.66 + 0.68 * tuft, 0.35 + 0.65 * near); diffuseColor.rgb = c;
          vec3 vd = normalize(cameraPosition - vWorldP); if (near > 0.05 && abs(dot(normalize(vWorldN), vd)) < (tuft - 0.34) * 0.75 * near) discard;
        } else if (vKind < -1.5) diffuseColor.rgb *= mix(1.0, 0.55 + 0.9 * vn(vec2(atan(vLocal.x, vLocal.z) * 6.0, vLocal.y * 3.0)), 0.3 + 0.7 * near);`,
      emissive: `{ float back = pow(max(dot(normalize(vWorldP - cameraPosition), uSunDir), 0.0), 3.0) * step(-0.5, vKind); totalEmissiveRadiance += diffuseColor.rgb * uSunColor * back * 0.45 * (1.0 - uNight) + diffuseColor.rgb * glowAt(vWorldP.xz) * uNight * 1.5; }`,
    });
  };
  return {
    /** Merkt einen Baum vor; y = Fußpunkt. */
    add(kind, x, y, z, scale = 1, stretch = 1, tint = 1) { (lists[kind] ??= []).push([x, y, z, scale, stretch, tint, scatter.tag]); },
    count: (kind) => lists[kind]?.length ?? 0,
    build() {
      for (const [kind, list] of Object.entries(lists)) {
        const wood = FAR[kind], def = wood ?? SPECIES[kind], rng = makeRng(kind.length * 131), seed = kind.length * 17 + 3;
        // Zufällige Reihenfolge, damit eine niedrigere Güte gleichmäßig ausdünnt
        for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(rng() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
        scatter.add({ name: `baum-${kind}`, near: wood ? farGeometry(def, 1) : treeGeometry(def, 1, seed), far: wood ? farGeometry(def) : treeGeometry(def, 0, seed), material: material(def, wood ? 'fern' : 'nah'), depth, shadow: !wood, receive: !wood, lod: wood ? 380 : 210, budget: wood ? 'forest' : 'tree' },
          list.map(([x, y, z, s, st, t, tag]) => { const v = t * (0.86 + rng() * 0.28); return [x, y, z, rng() * TAU, s, st, v * (0.94 + rng() * 0.14), v, v * (0.9 + rng() * 0.16), tag]; }));
      }
    },
  };
}

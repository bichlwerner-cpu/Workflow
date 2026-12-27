/**
 * Materialien der Umgebung. Muster (Pflaster, Fahrbahn, Ziegel, Laub, Wellen) entstehen im Shader aus der Weltposition,
 * dadurch gibt es keine übereinanderliegenden Flächen und kein Flimmern. Schnee, Wolkenschatten und Nässe kommen aus env.js.
 *
 * `shared` hält die Uniforms, die nur die Umgebung braucht: Laternenlicht als Karte (uGlow), Belaubung, autofreie Altstadt.
 */
import * as THREE from 'three';
import { withSnow } from '../env.js';

/** Oberflächen des Bodens (Attribut aSurf.x). */
export const SURF = { road: 0, cobble: 1, junction: 2, cobbleJunction: 3, pavement: 4, yard: 5, grass: 6, gravel: 7, soil: 8, square: 9, parking: 10, deck: 11, ballast: 12, sand: 13, court: 14, concrete: 15, kerb: 16, meadow: 17 };
/** Merker je Straßenstreifen (Attribut aSurf.y): Zebra am Anfang/Ende, Mittellinie, Parkstreifen, Randlinie, Gleise, Gleisbogen. */
export const FLAG = { zebraA: 1, zebraB: 2, dashes: 4, parking: 8, edge: 16, rails: 32, bend: 64 };

const NOISE = `
  float h1(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h1(i), h1(i+vec2(1,0)), f.x), mix(h1(i+vec2(0,1)), h1(i+vec2(1,1)), f.x), f.y); }
  float cov(float x, float w, float px){ return clamp((w * 0.5 - abs(x)) / px + 0.5, 0.0, 1.0) * min(1.0, w / px); }
  // Verband aus Steinen: Rückgabe = Helligkeit um 1
  float bond(vec2 p, vec2 size, float joint, float vary, float px){ float fade = 1.0 - smoothstep(0.25, 0.75, px / min(size.x, size.y)); if (fade <= 0.0) return 1.0 - joint / size.y * 0.35;
    float row = floor(p.y / size.y); p.x += mod(row, 2.0) * size.x * 0.5; vec2 q = p / size, c = floor(q), f = fract(q), e = min(f, 1.0 - f) * size;
    float j = smoothstep(joint * 0.4, joint * 0.4 + px + 0.015, min(e.x, e.y)); return mix(1.0 - joint / size.y * 0.35, mix(0.64, 1.0, j) * (1.0 - vary + 2.0 * vary * h1(c)), fade); }`;
const GLOW = 'uniform sampler2D uGlow; uniform vec4 uGlowBox; vec3 glowAt(vec2 p){ vec2 g = (p - uGlowBox.xy) / uGlowBox.zw; return texture2D(uGlow, clamp(g, 0.0, 1.0)).rgb; }';

/** Schnee + eigene Eingriffe; `key` trennt die übersetzten Programme. */
function rig(material, env, shared, key, { amount, vertex = '', begin = '', pars = '', before = '', after = '', rough = '', normal = '', emissive = '', final = '', needs = [] }) {
  withSnow(material, env, {
    amount, extend(shader) {
      for (const k of ['uGlow', 'uGlowBox', 'uLeaf', 'uCalm', ...needs]) if (shared[k]) shader.uniforms[k] = shared[k];
      for (const k of ['uAutumn', 'uSpring', 'uWind', 'uSunDir', 'uSunColor', 'uSkyHorizon', 'uSkyZenith']) shader.uniforms[k] = env.uniforms[k];
      Object.assign(shader.uniforms, material.userData.uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${vertex}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${begin}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float uAutumn, uSpring, uLeaf; uniform vec3 uSunDir, uSunColor, uSkyHorizon, uSkyZenith;\n${NOISE}\n${GLOW}\n${pars}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${before}`)
        .replace('#include <alphamap_fragment>', `${after}\n#include <alphamap_fragment>`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`)
        .replace('#include <fog_fragment>', `#include <fog_fragment>\n${final}`);
    },
  });
  material.customProgramCacheKey = () => `umgebung-${key}`;
  return material;
}

export function createMaterials(env) {
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const shared = {
    uGlow: { value: black }, uGlowBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLeaf: { value: 1 }, uCalm: { value: 0 },
    uBends: { value: [0, 1, 2, 3].map(() => new THREE.Vector3(1e5, 1e5, 1)) }, uPiers: { value: Array.from({ length: 12 }, () => new THREE.Vector3(1e5, 0, 1)) },
    uFlood: { value: [0, 1, 2].map(() => new THREE.Vector4(1e5, 1e5, 1, 1)) }, // angestrahlte Wahrzeichen: x, z, Radius, Höhe
    uCity: { value: new THREE.Vector4(-380, 400, 0, 0) },
  };
  const SEASON = `vec3 season(vec3 c, float k){ float dry = (1.0 - uLeaf); c = mix(c, vec3(dot(c, vec3(0.45, 0.45, 0.1))) * vec3(1.12, 0.98, 0.62), clamp(dry * 0.62 + uAutumn * 0.3, 0.0, 0.75) * k); return mix(c, c * vec3(0.98, 1.1, 0.86), uSpring * 0.5 * k); }`;

  // ── Boden der Stadt ──
  const ground = rig(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, metalness: 0 }), env, shared, 'boden', {
    amount: 0.94, needs: ['uBends'],
    vertex: 'attribute vec2 aSurf; attribute vec4 aLane; flat varying vec2 vSurf; varying vec4 vLane;', begin: 'vSurf = aSurf; vLane = aLane;',
    pars: `flat varying vec2 vSurf; varying vec4 vLane; uniform float uCalm; uniform vec3 uBends[4]; ${SEASON}
      float has(float f){ return step(0.5, mod(floor(vSurf.y / f + 0.01), 2.0)); }`,
    before: `
      vec2 wp = vWorldP.xz; float px = max(length(fwidth(wp)) * 0.72, 0.004); int kind = int(vSurf.x + 0.5); vec3 c = diffuseColor.rgb;
      float big = vn(wp * 0.11), mid = vn(wp * 0.7), fine = vn(wp * 7.0), nearby = 1.0 - smoothstep(0.05, 0.22, px); float salt = 0.0, d = abs(vLane.x), s = vLane.y;
      if (kind <= 3) {
        bool stone = kind == 1 || kind == 3; salt = 0.72;
        if (stone) { // Kleinsteinpflaster in Segmentbögen
          vec2 q = kind == 1 ? vec2(vLane.x, s) : wp; float a = fract(q.x / 1.9) - 0.5, arc = q.y + (1.0 - 4.0 * a * a) * 0.62;
          c *= bond(vec2(q.x, arc), vec2(0.24, 0.21), 0.05, 0.16, px) * (0.88 + 0.2 * mid) * (1.0 - 0.12 * cov(abs(a) - 0.5, 0.16, px)) * (0.94 + 0.12 * h1(vec2(floor(arc / 0.95), floor(q.x / 1.9))) * (1.0 - smoothstep(0.3, 0.9, px)));
        } else {
          c *= 0.86 + 0.16 * big + 0.12 * mid + (fine - 0.5) * 0.16 * nearby;
          c *= 1.0 - 0.13 * smoothstep(0.62, 0.66, vn(wp * 0.23 + 40.0)); // Flicken
          if (kind == 0) c *= 1.0 - 0.07 * (cov(d - 0.95, 0.7, 0.3) + cov(d - 2.5, 0.7, 0.3));
        }
        vec3 paint = vec3(0.80, 0.80, 0.77) * (0.86 + 0.14 * mid); float mark = 0.0, L = vLane.z, rh = vLane.w;
        if (has(4.0) > 0.5) mark = max(mark, cov(d, 0.16, px) * step(fract(s / 7.5), 0.42) * step(6.5, s) * step(6.5, L - s));
        if (has(16.0) > 0.5) mark = max(mark, cov(d - rh + 0.28, 0.13, px));
        if (has(8.0) > 0.5) { mark = max(mark, 0.75 * cov(d - rh + 2.15, 0.11, px) * step(6.0, s) * step(6.0, L - s)); mark = max(mark, 0.75 * cov(mod(s - 6.0, 5.6), 0.11, px) * step(rh - 2.15, d) * step(6.0, s) * step(6.0, L - s)); }
        float zebra = max(has(1.0) * step(1.0, s) * step(s, 4.0), has(2.0) * step(1.0, L - s) * step(L - s, 4.0)) * step(d, rh - 0.25);
        float bars = cov(mod(d, 1.0) - 0.5, 0.52, px); mark = max(mark, zebra * mix(bars, 0.52, smoothstep(0.4, 0.9, px)));
        if (has(2.0) > 0.5) mark = max(mark, cov(L - s - 5.0, 0.4, px) * step(d, rh - 0.3) * step(0.2, d));
        float calm = stone ? step(h1(floor(wp / 13.0)), uCalm * 1.001 - 0.001) : 0.0;
        c = mix(c, paint, mark * 0.9 * (1.0 - calm));
        // Straßenbahngleise, gerade oder im Bogen
        float rail = 1e3; if (has(32.0) > 0.5) rail = d; if (has(64.0) > 0.5) for (int i = 0; i < 4; i++) { float r = abs(length(wp - uBends[i].xy) - uBends[i].z); rail = min(rail, r); }
        if (rail < 3.2) { float bed = cov(rail - 1.6, 2.3, px); c = mix(c, vec3(0.34, 0.335, 0.33) * bond(vec2(rail, s), vec2(0.6, 0.9), 0.05, 0.08, px) * (0.9 + 0.2 * mid), bed * 0.55);
          float iron = max(cov(rail - 0.9, 0.13, px), cov(rail - 2.33, 0.13, px)); c = mix(c, vec3(0.16, 0.16, 0.17), iron * 0.95); }
        if (calm > 0.0) { vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * wp; vec3 slab = vec3(0.60, 0.54, 0.45) * bond(q, vec2(1.2, 0.6), 0.05, 0.07, px) * (1.0 - 0.3 * cov(mod(wp.x + wp.y, 9.0) - 4.5, 0.7, px)); c = mix(c, slab, calm); }
      } else if (kind == 4) { // Gehsteigplatten mit hellem Randstein
        float e = vLane.x - vLane.w; c *= mix(1.0, bond(vec2(s, vLane.x), vec2(1.15, 0.75), 0.04, 0.07, px), 0.5) * (0.9 + 0.14 * mid + 0.08 * big); c = mix(c, vec3(0.62, 0.60, 0.56), cov(e - 0.16, 0.32, px)); c *= 1.0 - 0.45 * cov(e - 0.34, 0.05, px); salt = 0.4;
      } else if (kind == 5) { c *= bond(wp, vec2(0.5, 0.5), 0.05, 0.1, px) * (0.84 + 0.26 * big + 0.08 * mid); salt = 0.25; }
      else if (kind == 6 || kind == 17) {
        float blades = vn(wp * vec2(9.0, 5.0)); c = season(c, 1.0); c *= 0.8 + 0.3 * big + 0.2 * mid + (blades - 0.5) * 0.3 * nearby;
        if (kind == 6) c *= 1.0 + 0.045 * sign(sin((wp.x * 0.8 + wp.y * 0.6) * 2.2)) * (1.0 - smoothstep(0.4, 1.2, px)); // Mähstreifen
        else c = mix(c, vec3(0.85, 0.78, 0.25), step(0.985, h1(floor(wp * 2.2))) * uSpring * nearby * 0.8);
      } else if (kind == 7) { c *= 0.84 + 0.22 * big + (fine - 0.5) * 0.35 * nearby + 0.08 * mid; salt = 0.2; }
      else if (kind == 8) { c *= 0.8 + 0.3 * mid; c *= 1.0 - 0.3 * cov(mod(vLane.x, 1.1) - 0.55, 0.5, px); }
      else if (kind == 9) { // Domplatz: große Platten im dunklen Raster
        c *= mix(1.0, bond(vLane.xy, vec2(1.5, 0.75), 0.045, 0.08, px), 0.55) * (0.92 + 0.14 * big); vec2 g = abs(fract(vLane.xy / 9.0) - 0.5) * 9.0; float band = max(cov(g.x - 4.5, 0.9, px), cov(g.y - 4.5, 0.9, px)); c = mix(c, vec3(0.36, 0.335, 0.31) * bond(vLane.xy, vec2(0.45, 0.45), 0.05, 0.1, px), band * 0.75);
        vec2 r = abs(fract(vLane.xy / 9.0) - 0.5) * 9.0; c = mix(c, vec3(0.42, 0.33, 0.27), cov(abs(r.x) + abs(r.y) - 1.4, 0.34, px) * 0.7); salt = 0.4; }
      else if (kind == 10) { c *= 0.88 + 0.16 * big + 0.1 * mid + (fine - 0.5) * 0.14 * nearby; c = mix(c, vec3(0.78), cov(mod(vLane.x, 2.6) - 1.3, 0.12, px) * step(abs(vLane.y), 2.45) * 0.85); salt = 0.6; }
      else if (kind == 11) { c *= mix(1.0, (0.82 + 0.3 * h1(vec2(floor(vLane.x / 0.32), floor(vLane.y / 4.0)))) * (1.0 - 0.5 * cov(mod(vLane.x, 0.32) - 0.16, 0.04, px)), 1.0 - smoothstep(0.1, 0.4, px)); salt = 0.3; }
      else if (kind == 12) { c *= 0.72 + 0.5 * fine * nearby + 0.25 * (1.0 - nearby) + 0.2 * mid; float r = abs(vLane.x); c = mix(c, vec3(0.20, 0.155, 0.12), cov(mod(s, 0.7) - 0.35, 0.26, px) * step(r, 1.35)); c = mix(c, vec3(0.42, 0.40, 0.39), cov(r - 0.75, 0.12, px)); salt = 0.3; }
      else if (kind == 13) { c *= 0.86 + 0.2 * mid + (fine - 0.5) * 0.2 * nearby; }
      else if (kind == 14) { vec2 q = vLane.xy, h = vLane.zw; float ln = max(cov(q.x, 0.1, px), max(cov(abs(q.x) - h.x + 0.5, 0.1, px), cov(abs(q.y) - h.y + 0.5, 0.1, px))); ln = max(ln, cov(length(q) - 1.8, 0.1, px)); c = mix(c * (0.94 + 0.1 * mid), vec3(0.85), ln * 0.85); salt = 0.3; }
      else if (kind == 15) { c *= mix(1.0, bond(wp, vec2(4.0, 4.0), 0.06, 0.05, px), 0.3) * (0.9 + 0.16 * big + 0.08 * mid); c *= 1.0 - 0.12 * smoothstep(0.66, 0.8, vn(wp * 0.45 + 9.0)); salt = 0.5; }
      else c *= 0.92 + 0.12 * mid;
      diffuseColor.rgb = c; vec3 swept = c;`,
    after: `{ float late = kind <= 3 || kind == 10 || kind == 15 ? 1.0 - smoothstep(0.55, 0.95, uSnow) : kind == 4 || kind == 5 || kind == 9 ? 1.0 - smoothstep(0.35, 0.8, uSnow) : 0.0; diffuseColor.rgb = mix(diffuseColor.rgb, swept, late * smoothstep(0.0, 0.12, uSnow)); // Fahrbahn und Pflaster bleiben länger frei als Dach und Wiese
      float track = kind <= 3 ? clamp(0.35 + 0.65 * step(d, vLane.w - 1.1) + (mid - 0.5) * 0.8, 0.0, 1.0) : clamp(0.6 + (mid - 0.5) * 1.6, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, mix(swept * 0.72, vec3(0.62, 0.64, 0.68), 0.28), salt * track * uSnow); }`,
    rough: 'if (salt > 0.0) roughnessFactor = mix(roughnessFactor, 0.3 + 0.35 * mid, max(uRain * 0.85, uSnow * 0.25 * salt));',
    emissive: 'totalEmissiveRadiance += (diffuseColor.rgb + 0.03) * glowAt(wp) * uNight * 3.4;',
  });

  // ── Bemalte Körper: Wahrzeichen, Brücken, Stadtmöbel ──
  const paintParts = {
    vertex: 'attribute vec2 aFx; flat varying vec2 vFx;', begin: 'vFx = aFx;',
    pars: `flat varying vec2 vFx; uniform vec4 uFlood[3]; ${SEASON}`, needs: ['uFlood'],
    before: `
      int fx = int(vFx.x + 0.5); vec3 c = diffuseColor.rgb, N0 = normalize(vWorldN); float px = max(length(fwidth(vWorldP)) * 0.72, 0.004), lum = 0.0, wall = 1.0 - abs(N0.y); vec3 lightCol = vec3(1.0, 0.72, 0.38);
      vec3 tx = abs(N0.y) > 0.98 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(N0.z, 0.0, -N0.x)); vec2 q = vec2(dot(vWorldP, tx), dot(vWorldP, cross(N0, tx)));
      float mottle = vn(q * 0.55) * 0.6 + vn(q * 2.3) * 0.4;
      if (fx == 0) c *= 0.94 + 0.12 * mottle;
      else if (fx == 1) { float on = step(vFx.y, 0.62); lum = on * uNight * (1.1 + vFx.y); lightCol = mix(vec3(1.0, 0.62, 0.28), vec3(1.0, 0.86, 0.6), fract(vFx.y * 7.0)); c *= mix(0.8, 1.35, clamp(fract(vWorldP.y * 0.13 + vFx.y) , 0.0, 1.0)); }
      else if (fx == 2) { lum = uNight * 5.0; lightCol = c / max(max(c.r, max(c.g, c.b)), 0.01); }
      else if (fx == 3) c *= (abs(N0.y) > 0.7 ? bond(q, vec2(1.3, 0.8), 0.05, 0.05, px) : bond(vec2(q.x, vWorldP.y), vec2(1.25, 0.6), 0.06, 0.085, px)) * (0.84 + 0.28 * mottle) * (1.0 - 0.12 * wall * vn(vec2(q.x * 0.9, vWorldP.y * 0.12)));
      else if (fx == 4) c *= mix(0.9, (0.8 + 0.36 * h1(vec2(floor(q.x / 0.36 + mod(floor(q.y / 0.42), 2.0) * 0.5), floor(q.y / 0.42)))) * (1.0 - 0.4 * cov(mod(q.y, 0.42) - 0.21, 0.1, px)), 1.0 - smoothstep(0.12, 0.5, px)) * (0.88 + 0.24 * mottle);
      else if (fx == 5) { // Domdach: Zickzack aus glasierten Ziegeln
        float z = abs(fract(q.x / 5.6) - 0.5) * 2.0, b = fract(q.y / 5.2 + z * 0.62); vec3 a1 = vec3(0.80, 0.74, 0.58), a2 = vec3(0.10, 0.12, 0.11), a3 = vec3(0.74, 0.47, 0.10), a4 = vec3(0.08, 0.27, 0.17);
        c = b < 0.3 ? a1 : b < 0.46 ? a2 : b < 0.7 ? a3 : b < 0.86 ? a2 : a4; c *= mix(0.92, (0.84 + 0.28 * h1(floor(q / vec2(0.35, 0.4)))) * (1.0 - 0.3 * cov(mod(q.y, 0.4) - 0.2, 0.08, px)), 1.0 - smoothstep(0.12, 0.5, px)); }
      else if (fx == 7) c *= mix(0.94, (0.8 + 0.34 * h1(vec2(floor(q.y / 0.24), 3.0 + floor(q.x / 3.0)))) * (1.0 - 0.4 * cov(mod(q.y, 0.24) - 0.12, 0.04, px)), 1.0 - smoothstep(0.08, 0.3, px));
      else if (fx == 8) { c = mix(c, mix(vec3(0.55, 0.36, 0.06), vec3(0.42, 0.10, 0.04), vFx.y) * (0.7 + 0.6 * vFx.y), uAutumn * 0.85 * uLeaf); c = mix(vec3(0.17, 0.125, 0.09), c, smoothstep(0.12, 0.6, uLeaf)); c = mix(c, c * vec3(1.1, 1.25, 0.8), uSpring * 0.6); c *= 0.62 + 0.75 * vn(vWorldP.xz * 1.7 + vWorldP.y * 1.3) ; }
      else if (fx == 9) { lum = uNight * (3.2 + 2.6 * sin(uTime * 3.2 + vFx.y * 60.0)); lightCol = c / max(max(c.r, max(c.g, c.b)), 0.01); }
      else if (fx == 10) c *= bond(vec2(q.x, vWorldP.y), vec2(0.56, 0.26), 0.05, 0.1, px) * (0.86 + 0.24 * mottle);
      else if (fx == 11) { vec3 vd = normalize(cameraPosition - vWorldP), rd = reflect(-vd, N0); float fr = 0.22 + 0.7 * pow(1.0 - max(dot(vd, N0), 0.0), 3.0); c = mix(c, mix(uSkyHorizon, uSkyZenith, clamp(rd.y * 1.4, 0.0, 1.0)), fr * 0.8); lum = uNight * 0.5 * step(vFx.y, 0.7); }
      else if (fx == 12) { float r = vn(vWorldP.xz * 2.4 + uTime * 0.7) - vn(vWorldP.xz * 2.1 - uTime * 0.6); c = mix(c, uSkyHorizon, 0.3 + 0.35 * r); }
      else if (fx == 13) c *= mix(0.92, (0.84 + 0.28 * h1(floor(q / vec2(0.4, 0.3)))) * (1.0 - 0.3 * cov(mod(q.y, 0.3) - 0.15, 0.06, px)), 1.0 - smoothstep(0.1, 0.4, px)) * (0.9 + 0.2 * mottle);
      diffuseColor.rgb = c;`,
    rough: 'if (fx == 1 || fx == 11 || fx == 12) roughnessFactor = 0.16; else if (fx == 6) roughnessFactor = 0.5; else if (fx == 5 || fx == 13) roughnessFactor = 0.55; roughnessFactor = mix(roughnessFactor, 0.45, uRain * 0.5 * (1.0 - wall)); float shiny = fx == 6 ? 0.45 : 0.0;',
    emissive: `totalEmissiveRadiance += lightCol * lum + (diffuseColor.rgb + 0.02) * glowAt(vWorldP.xz) * uNight * 1.7 * exp(-max(vWorldP.y - 1.0, 0.0) * 0.13); metalnessFactor = shiny;
      if (uNight > 0.01) for (int i = 0; i < 3; i++) { float beam = smoothstep(uFlood[i].z, uFlood[i].z * 0.7, length(vWorldP.xz - uFlood[i].xy)); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.44) * beam * uNight * (0.25 + 0.75 * wall) * (0.08 + 0.46 * exp(-max(vWorldP.y - 2.0, 0.0) / uFlood[i].w * 2.1)); }`,
  };
  const paint = rig(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 }), env, shared, 'bemalt', { amount: 0.9, ...paintParts });
  const paint2 = rig(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }), env, shared, 'bemalt-beidseitig', { amount: 0.7, ...paintParts });

  // ── Durchsichtiges Glas (Bahnhofshalle, Gondeln, Campus) ──
  const glass = rig(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }), env, shared, 'glas', {
    amount: 0.55, emissive: `{ vec3 vd = normalize(cameraPosition - vWorldP), n = normalize(vWorldN); float fr = pow(1.0 - abs(dot(vd, n)), 3.0); vec3 rd = reflect(-vd, n); totalEmissiveRadiance += mix(uSkyHorizon, uSkyZenith, clamp(abs(rd.y), 0.0, 1.0)) * (0.1 + 0.55 * fr) + vec3(1.0, 0.72, 0.4) * uNight * 0.32; diffuseColor.a = mix(opacity, 0.9, max(fr, step(0.5, uSnow) * 0.25)); }`,
  });

  // Dampf: weiche Ballen, am Rand durchsichtig
  const steam = new THREE.MeshLambertMaterial({ color: '#f4f4f2', transparent: true, opacity: 0.5, depthWrite: false });
  steam.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\ndiffuseColor.a *= pow(abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.6);'); };
  return { steam, shared, ground, paint, paint2, glass, rig: (material, key, parts) => rig(material, env, shared, key, parts), SEASON };
}

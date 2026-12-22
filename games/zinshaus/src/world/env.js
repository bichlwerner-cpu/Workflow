/**
 * Gemeinsame Umgebung aller 3D-Module: Uhrzeit, Jahreszeit, Schnee, Nacht, Wind.
 * Alle Module teilen dieselben Uniforms; niemand rechnet Licht oder Schnee selbst.
 *
 * Bildsprache: handbemaltes Stadtmodell in warmem Licht. Klare Formen, echte Details an Fenstern und Dächern,
 * satte, aber natürliche Farben (Schönbrunner Gelb, Puder, Creme, Ziegel, Kupferpatina, Schiefer).
 */
import * as THREE from 'three';
import { clamp, lerp } from '../sim/rng.js';

export const PALETTE = {
  walls: { altstadt: ['#e8b94f', '#f0cf86', '#e9d9b6', '#dda37c', '#d9c3a2', '#c9d2c0', '#efe3cf', '#e3a08c'], josefigrund: ['#e6cfa4', '#d9b48a', '#eadfca', '#c9b49a', '#dcc0ab', '#b9c4b4', '#e5b98f'], bahnhof: ['#c9b59b', '#b7a48f', '#c4a08c', '#a9a59c', '#cfc2ad', '#b8948a'], neustift: ['#f2ece0', '#efe0c2', '#f4f2ec', '#e9cfa8', '#dfe4dd'], donaulaende: ['#eef0ee', '#d9dde0', '#c9a58a', '#b86f50', '#e7e2d8'], suedfeld: ['#dcdcd6', '#cfd6dc', '#e3d7c2', '#c8cfc2', '#d9c4b4'], gewerbepark: ['#c8ced3', '#aeb7bf', '#dfe3e6', '#98a6b0'] },
  roofTile: ['#a5503a', '#b5614a', '#964735', '#8a4a3a'], roofSlate: ['#4d565f', '#5b636b', '#434b55'], copper: '#6fae9a', trim: '#f4efe4', stone: '#b9b2a4', asphalt: '#565b63', pavement: '#b8b4ab', cobble: '#9a948a', grass: '#7fae5a', water: '#3f7f95', glassDay: '#5f7f92', windowWarm: '#ffc878',
};

export function createEnv() {
  const u = { uTime: { value: 0 }, uNight: { value: 0 }, uSnow: { value: 0 }, uAutumn: { value: 0 }, uSpring: { value: 0 }, uWind: { value: 1 }, uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3) }, uSunColor: { value: new THREE.Color('#fff1d6') } };
  const env = {
    uniforms: u, hour: 16, month: 4, night: 0, snow: 0, leaf: 1,
    /** month: Kalendermonat mit Nachkommastellen (0 = Jänner), hour: 0..24 */
    set(hour, month) {
      env.hour = hour; env.month = ((month % 12) + 12) % 12;
      const m = env.month, summer = 0.5 - 0.5 * Math.cos(((m + 0.3) / 12) * Math.PI * 2);
      const rise = lerp(7.6, 5.0, summer), set = lerp(16.6, 20.9, summer), day = clamp((hour - rise) / (set - rise), -0.5, 1.5);
      const el = Math.sin(clamp(day, 0, 1) * Math.PI) * lerp(0.62, 1.08, summer), az = lerp(-1.9, 1.9, clamp(day, 0, 1));
      const dark = hour < rise ? clamp((rise - hour) / 1.1, 0, 1) : clamp((hour - set) / 1.1, 0, 1);
      env.night = u.uNight.value = dark * dark * (3 - 2 * dark);
      env.elevation = el; u.uSunDir.value.set(-Math.sin(az) * Math.cos(el), Math.max(0.06, Math.sin(el)), Math.cos(az) * Math.cos(el) * 0.75 + 0.15).normalize();
      const low = clamp(1 - el / 0.55, 0, 1); u.uSunColor.value.set('#fff4e0').lerp(new THREE.Color('#ff9d52'), low * low);
      env.golden = low * (1 - env.night);
      const winter = m >= 11 ? m - 10.7 : m < 2 ? 1 : m < 2.9 ? 1 - (m - 2) / 0.9 : 0;
      env.snow = u.uSnow.value = clamp(winter, 0, 1);
      u.uAutumn.value = clamp(m >= 8.4 && m < 11 ? (m - 8.4) / 1.2 : 0, 0, 1);
      u.uSpring.value = clamp(1 - Math.abs(m - 3.7) / 1.1, 0, 1);
      env.leaf = clamp(m < 2.6 ? 0.12 : m < 4 ? 0.12 + (m - 2.6) * 0.65 : m < 10 ? 1 : 1 - (m - 10) * 0.55, 0.12, 1);
    },
    tick(dt) { u.uTime.value += dt; },
  };
  env.set(16, 4);
  return env;
}

/**
 * Rüstet ein MeshStandard-/MeshLambert-/MeshPhong-Material mit Schnee auf nach oben zeigenden Flächen nach.
 * amount: 0..1 Deckkraft bei vollem Schnee. Weitere Shader-Eingriffe über extend(shader).
 */
export function withSnow(material, env, { amount = 0.92, extend } = {}) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSnow = env.uniforms.uSnow; shader.uniforms.uNight = env.uniforms.uNight; shader.uniforms.uTime = env.uniforms.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorldN;\nvarying vec3 vWorldP;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 mm = modelMatrix;
          #ifdef USE_BATCHING
            mm = modelMatrix * getBatchingMatrix(getIndirectIndex(gl_DrawID));
          #endif
          #ifdef USE_INSTANCING
            mm = modelMatrix * instanceMatrix;
          #endif
          vWorldN = normalize(mat3(mm) * objectNormal); vWorldP = (mm * vec4(transformed, 1.0)).xyz; }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vWorldN; varying vec3 vWorldP; uniform float uSnow; uniform float uNight; uniform float uTime;
        float snowNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); vec4 h=fract(sin(vec4(dot(i,vec2(127.1,311.7)),dot(i+vec2(1,0),vec2(127.1,311.7)),dot(i+vec2(0,1),vec2(127.1,311.7)),dot(i+vec2(1,1),vec2(127.1,311.7))))*43758.5453); return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        { float up = smoothstep(0.35, 0.8, vWorldN.y); float n = snowNoise(vWorldP.xz*0.35)*0.6 + snowNoise(vWorldP.xz*1.7)*0.4;
          float cover = up * smoothstep(1.0 - uSnow, 1.35 - uSnow, n + 0.35) * step(0.001, uSnow) * ${amount.toFixed(2)};
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.95, 0.99), cover); }`);
    extend?.(shader);
  };
  material.customProgramCacheKey = () => `snow${amount}${extend ? extend.toString().length : 0}`;
  return material;
}

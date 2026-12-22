/**
 * Himmel, Licht und Wetter: Himmelskuppel mit Wolken, Sternen und Mond, Sonne/Mond als führendes Licht mit stabilem Schatten,
 * Himmelslicht, Dunst in Himmelsfarbe, Spiegelungskarte für Fenster, Schneefall, Regenschauer und Herbstdunst.
 *
 * Die Farben stammen aus einer kleinen Tabelle nach Sonnenhöhe (STOPS) und werden auf der CPU gemischt;
 * Schatten werden nur neu gezeichnet, wenn sich Licht, Ausschnitt oder Häuser merklich geändert haben.
 */
import * as THREE from 'three';
import { clamp, lerp, hash01 } from '../sim/rng.js';

const C = (hex) => new THREE.Color(hex);
/** Nach Sonnenhöhe (Bogenmaß) sortiert. sky/ground = Himmelslicht von oben/unten, amb = dessen Stärke, exp = Belichtung. */
const STOPS = [
  { at: -0.35, zenith: C('#0c1a40'), horizon: C('#33497a'), glow: C('#33497a'), sky: C('#7f9ce6'), ground: C('#39405e'), cloud: C('#3c4d7c'), under: C('#1c2750'), amb: 0.42, sun: 3.6, exp: 1.04 },
  { at: -0.17, zenith: C('#243f86'), horizon: C('#a58bad'), glow: C('#ffa274'), sky: C('#90a4e2'), ground: C('#57506a'), cloud: C('#b58fae'), under: C('#4c4f84'), amb: 1.15, sun: 2.6, exp: 1.04 },
  { at: 0.0, zenith: C('#4f78bb'), horizon: C('#f5bd93'), glow: C('#ff8d45'), sky: C('#b7b9e2'), ground: C('#8a6f66'), cloud: C('#ffc9a2'), under: C('#9a83a6'), amb: 1.45, sun: 5.6, exp: 1.1 },
  { at: 0.26, zenith: C('#5a93d2'), horizon: C('#f7dcb4'), glow: C('#ffc377'), sky: C('#c6cfec'), ground: C('#a08a72'), cloud: C('#fff0d9'), under: C('#b9b3c4'), amb: 1.3, sun: 6.2, exp: 1.12 },
  { at: 0.62, zenith: C('#4a95de'), horizon: C('#d3e8f3'), glow: C('#fff2d4'), sky: C('#cfe2f6'), ground: C('#a99c84'), cloud: C('#ffffff'), under: C('#c3cfdc'), amb: 1.35, sun: 3.7, exp: 1.0 },
];
const GREY = { zenith: C('#8fa0b0'), horizon: C('#ccd4d9'), glow: C('#ccd4d9'), cloud: C('#dfe4e8'), under: C('#a3afba') };
const COLORS = ['zenith', 'horizon', 'glow', 'sky', 'ground', 'cloud', 'under'];

const DOME_VERT = `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`;
const DOME_FRAG = `
varying vec3 vDir; uniform vec3 uZenith, uHorizon, uGlow, uCloudLit, uCloudUnder, uSunDisc, uMoonDir; uniform float uTime, uNightSky, uCover, uSunVisible, uProbe;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vDir); float h = max(d.y, 0.0);
  vec3 col = mix(uHorizon, uZenith, 1.0 - exp(-h * 3.6));
  float s = max(dot(d, uSunDisc), 0.0), band = exp(-h * 5.0);
  col = mix(col, uGlow, (pow(s, 5.0) * 0.55 * band + pow(s, 48.0) * 0.5) * uSunVisible);
  if (uNightSky > 0.01 && uProbe < 0.5) {
    vec3 g = d * 190.0, id = floor(g); vec3 f = fract(g) - 0.5; float r = hash(id.xy + id.z * 17.13);
    float star = step(0.9955, r) * smoothstep(0.32, 0.04, length(f)) * (0.65 + 0.35 * sin(uTime * (1.0 + r * 3.0) + r * 900.0));
    col += vec3(0.85, 0.92, 1.0) * star * uNightSky * smoothstep(0.02, 0.3, h) * 1.5;
    float m = dot(d, uMoonDir), disc = smoothstep(0.99972, 0.9998, m);
    float crater = noise(d.xy * 90.0) * 0.6 + noise(d.zy * 210.0) * 0.4;
    col += vec3(0.75, 0.85, 1.0) * (pow(max(m, 0.0), 900.0) * 0.35 + pow(max(m, 0.0), 60.0) * 0.06) * uNightSky;
    col = mix(col, vec3(1.35, 1.4, 1.5) * (0.72 + 0.28 * crater), disc * uNightSky);
  }
  col += uGlow * smoothstep(0.99955, 0.9998, s) * 9.0 * uSunVisible * (1.0 - uProbe) * smoothstep(-0.02, 0.02, d.y);
  if (d.y > 0.0) {
    vec2 uv = d.xz / (d.y + 0.16) * 0.85 + uTime * vec2(0.0042, 0.0016);
    float n = fbm(uv * 1.7) * 0.75 + fbm(uv * 4.3 + 9.0) * 0.25, dens = smoothstep(uCover, uCover + 0.24, n);
    float lit = clamp((n - fbm((uv + uSunDisc.xz * 0.11) * 1.7)) * 3.2 + 0.55, 0.0, 1.0);
    vec3 cloud = mix(uCloudUnder, uCloudLit, lit) + uGlow * pow(s, 14.0) * 0.4 * uSunVisible;
    col = mix(col, cloud, dens * 0.92 * smoothstep(0.0, 0.16, d.y));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

/** Flocken bzw. Tropfen in einem Würfel, der mit der Kamera wandert; Bewegung vollständig im Vertexshader. */
function createFlakes(count) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < pos.length; i++) pos[i] = hash01(i, 77);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uPx: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `uniform float uTime, uAmount, uPx; uniform vec3 uCenter; varying float vA;
      void main(){ const float B = 130.0; vec3 seed = position * B; float k = 0.7 + position.x * 0.6;
        vec3 p = seed + vec3(sin(uTime * k + seed.z) * 1.6 + uTime * 2.4, -uTime * (3.6 + position.z * 2.6), cos(uTime * k * 0.8 + seed.x) * 1.6);
        p = mod(p - uCenter, B) - B * 0.5 + uCenter; vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v;
        gl_PointSize = clamp((120.0 + position.y * 170.0) / -v.z, 1.5, 8.0) * uPx; vA = step(fract(position.y * 91.7), uAmount) * smoothstep(3.0, 14.0, -v.z) * smoothstep(125.0, 80.0, -v.z); }`,
    fragmentShader: `uniform vec3 uTint; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); if (vA < 0.01) discard; gl_FragColor = vec4(uTint, smoothstep(0.5, 0.12, r) * vA * 0.85); }`,
  });
  const points = new THREE.Points(g, m); points.frustumCulled = false; points.visible = false; points.renderOrder = 30;
  return points;
}
function createDrops(count) {
  const pos = new Float32Array(count * 6), end = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) pos[i * 6 + k] = pos[i * 6 + 3 + k] = hash01(i * 3 + k, 78); end[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tail', new THREE.BufferAttribute(end, 1));
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uAmount: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uTint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute float tail; uniform float uTime, uAmount; uniform vec3 uCenter; varying float vA;
      void main(){ const float B = 120.0; vec3 fall = vec3(5.0, -62.0 - position.x * 16.0, 1.5); vec3 p = mod(position * B + fall * uTime - uCenter, B) - B * 0.5 + uCenter - normalize(fall) * tail * 2.4;
        vec4 v = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * v; vA = (1.0 - tail) * step(fract(position.y * 57.3), uAmount) * smoothstep(4.0, 20.0, -v.z) * smoothstep(115.0, 60.0, -v.z); }`,
    fragmentShader: `uniform vec3 uTint; varying float vA; void main(){ gl_FragColor = vec4(uTint, vA * 0.42); }`,
  });
  const lines = new THREE.LineSegments(g, m); lines.frustumCulled = false; lines.visible = false; lines.renderOrder = 30;
  return lines;
}

/** Wetterablauf: heitere Phasen, dazwischen je nach Jahreszeit Schneefall, Schauer oder Dunst. */
function createWeather() {
  const now = { snow: 0, rain: 0, haze: 0, cover: 0.3 }, goal = { ...now };
  let left = 45, kind = 'clear';
  const pick = (env) => {
    const m = env.month, r = Math.random();
    if (kind !== 'clear') return 'clear';
    if (env.snow > 0.45) return r < 0.62 ? 'snow' : 'clear';
    if (m >= 9 && m < 11.2) return r < 0.4 ? 'haze' : r < 0.68 ? 'rain' : 'clear';
    return r < 0.34 ? 'rain' : 'clear';
  };
  const GOALS = { clear: () => ({ snow: 0, rain: 0, haze: 0, cover: 0.12 + Math.random() * 0.4 }), snow: () => ({ snow: 0.45 + Math.random() * 0.55, rain: 0, haze: 0.25, cover: 0.8 }), rain: () => ({ snow: 0, rain: 0.5 + Math.random() * 0.5, haze: 0.15, cover: 0.95 }), haze: () => ({ snow: 0, rain: 0, haze: 0.8, cover: 0.45 }) };
  const force = (next) => { kind = next; Object.assign(goal, GOALS[next]()); left = next === 'clear' ? 55 + Math.random() * 80 : 32 + Math.random() * 38; };
  return {
    now, force,
    update(dt, env) {
      left -= dt;
      if (left <= 0 || (kind === 'snow' && env.snow < 0.3) || (kind === 'rain' && env.snow > 0.6)) force(pick(env));
      for (const k in now) now[k] += (goal[k] - now[k]) * (1 - Math.exp(-dt / 5));
    },
  };
}

const QUALITY = { low: { shadow: 1024, flakes: 2200, drops: 900, probe: false }, medium: { shadow: 2048, flakes: 5000, drops: 1900, probe: true }, high: { shadow: 4096, flakes: 8000, drops: 2800, probe: true } };

export function createSky({ scene, renderer, env, plan }) {
  const group = new THREE.Group(), u = env.uniforms, look = { amb: 1, sun: 1, exp: 1 };
  for (const k of COLORS) look[k] = new THREE.Color();
  const uniforms = {
    uZenith: { value: look.zenith }, uHorizon: { value: look.horizon }, uGlow: { value: look.glow }, uCloudLit: { value: look.cloud }, uCloudUnder: { value: look.under },
    uSunDisc: { value: env.sunDisc }, uMoonDir: { value: env.moonDir }, uTime: u.uTime, uNightSky: u.uNight, uCover: { value: 0.55 }, uSunVisible: { value: 1 }, uProbe: { value: 0 },
  };
  const domeMaterial = new THREE.ShaderMaterial({ uniforms, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), domeMaterial);
  dome.frustumCulled = false; dome.renderOrder = 900; // nach allen festen Flächen: nur sichtbarer Himmel wird berechnet
  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1), sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  scene.fog = new THREE.Fog(0xffffff, 500, 3000);
  let flakes = null, drops = null;
  group.add(dome, hemi, sun, sun.target);

  // ── Spiegelungskarte: Himmel über neutralem Boden, selten erneuert ──
  const probeScene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer);
  const floor = new THREE.Mesh(new THREE.SphereGeometry(90, 24, 8, 0, Math.PI * 2, Math.PI / 2 + 0.02, Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false }));
  probeScene.add(new THREE.Mesh(dome.geometry, domeMaterial), floor);
  let probe = null, probeAge = 1e9; const probeSeen = new THREE.Color(-1, -1, -1);
  const refreshProbe = (dt) => {
    probeAge += dt;
    const h = look.horizon, change = Math.abs(h.r - probeSeen.r) + Math.abs(h.g - probeSeen.g) + Math.abs(h.b - probeSeen.b);
    if (probeAge < 3 || change < 0.035) return;
    floor.material.color.copy(look.ground).lerp(look.horizon, 0.25).multiplyScalar(0.7);
    uniforms.uProbe.value = 1; const next = pmrem.fromScene(probeScene, 0.02, 1, 300, { size: 128 }); uniforms.uProbe.value = 0;
    scene.environment = next.texture; probe?.dispose(); probe = next; probeAge = 0; probeSeen.copy(h);
  };

  // ── Schatten: Ausschnitt in festen Stufen, auf Texel gerastet, damit nichts flimmert ──
  const box = { ext: 0, x: 0, z: 0, dir: new THREE.Vector3() }, right = new THREE.Vector3(), upv = new THREE.Vector3(), centre = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  let shadowDirty = true, shadowAge = 0;
  const updateShadow = (dt, view) => {
    const want = clamp(view.dist * 0.95 + 70, 120, 640); let ext = box.ext;
    if (!ext || want > ext || want < ext * 0.55) ext = Math.min(640, want * 1.3);
    const ahead = Math.min(ext * 0.38, view.dist * 0.3), x = view.x - Math.sin(view.yaw) * ahead, z = view.z - Math.cos(view.yaw) * ahead;
    const moved = ext !== box.ext || Math.hypot(x - box.x, z - box.z) > ext * 0.14, turned = box.dir.dot(u.uSunDir.value) < 0.9999985;
    shadowAge += dt;
    if (!moved && !shadowDirty && !(turned && shadowAge > 0.08)) return;
    if (moved) { box.ext = ext; box.x = x; box.z = z; }
    if (turned) box.dir.copy(u.uSunDir.value);
    const size = sun.shadow.mapSize.x, texel = (box.ext * 2) / size, cam = sun.shadow.camera;
    right.crossVectors(Y, box.dir).normalize(); upv.crossVectors(box.dir, right);
    centre.set(box.x, plan.heightAt(box.x, box.z), box.z);
    const a = centre.dot(right), b = centre.dot(upv);
    centre.addScaledVector(right, Math.round(a / texel) * texel - a).addScaledVector(upv, Math.round(b / texel) * texel - b);
    sun.target.position.copy(centre); sun.position.copy(centre).addScaledVector(box.dir, 1100);
    if (cam.right !== box.ext) { cam.left = cam.bottom = -box.ext; cam.right = cam.top = box.ext; cam.near = 100; cam.far = 2300; cam.updateProjectionMatrix(); }
    sun.shadow.bias = -0.00012 - texel * 0.00016; sun.shadow.normalBias = 0.06 + texel * 0.9; sun.shadow.radius = clamp(0.42 / texel, 1.1, 3.4);
    renderer.shadowMap.needsUpdate = true; shadowDirty = false; shadowAge = 0;
  };

  const weather = createWeather(), center = new THREE.Vector3(), forward = new THREE.Vector3();
  const blend = () => {
    const at = env.sunHeight; let i = 0; while (i < STOPS.length - 2 && at > STOPS[i + 1].at) i++;
    const a = STOPS[i], b = STOPS[i + 1], t = clamp((at - a.at) / (b.at - a.at), 0, 1), grey = clamp((weather.now.cover - 0.55) / 0.4, 0, 1);
    const light = lerp(1, 0.16, env.night) * lerp(1, 0.75, env.golden);
    for (const k of COLORS) { look[k].copy(a[k]).lerp(b[k], t); if (GREY[k]) look[k].lerp(blend.tmp.copy(GREY[k]).multiplyScalar(light), grey * 0.72); }
    for (const k of ['amb', 'sun', 'exp']) look[k] = lerp(a[k], b[k], t);
    look.exp *= 1 - 0.17 * env.snow * (1 - env.night); // Schnee wirft viel Licht zurück
    return grey;
  };
  blend.tmp = new THREE.Color();

  let quality = null;
  const api = {
    group, sun, weather: weather.now, forceWeather: weather.force, look,
    /** Häuser oder Projekte haben sich geändert. */
    invalidateShadow() { shadowDirty = true; },
    setQuality(q) {
      if (q === quality) return; quality = q; const s = QUALITY[q];
      if (sun.shadow.mapSize.x !== s.shadow) { sun.shadow.mapSize.set(s.shadow, s.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; shadowDirty = true; }
      for (const o of [flakes, drops]) if (o) { group.remove(o); o.geometry.dispose(); o.material.dispose(); }
      flakes = createFlakes(s.flakes); drops = createDrops(s.drops); group.add(flakes, drops);
      if (!s.probe) { scene.environment = null; probe?.dispose(); probe = null; probeAge = 1e9; probeSeen.setRGB(-1, -1, -1); }
    },
    /** view = { x, z, dist, yaw, camera, px } */
    update(dt, view) {
      weather.update(dt, env);
      const w = weather.now, grey = blend(), night = env.night;
      u.uRain.value = w.rain; u.uCloud.value = (0.05 + 0.3 * clamp(w.cover, 0, 0.6)) * (1 - grey) * (1 - night * 0.7);
      u.uSkyHorizon.value.copy(look.horizon); u.uSkyZenith.value.copy(look.zenith);
      uniforms.uCover.value = lerp(0.68, 0.14, w.cover); uniforms.uSunVisible.value = (1 - grey * 0.94) * (1 - night);
      const probed = QUALITY[quality].probe;
      sun.color.copy(u.uSunColor.value); sun.intensity = look.sun * (1 - grey * 0.72); sun.shadow.intensity = lerp(1, 0.75, night) * (1 - grey * 0.35);
      hemi.color.copy(look.sky); hemi.groundColor.copy(look.ground); hemi.intensity = look.amb * (probed ? 0.72 : 1) * (1 + grey * 0.22);
      scene.environmentIntensity = lerp(0.5, 0.42, night);
      const fog = scene.fog, haze = w.haze;
      fog.color.copy(look.horizon); fog.near = lerp(view.dist * 0.9 + 260, view.dist * 0.7 + 60, haze); fog.far = fog.near + lerp(2900, 1250, haze);
      if (probed) refreshProbe(dt);
      updateShadow(dt, view);
      view.camera.getWorldDirection(forward); center.copy(view.camera.position).addScaledVector(forward, 52);
      const tint = lerp(1, 0.42, night);
      for (const [o, amount] of [[flakes, w.snow], [drops, w.rain]]) {
        o.visible = amount > 0.02; if (!o.visible) continue;
        const m = o.material.uniforms; m.uTime.value = u.uTime.value; m.uAmount.value = amount; m.uCenter.value.copy(center); m.uTint.value.setRGB(tint * 0.95, tint * 0.98, tint * 1.05);
        if (m.uPx) m.uPx.value = view.px;
      }
      return look;
    },
  };
  return api;
}

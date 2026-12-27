/**
 * Bildnachbearbeitung in einem schlanken eigenen Ablauf:
 * Szene (HDR, MSAA) → Umgebungsverdeckung aus der Tiefe → weiches Leuchten → Belichtung, Farbstimmung, Vignette → Leinwand.
 * Güte: low (nur nachts Leuchten), medium (Verdeckung mit wenig Proben), high (mehr Proben, 4×MSAA).
 * `scale` verkleinert nur das Szenenbild; Schilder darüber bleiben immer scharf.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LEVELS = 5;
const TIERS = { low: { samples: 2, ao: 0, bloomDay: false }, medium: { samples: 4, ao: 8, bloomDay: true }, high: { samples: 4, ao: 14, bloomDay: true } };

const AO_FRAG = (count) => `
varying vec2 vUv; uniform highp sampler2D tDepth; uniform vec2 uRes; uniform vec2 uTan, uMid; uniform float uNear, uFar, uRadius;
float viewZ(vec2 uv){ float d = texture2D(tDepth, uv).x; return (uNear * uFar) / (uFar - d * (uFar - uNear)); }
vec3 viewPos(vec2 uv){ float z = viewZ(uv); return vec3((uv * 2.0 - 1.0 + uMid) * uTan * z, -z); } // uMid: seitlich verschobenes Bild
void main(){
  vec3 p = viewPos(vUv); if (-p.z > uFar * 0.6) { gl_FragColor = vec4(1.0); return; }
  vec2 t = 1.0 / uRes;
  vec3 r = viewPos(vUv + vec2(t.x, 0.0)) - p, l = p - viewPos(vUv - vec2(t.x, 0.0)), u = viewPos(vUv + vec2(0.0, t.y)) - p, d = p - viewPos(vUv - vec2(0.0, t.y));
  vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853, sum = 0.0;
  float px = min(uRadius / (-p.z * uTan.y) * 0.5, 0.16);
  for (int i = 0; i < ${count}; i++) {
    float a = (float(i) + 0.5) / ${count}.0, ang = phi + a * 6.2831853 * ${count > 10 ? 5 : 3}.0, rad = a * px;
    vec3 v = viewPos(vUv + vec2(cos(ang) * uRes.y / uRes.x, sin(ang)) * rad) - p; float vv = dot(v, v), vn = dot(v, n) + 0.0015 * p.z;
    float f = max(uRadius * uRadius - vv, 0.0) / (uRadius * uRadius);
    sum += f * f * max(vn / sqrt(vv + 0.05), 0.0);
  }
  float ao = clamp(1.0 - sum * 2.5 / ${count}.0, 0.0, 1.0);
  gl_FragColor = vec4(ao, clamp(-p.z / 1500.0, 0.0, 1.0), 0.0, 1.0);
}`;
const AO_BLUR = `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir;
void main(){ vec2 c = texture2D(tMap, vUv).rg; float s = c.r * 0.28, w = 0.28;
  for (int i = 1; i <= 3; i++) { float g = i == 1 ? 0.22 : i == 2 ? 0.12 : 0.05; for (int k = -1; k <= 1; k += 2) { vec2 v = texture2D(tMap, vUv + uDir * float(i * k)).rg; float f = g * max(0.0, 1.0 - abs(v.g - c.g) * 260.0 / (0.3 + c.g * 6.0)); s += v.r * f; w += f; } }
  gl_FragColor = vec4(s / w, c.g, 0.0, 1.0); }`;
const DOWN_FRAG = `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uThreshold;
vec3 s(float x, float y){ return texture2D(tMap, vUv + vec2(x, y) * uTexel).rgb; }
vec3 pre(vec3 c){ if (uThreshold <= 0.0) return c; c = min(c, vec3(12.0)); float b = max(c.r, max(c.g, c.b)), k = clamp(b - uThreshold * 0.7, 0.0, uThreshold * 0.6); k = k * k / (uThreshold * 1.2 + 1e-4); c *= max(k, b - uThreshold) / max(b, 1e-4); return c / (1.0 + max(c.r, max(c.g, c.b)) * 0.12); }
void main(){
  vec3 a = pre(s(-1.0, -1.0)) + pre(s(1.0, -1.0)) + pre(s(-1.0, 1.0)) + pre(s(1.0, 1.0));
  vec3 b = pre(s(-2.0, 0.0)) + pre(s(2.0, 0.0)) + pre(s(0.0, -2.0)) + pre(s(0.0, 2.0)), c = pre(s(0.0, 0.0));
  gl_FragColor = vec4(max(a * 0.15 + b * 0.07 + c * 0.12, 0.0), 1.0); }`;
const UP_FRAG = `
varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain;
void main(){ vec4 d = uTexel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 c = texture2D(tMap, vUv - d.xy).rgb + texture2D(tMap, vUv - d.wy).rgb * 2.0 + texture2D(tMap, vUv - d.zy).rgb + texture2D(tMap, vUv + d.zw).rgb * 2.0 + texture2D(tMap, vUv).rgb * 4.0 + texture2D(tMap, vUv + d.xw).rgb * 2.0 + texture2D(tMap, vUv + d.zy).rgb + texture2D(tMap, vUv + d.wy).rgb * 2.0 + texture2D(tMap, vUv + d.xy).rgb;
  gl_FragColor = vec4(c * uGain / 16.0, 1.0); }`;
const FINAL_FRAG = `
varying vec2 vUv; uniform sampler2D tScene, tAo, tBloom; uniform float uAo, uBloom, uExposure, uNight, uGolden, uAspect;
// Nach Khronos „Neutral“: hält die gemalten Farben und staucht nur die Lichter
vec3 tone(vec3 c){ float p = max(c.r, max(c.g, c.b)); const float s = 0.62; if (p < s) return c; float d = 1.0 - s, np = 1.0 - d * d / (p + d - s); c *= np / p; return mix(vec3(np), c, 1.0 / (0.16 * (p - np) + 1.0)); }
vec3 encode(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb; float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float ao = mix(1.0, texture2D(tAo, vUv).r, uAo * (1.0 - smoothstep(1.4, 3.5, lum)));
  c *= mix(vec3(0.34, 0.30, 0.36), vec3(1.0), ao);
  c += texture2D(tBloom, vUv).rgb * uBloom;
  c = encode(clamp(tone(c * uExposure), 0.0, 1.0));
  // Farbstimmung im Anzeigeraum: kühle Schatten, warme Lichter, sanfte S-Kurve
  float g = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(g), c, 0.96 + 0.05 * uGolden - 0.06 * uNight);
  c *= mix(vec3(1.0), vec3(0.8, 0.92, 1.12), uNight * (1.0 - smoothstep(0.42, 0.8, max(c.r, g)))); // Mondschatten blau, Lampenlicht bleibt warm
  c += vec3(-0.010, -0.002, 0.020) * (1.0 - g) * (1.0 - g) + vec3(0.022, 0.008, -0.020) * g * (1.0 - uNight);
  c = clamp(c, 0.0, 1.0); c = mix(c, c * c * (3.0 - 2.0 * c), 0.16);
  vec2 q = (vUv - 0.5) * vec2(mix(1.0, uAspect, 0.35), 1.0); c *= 1.0 - smoothstep(0.34, 0.98, length(q)) * 0.26;
  gl_FragColor = vec4(c + (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0, 1.0);
}`;

export function createPost(renderer) {
  const quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))), stage = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; stage.add(quad);
  const mat = (fragmentShader, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }])), depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const V = () => new THREE.Vector2();
  const down = mat(DOWN_FRAG, { tMap: null, uTexel: V(), uThreshold: 1 }), up = mat(UP_FRAG, { tMap: null, uTexel: V(), uGain: 1 }, { blending: THREE.AdditiveBlending, transparent: true }), blur = mat(AO_BLUR, { tMap: null, uDir: V() });
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); white.needsUpdate = black.needsUpdate = true;
  const final = mat(FINAL_FRAG, { tScene: null, tAo: white, tBloom: black, uAo: 0, uBloom: 0, uExposure: 1, uNight: 0, uGolden: 0, uAspect: 1 });
  let tier = null, ao = null, target = null, aoA = null, aoB = null, mips = [], w = 1, h = 1, scale = 1;

  const pass = (material, to) => { quad.material = material; renderer.setRenderTarget(to); renderer.render(stage, cam); };
  const rt = (x, y, type, extra) => new THREE.WebGLRenderTarget(Math.max(2, x), Math.max(2, y), { type, depthBuffer: false, ...extra });
  const release = () => { target?.depthTexture?.dispose(); for (const t of [target, aoA, aoB, ...mips]) t?.dispose(); };
  const allocate = () => {
    release();
    const t = TIERS[tier], x = Math.round(w * scale), y = Math.round(h * scale);
    target = rt(x, y, THREE.HalfFloatType, { samples: t.samples, depthBuffer: true, depthTexture: new THREE.DepthTexture(x, y, THREE.UnsignedIntType) });
    aoA = aoB = null;
    if (t.ao) { aoA = rt(x >> 1, y >> 1, THREE.UnsignedByteType); aoB = rt(x >> 1, y >> 1, THREE.UnsignedByteType); }
    mips = []; for (let i = 1; i <= LEVELS; i++) mips.push(rt(x >> i, y >> i, THREE.HalfFloatType));
  };

  return {
    get target() { return target; },
    setQuality(q) {
      if (q === tier) return; tier = q; ao?.dispose(); ao = null;
      if (TIERS[q].ao) ao = mat(AO_FRAG(TIERS[q].ao), { tDepth: null, uRes: V(), uTan: V(), uMid: V(), uNear: 1, uFar: 1, uRadius: 5 });
      if (w > 1) allocate();
    },
    /** Größe der Leinwand in Gerätepixeln; share = Verkleinerung des Szenenbilds. */
    resize(width, height, share = scale) { if (width === w && height === h && share === scale && target) return; w = width; h = height; scale = share; allocate(); },
    /** look = { exposure, night, golden, dist } */
    render(scene, camera, look) {
      const f = final.uniforms;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera);
      f.tScene.value = target.texture; f.tAo.value = white; f.tBloom.value = black; f.uAo.value = 0;
      if (ao) {
        const a = ao.uniforms, tan = Math.tan((camera.fov * Math.PI) / 360);
        a.tDepth.value = target.depthTexture; a.uRes.value.set(aoA.width, aoA.height); a.uTan.value.set(tan * camera.aspect, tan); a.uMid.value.set(camera.projectionMatrix.elements[8], camera.projectionMatrix.elements[9]); a.uNear.value = camera.near; a.uFar.value = camera.far; a.uRadius.value = THREE.MathUtils.clamp(look.dist * 0.026, 3.2, 15);
        pass(ao, aoA);
        blur.uniforms.tMap.value = aoA.texture; blur.uniforms.uDir.value.set(1 / aoA.width, 0); pass(blur, aoB);
        blur.uniforms.tMap.value = aoB.texture; blur.uniforms.uDir.value.set(0, 1 / aoA.height); pass(blur, aoA);
        f.tAo.value = aoA.texture; f.uAo.value = 1;
      }
      if (TIERS[tier].bloomDay || look.night > 0.05) {
        let from = target.texture, fw = target.width, fh = target.height;
        mips.forEach((m, i) => { const d = down.uniforms; d.tMap.value = from; d.uTexel.value.set(1 / fw, 1 / fh); d.uThreshold.value = i ? 0 : THREE.MathUtils.lerp(1.25, 0.8, look.night); pass(down, m); from = m.texture; fw = m.width; fh = m.height; });
        const auto = renderer.autoClear; renderer.autoClear = false;
        for (let i = LEVELS - 1; i > 0; i--) { up.uniforms.tMap.value = mips[i].texture; up.uniforms.uTexel.value.set(1 / mips[i].width, 1 / mips[i].height); up.uniforms.uGain.value = 0.85; pass(up, mips[i - 1]); }
        renderer.autoClear = auto;
        f.tBloom.value = mips[0].texture; f.uBloom.value = THREE.MathUtils.lerp(0.26, 0.42, look.night);
      }
      f.uExposure.value = look.exposure; f.uNight.value = look.night; f.uGolden.value = look.golden; f.uAspect.value = camera.aspect;
      pass(final, null);
    },
    dispose() { release(); },
  };
}

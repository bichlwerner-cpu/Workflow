/**
 * Alles, was über den Häusern schwebt:
 *  - Emailschilder in fester Bildschirmgröße (Angebot, Versteigerung, Anfrage, Baustelle, eigener Verkauf, beobachtet), bei Gedränge zusammengefasst
 *  - Fahnen auf den Dächern (Spieler groß und blau-weiß, Konkurrenten klein in ihrer Farbe), aus der Ferne vergrößert
 *  - Bezirksnamen in der Fernsicht
 *  - kurze Effekte: Konfetti, Münzen, Staub, Feuerwerk (burst)
 * Schilder und Namen liegen in `overlay` und werden nach der Bildnachbearbeitung gezeichnet, Fahnen und Funken in `group`.
 */
import * as THREE from 'three';
import { clamp, hash01 } from '../sim/rng.js';
import { DISTRICTS } from '../sim/constants.js';

const ENAMEL = '#1f4fa3', DEEP = '#163a7b', SUN = '#f4bd38', BRICK = '#b93a2b', INK = '#14203a', COPPER = '#1f7d66';
const SIGN_FONT = '"Sofia Sans Condensed Variable", "Sofia Sans Condensed", "Arial Narrow", sans-serif';
const CELL = 160, GRID = 5, MAX_SIGNS = 400, MAX_FLAGS = 400, MAX_SPARKS = 2600;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ── Schilderatlas ───────────────────────────────────────────────────────────
const LINES = { // 24er-Raster, nur Linien
  gavel: 'M13 4l7 7M10.5 6.5l7 7M11 13l-7 7M14.5 2.5l-5.500 5.500 7 7 5.500-5.500zM12 21h9', crane: 'M7 21V4M4 21h6M7 4l13 3H7M7 7L4 8M17 7v5M15.500 12h3v2.500h-3zM7 4l-3 4', key: 'M8 14a4 4 0 100-8 4 4 0 000 8zM11 12.500l9 9M17 18.500l2-2M14.500 16l2-2',
  hammer: 'M14 6l4 4M4 20l9-9M11 5l3-2 7 7-2 3-3-1-4-4z', people: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7', check: 'M5 12.500l4.500 4.500L19 7', star: 'M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.8z',
};
const CELLS = {};
function drawAtlas() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = CELL * GRID;
  const c = canvas.getContext('2d');
  let next = 0;
  const cell = (name, draw) => { const i = next++; CELLS[name] = i; c.save(); c.translate((i % GRID) * CELL, Math.floor(i / GRID) * CELL); draw(); c.restore(); };
  const shadow = (on) => { c.shadowColor = on ? 'rgba(10,20,50,.45)' : 'transparent'; c.shadowBlur = on ? 8 : 0; c.shadowOffsetY = on ? 4 : 0; };
  /** Emailplatte mit Spitze nach unten. */
  const plate = (fill, rim, { round = 20, x = 24, y = 12, w = 112, h = 104, tip = 18 } = {}) => {
    const body = (o) => { c.beginPath(); c.roundRect(x + o, y + o, w - o * 2, h - o * 2, Math.max(2, round - o)); };
    shadow(true); c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, round); c.moveTo(80 - tip, y + h - 1); c.lineTo(80, y + h + tip); c.lineTo(80 + tip, y + h - 1); c.fill(); shadow(false);
    c.lineWidth = 5; c.strokeStyle = rim; body(9); c.stroke();
    const shine = c.createLinearGradient(0, y, 0, y + h); shine.addColorStop(0, 'rgba(255,255,255,.22)'); shine.addColorStop(0.45, 'rgba(255,255,255,0)'); c.fillStyle = shine; body(0); c.fill();
  };
  const glyph = (name, color, { cx = 80, cy = 64, size = 66, width = 2.3 } = {}) => { c.save(); c.translate(cx - size / 2, cy - size / 2); c.scale(size / 24, size / 24); c.strokeStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(LINES[name])); c.restore(); };
  const text = (t, color, px, y, x = 80) => { c.font = `800 ${px}px ${SIGN_FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = color; c.fillText(t, x, y); };
  const disc = (fill, rim, r = 58) => { shadow(true); c.fillStyle = fill; c.beginPath(); c.arc(80, 80, r, 0, 7); c.fill(); shadow(false); c.lineWidth = 5; c.strokeStyle = rim; c.beginPath(); c.arc(80, 80, r - 9, 0, 7); c.stroke(); };
  const star = (x, y, r, fill) => { c.fillStyle = fill; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 - 1.5708, q = i % 2 ? r * 0.46 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fill(); };
  cell('listing', () => { plate(ENAMEL, '#fff'); text('€', '#fff', 88, 68); });
  cell('marked', () => { plate(ENAMEL, SUN); text('€', '#fff', 88, 68); shadow(true); star(126, 28, 27, '#fff'); shadow(false); star(126, 28, 21, SUN); }); // Angebot, das der Spieler beobachtet
  cell('watch', () => { disc(ENAMEL, '#fff', 56); star(80, 82, 36, SUN); });
  cell('auction', () => { plate(BRICK, '#fff'); glyph('gavel', '#fff'); });
  cell('attention', () => { plate(SUN, INK, { round: 50, x: 22, y: 8, w: 116, h: 110 }); glyph('people', INK, { width: 2.6 }); });
  cell('construction', () => { plate('#fff', ENAMEL); glyph('crane', DEEP, { cy: 58, size: 62 }); });
  cell('works', () => { plate('#fff', ENAMEL); glyph('hammer', DEEP, { cy: 58, size: 60 }); });
  cell('sale', () => { plate('#fff', COPPER); text('€', COPPER, 88, 68); });
  cell('select', () => { shadow(true); c.fillStyle = SUN; c.strokeStyle = '#fff'; c.lineWidth = 9; c.lineJoin = 'round'; c.beginPath(); c.moveTo(38, 66); c.lineTo(122, 66); c.lineTo(80, 124); c.closePath(); c.stroke(); shadow(false); c.fill(); });
  cell('buy', () => { disc(ENAMEL, '#fff'); glyph('key', '#fff', { cy: 80 }); });
  cell('sell', () => { disc(SUN, '#fff'); text('€', INK, 82, 84); });
  cell('done', () => { disc(COPPER, '#fff'); glyph('check', '#fff', { cy: 80, width: 3 }); });
  cell('raze', () => { disc(BRICK, '#fff'); glyph('hammer', '#fff', { cy: 80, width: 2.8 }); });
  cell('level', () => { disc(SUN, INK); glyph('star', INK, { cy: 78 }); });
  for (let n = 2; n <= 10; n++) cell(`n${n}`, () => { shadow(true); c.fillStyle = '#fff'; c.beginPath(); c.arc(80, 80, 60, 0, 7); c.fill(); shadow(false); text(n > 9 ? '9+' : String(n), DEEP, n > 9 ? 74 : 92, 86); });
  return finish(canvas);
}
function finish(canvas) { const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }

/** Instanzierte Vierecke in Bildschirmgröße. box: Mitte x/y und Größe in Pixeln, tint: Deckkraft, Fortschritt (−1 = keiner), Zelle. */
function createSigns(atlas) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const box = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SIGNS * 3), 3).setUsage(THREE.DynamicDrawUsage), info = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SIGNS * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('aBox', box); g.setAttribute('aInfo', info); g.instanceCount = 0;
  const m = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tMap: { value: atlas }, uView: { value: new THREE.Vector2(1, 1) } },
    vertexShader: `attribute vec3 aBox, aInfo; uniform vec2 uView; varying vec2 vUv, vQ; varying vec2 vInfo;
      void main(){ vQ = position.xy + 0.5; vInfo = aInfo.xy; float col = mod(aInfo.z, ${GRID}.0), row = floor(aInfo.z / ${GRID}.0); vUv = vec2((col + vQ.x) / ${GRID}.0, 1.0 - (row + 1.0 - vQ.y) / ${GRID}.0);
        vec2 p = aBox.xy + vec2(position.x, -position.y) * aBox.z; gl_Position = vec4(p.x / uView.x * 2.0 - 1.0, 1.0 - p.y / uView.y * 2.0, 0.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tMap; varying vec2 vUv, vQ; varying vec2 vInfo;
      void main(){ vec4 c = texture2D(tMap, vUv);
        if (vInfo.y >= 0.0) { vec2 q = (vQ - vec2(0.5, 0.375)) / vec2(0.225, 0.028); vec2 a = abs(q); float in1 = step(a.x, 1.0) * step(a.y, 1.0); c.rgb = mix(c.rgb, (q.x * 0.5 + 0.5) < vInfo.y ? vec3(0.905, 0.509, 0.04) : vec3(0.70, 0.78, 0.89), in1); }
        gl_FragColor = vec4(c.rgb, c.a * vInfo.x); if (gl_FragColor.a < 0.004) discard;
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 2;
  return { mesh, box, info, view: m.uniforms.uView.value, set(i, x, y, size, alpha, progress, cell) { box.setXYZ(i, x, y, size); info.setXYZ(i, alpha, progress, cell); }, flush(n) { g.instanceCount = n; box.needsUpdate = info.needsUpdate = true; mesh.visible = n > 0; } };
}

const FLAG_OWN = 2.35, FLAG_RIVAL = 1.35;
/** Höhe von Mast samt Tuch in Metern; aus der Ferne wächst die Fahne mit. */
const flagHeight = (own, dist) => (own ? FLAG_OWN : FLAG_RIVAL) * Math.max(0.55, Math.pow(dist / (own ? 170 : 210), 0.8)) * 3.15;
/** Wehende Fahnen auf Masten. */
function createFlags(env) {
  const cloth = new THREE.PlaneGeometry(1, 1, 10, 3); cloth.translate(0.5, 0, 0);
  const g = new THREE.InstancedBufferGeometry(); g.index = cloth.index; g.attributes.position = cloth.attributes.position;
  const at = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAGS * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(MAX_FLAGS * 4), 4);
  g.setAttribute('aAt', at); g.setAttribute('aTint', tint); g.instanceCount = 0;
  const pole = new THREE.InstancedBufferGeometry(), stick = new THREE.CylinderGeometry(0.5, 0.62, 1, 6); stick.translate(0, 0.5, 0);
  pole.index = stick.index; pole.attributes.position = stick.attributes.position; pole.setAttribute('aAt', at); pole.setAttribute('aTint', tint); pole.instanceCount = 0;
  // aAt.w = Grundgröße; aus der Ferne wächst die Fahne mit, damit sie lesbar bleibt
  const SCALE = 'float dist = distance(cameraPosition, aAt.xyz); float s = aAt.w * max(0.55, pow(dist / (aTint.w > 0.5 ? 170.0 : 210.0), 0.8));'; // gleiche Rechnung in flagHeight
  const uniforms = { uTime: env.uniforms.uTime, uNight: env.uniforms.uNight, uLight: { value: 1 } };
  const clothMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms,
    vertexShader: `attribute vec4 aAt, aTint; uniform float uTime; varying vec2 vQ; varying vec3 vC; varying float vShade, vOwn;
      void main(){ ${SCALE} vQ = position.xy; vC = aTint.rgb; vOwn = aTint.w; float ph = aAt.x * 0.31 + aAt.z * 0.17, x = position.x;
        float wave = sin(x * 5.5 - uTime * 5.2 + ph) * 0.13 * x + sin(x * 9.0 - uTime * 7.7 + ph * 2.0) * 0.045 * x; vShade = cos(x * 5.5 - uTime * 5.2 + ph) * 0.5 * x;
        float h = mix(0.62, 1.0, aTint.w); vec3 flat_ = vec3(x * 2.3, position.y * 1.25 * mix(1.0 - x * 0.72, 1.0, aTint.w), wave * 1.8) * h; flat_.y += 3.05 - 0.62 * h - 0.12 * x * x;
        float a = 0.55 + sin(uTime * 0.21 + ph) * 0.25, c = cos(a), sn = sin(a); vec3 w = aAt.xyz + vec3(flat_.x * c - flat_.z * sn, flat_.y, flat_.x * sn + flat_.z * c) * s; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `uniform float uNight, uLight; varying vec2 vQ; varying vec3 vC; varying float vShade, vOwn;
      void main(){ vec3 c = vC; if (vOwn > 0.5) { float band = step(abs(vQ.y), 0.15); vec2 q = vec2((vQ.x - 0.36) * 1.84, vQ.y); c = mix(c, vec3(0.96), band); float ring = step(length(q), 0.33), core = step(length(q), 0.24); c = mix(c, vec3(0.96), ring); c = mix(c, vC, core); }
        gl_FragColor = vec4(c * (1.0 + vShade * 0.42) * uLight, 1.0); }`,
  });
  const poleMat = new THREE.ShaderMaterial({ uniforms, vertexShader: `attribute vec4 aAt, aTint; varying float vN; void main(){ ${SCALE} vN = position.x; vec3 w = aAt.xyz + vec3(position.x * 0.1, position.y * 3.2 - 0.15, position.z * 0.1) * s; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`, fragmentShader: 'uniform float uLight; varying float vN; void main(){ gl_FragColor = vec4(vec3(0.80, 0.76, 0.68) * (0.75 + vN * 0.5) * uLight, 1.0); }' });
  const group = new THREE.Group(), a = new THREE.Mesh(g, clothMat), b = new THREE.Mesh(pole, poleMat); a.frustumCulled = b.frustumCulled = false; group.add(a, b);
  const color = new THREE.Color(); let shown = [];
  return {
    group, uniforms,
    /** Masten folgen dem Dach: foot(id) liefert die aktuelle Höhe (Bau, Abriss, Kran weg). */
    follow(foot) { let moved = false; shown.forEach((f, i) => { const y = foot(f.id); if (Math.abs(y - at.getY(i)) > 0.01) { at.setY(i, y); moved = true; } }); if (moved) at.needsUpdate = true; },
    fill(list) {
      list.length = Math.min(list.length, MAX_FLAGS); shown = list;
      list.forEach((f, i) => { color.set(f.color); at.setXYZW(i, f.pos.x, f.pos.y, f.pos.z, f.own ? FLAG_OWN : FLAG_RIVAL); tint.setXYZW(i, color.r, color.g, color.b, f.own ? 1 : 0); });
      g.instanceCount = pole.instanceCount = list.length; at.needsUpdate = tint.needsUpdate = true; group.visible = list.length > 0;
    },
  };
}

/** Funken, Konfetti, Münzen, Staub: Flugbahn vollständig im Vertexshader, Ringpuffer. */
function createSparks() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const attr = (n) => new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * n), n).setUsage(THREE.DynamicDrawUsage);
  const from = attr(4), vel = attr(4), tint = attr(4), form = attr(4); // from.w Startzeit, vel.w Luftwiderstand, tint.w Art, form: Größe, Lebensdauer, Schwerkraft, Drall
  g.setAttribute('aFrom', from); g.setAttribute('aVel', vel); g.setAttribute('aTint', tint); g.setAttribute('aForm', form); g.instanceCount = MAX_SPARKS;
  from.array.fill(-1e6);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uNow: { value: 0 }, uLight: { value: 1 } },
    vertexShader: `attribute vec4 aFrom, aVel, aTint, aForm; uniform float uNow; varying vec2 vQ; varying vec4 vC; varying float vK, vFlip;
      void main(){ float t = uNow - aFrom.w, k = t / aForm.y; vK = k; vQ = position.xy * 2.0; vC = aTint; vFlip = 1.0;
        if (t < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        float d = aVel.w; vec3 p = aFrom.xyz + aVel.xyz * (1.0 - exp(-d * t)) / d + vec3(0.0, -aForm.z * t * t * 0.5, 0.0);
        vec4 v = viewMatrix * vec4(p, 1.0); float far = max(1.0, -v.z / 260.0), size = aForm.x * far; vec2 q = position.xy;
        if (aTint.w < 0.5) { size *= 1.0 + k * 2.4; }
        else if (aTint.w < 2.5) { float a = aForm.w * t, s = sin(a * 0.7), c = cos(a * 0.7); vFlip = cos(a * 1.9); q.x *= aTint.w < 1.5 ? vFlip * 0.6 : vFlip; if (aTint.w < 1.5) q = mat2(c, s, -s, c) * q; }
        else { size *= 1.0 - k * 0.6; }
        v.xy += q * size; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `uniform float uLight; varying vec2 vQ; varying vec4 vC; varying float vK, vFlip;
      void main(){ float r = length(vQ), a; vec3 c = vC.rgb;
        if (vC.w < 0.5) { a = smoothstep(1.0, 0.0, r) * (1.0 - vK) * min(1.0, vK * 9.0) * 0.55; c *= uLight; }
        else if (vC.w < 1.5) { a = 1.0 - smoothstep(0.8, 1.0, vK); c *= (0.72 + 0.28 * vFlip) * mix(uLight, 1.0, 0.4); }
        else if (vC.w < 2.5) { if (r > 1.0) discard; a = 1.0 - smoothstep(0.85, 1.0, vK); c *= (r > 0.74 ? 0.72 : 1.0 + 0.5 * smoothstep(0.35, 0.0, abs(vQ.x + vQ.y * 0.6 - vFlip))) * mix(uLight, 1.0, 0.5); }
        else { float core = smoothstep(1.0, 0.0, r); a = core * core * (1.0 - vK * vK); c *= 1.0 + core * 2.6; gl_FragColor = vec4(c * a, a * 0.35); return; }
        if (a < 0.01) discard; gl_FragColor = vec4(c * a, a); }`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.visible = false; mesh.renderOrder = 40;
  let head = 0, until = 0; const color = new THREE.Color();
  return {
    mesh, uniforms: m.uniforms,
    add(p, v, { at = 0, drag = 1.2, color: hex = '#ffffff', kind = 0, size = 1, life = 1.5, gravity = 0, spin = 0, bright = 1 }) {
      const now = m.uniforms.uNow.value, i = head; head = (head + 1) % MAX_SPARKS; color.set(hex).multiplyScalar(bright);
      from.setXYZW(i, p.x, p.y, p.z, now + at); vel.setXYZW(i, v.x, v.y, v.z, drag); tint.setXYZW(i, color.r, color.g, color.b, kind); form.setXYZW(i, size, life, gravity, spin);
      until = Math.max(until, now + at + life);
    },
    flush() { for (const a of [from, vel, tint, form]) a.needsUpdate = true; mesh.visible = true; },
    update(dt) { m.uniforms.uNow.value += dt; if (mesh.visible && m.uniforms.uNow.value > until) mesh.visible = false; },
  };
}

/** Bezirksname als gesperrte Kapitalen mit dunklem Hof, wie auf einem Stadtplan. */
function createName(text) {
  const px = 60, canvas = document.createElement('canvas'), c = canvas.getContext('2d'), font = `700 ${px}px ${SIGN_FONT}`, label = text.toUpperCase();
  c.font = font; c.letterSpacing = '9px'; const w = Math.ceil(c.measureText(label).width) + 60, h = 104; canvas.width = w; canvas.height = h;
  c.font = font; c.letterSpacing = '9px'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  c.shadowColor = 'rgba(12,26,62,.85)'; c.shadowBlur = 16; c.strokeStyle = 'rgba(15,32,74,.9)'; c.lineWidth = 9; c.strokeText(label, 30, h / 2 + 3); c.shadowBlur = 0; c.fillStyle = '#fff'; c.fillText(label, 30, h / 2 + 3);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: finish(canvas), transparent: true, depthTest: false, depthWrite: false, toneMapped: false, sizeAttenuation: false, fog: false }));
  return { sprite, w, h };
}

const PRIORITY = { attention: 5, auction: 4, sale: 3, construction: 2, works: 1.5, marked: 1.1, listing: 1, watch: 0.5 };
const signOf = (v) => v.attention ? 'attention' : v.auction ? 'auction' : v.sale ? 'sale' : v.construction ? 'construction' : v.works && v.owner === 'player' ? 'works' : v.listed ? (v.watched ? 'marked' : 'listing') : v.watched && v.owner !== 'player' ? 'watch' : null;

/** ctx: { env, plan, camera }, topOf(id, out?) → THREE.Vector3 (Dachmitte), footOf(id) → Höhe, auf der ein Fahnenmast steht */
export async function createMarkers({ env, plan, camera }, topOf, footOf) {
  await document.fonts?.load(`700 60px ${SIGN_FONT}`).catch(() => {});
  const signs = createSigns(drawAtlas()), flags = createFlags(env), sparks = createSparks(), group = new THREE.Group(), overlay = new THREE.Scene(), items = new Map(), pops = [], hits = [];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  group.add(flags.group, sparks.mesh); overlay.add(signs.mesh);
  const dome = plan.blocks.find((b) => b.kind === 'cathedral')?.center ?? { x: 0, z: 0 };
  const names = Object.entries(DISTRICTS).map(([key, d]) => {
    // Name über die dichteste Ecke des Bezirks, denn die Donaulände liegt beiderseits der Altstadt
    const blocks = plan.blocks.filter((b) => b.district === key), around = (b) => blocks.filter((o) => Math.hypot(o.center.x - b.center.x, o.center.z - b.center.z) < 175), best = blocks.map(around).sort((a, b) => b.length - a.length)[0].map((b) => b.id);
    const list = plan.houses.filter((h) => best.includes(h.blockId)), n = list.length || 1, name = createName(d.name);
    return { ...name, pos: new THREE.Vector3(list.reduce((a, h) => a + h.center.x, 0) / n, list.reduce((a, h) => a + h.center.y, 0) / n + 26, list.reduce((a, h) => a + h.center.z, 0) / n) };
  });
  for (const n of names) { n.sprite.visible = false; overlay.add(n.sprite); }
  let view = { w: 1, h: 1 }, selected = null, hovered = null, clusterAge = 1, time = 0, all = new Map(), namesOn = false, namesShare = 0;
  const p = new THREE.Vector3(), v3 = new THREE.Vector3();
  /** Ankerpunkt eines Hauses samt Abstand für Schild oder Pfeil: über der Fahne, wo eine weht, sonst knapp über dem Dach. Jedes Bild neu, damit nichts in alter Höhe hängen bleibt. */
  const anchor = new THREE.Vector3(), above = (id, view, gap) => { topOf(id, anchor); if (view?.ownerColor) anchor.y = Math.max(anchor.y + gap, footOf(id) + flagHeight(view.owner === 'player', anchor.distanceTo(camera.position)) + 0.6); else anchor.y += gap; return anchor; };
  const project = (pos, lift) => { p.copy(pos); p.y += lift; const depth = -v3.copy(p).applyMatrix4(camera.matrixWorldInverse).z; p.project(camera); return { x: (p.x + 1) * 0.5 * view.w, y: (1 - p.y) * 0.5 * view.h, depth, front: depth > 1 }; };

  const rand = (a, b) => a + Math.random() * (b - a), ball = (r) => { v3.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(r); return v3; };
  const BURSTS = {
    raze(o, r, house) { // Staub quillt rund um den Grundriss hervor, dann sinkt eine Wolke über die Fläche
      const q = house?.corners ?? [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => ({ x: o.x + a * r, z: o.z + b * r })), high = Math.max(4, o.y - o.ground);
      for (let i = 0; i < 72; i++) { const e = i % 4, t = rand(0, 1), a = q[e], b = q[(e + 1) % 4], x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, l = Math.hypot(x - o.x, z - o.z) || 1, s = rand(4, 11); sparks.add({ x, y: o.ground + rand(0.5, 3), z }, { x: ((x - o.x) / l) * s, y: rand(1.5, 6), z: ((z - o.z) / l) * s }, { at: rand(0, 1), drag: 1.5, color: ['#cfc2ab', '#bdb09a', '#dcd2c0'][i % 3], kind: 0, size: rand(6, 11), life: rand(1.8, 3.2) }); }
      for (let i = 0; i < 40; i++) { const u = rand(0.1, 0.9), v = rand(0.1, 0.9), k = rand(0, 1), m = (a, b, t) => a + (b - a) * t, x = m(m(q[0].x, q[1].x, u), m(q[3].x, q[2].x, u), v), z = m(m(q[0].z, q[1].z, u), m(q[3].z, q[2].z, u), v); sparks.add({ x, y: o.ground + high * (1 - k) * 0.7 + 1.5, z }, { x: rand(-3, 3), y: rand(2, 6), z: rand(-3, 3) }, { at: 0.2 + k * 0.9, drag: 1.1, color: i % 2 ? '#c9bca6' : '#b3a792', kind: 0, size: rand(7, 13), life: rand(2, 3.4) }); }
      for (let i = 0; i < 40; i++) { const a = rand(0, 6.283), s = rand(3, 9); sparks.add({ x: o.x + Math.cos(a) * r * 0.7, y: o.ground + high * rand(0.2, 0.9), z: o.z + Math.sin(a) * r * 0.7 }, { x: Math.cos(a) * s, y: rand(1, 9), z: Math.sin(a) * s }, { at: rand(0.05, 0.6), drag: 0.6, color: ['#a1654d', '#8f8a80', '#c8b48e'][i % 3], kind: 1, size: rand(0.6, 1.3), life: rand(0.8, 1.5), gravity: 20, spin: rand(4, 12) }); }
    },
    buy(o, r) { for (let i = 0; i < 150; i++) { const a = rand(0, 6.283), s = rand(4, 15); sparks.add({ x: o.x + Math.cos(a) * r * 0.3, y: o.y + 1, z: o.z + Math.sin(a) * r * 0.3 }, { x: Math.cos(a) * s, y: rand(16, 34), z: Math.sin(a) * s }, { at: rand(0, 0.12), drag: 1.5, color: ['#2a63c8', '#ffffff', '#7fb0f5', '#ffffff', '#2a63c8', '#f4bd38'][i % 6], kind: 1, size: rand(0.9, 1.7), life: rand(2, 3.4), gravity: 5.5, spin: rand(4, 11) }); } },
    sell(o, r) { for (let i = 0; i < 70; i++) { const a = rand(0, 6.283), s = rand(2, 10); sparks.add({ x: o.x + Math.cos(a) * r * 0.2, y: o.y + 1, z: o.z + Math.sin(a) * r * 0.2 }, { x: Math.cos(a) * s, y: rand(18, 34), z: Math.sin(a) * s }, { at: rand(0, 0.35), drag: 0.7, color: i % 3 ? '#f7c13e' : '#ffe08a', kind: 2, size: rand(1.5, 2.3), life: rand(1.6, 2.4), gravity: 22, spin: rand(5, 10) }); } },
    done(o, r) {
      for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.283 + rand(-0.1, 0.1), s = rand(5, 12); sparks.add({ x: o.x + Math.cos(a) * r * 0.8, y: o.ground + 1.5, z: o.z + Math.sin(a) * r * 0.8 }, { x: Math.cos(a) * s, y: rand(1, 5), z: Math.sin(a) * s }, { at: rand(0, 0.15), drag: 1.7, color: '#d9cdb8', kind: 0, size: rand(5, 9), life: rand(1.4, 2.4) }); }
      for (let i = 0; i < 70; i++) { const a = rand(0, 6.283); sparks.add({ x: o.x + Math.cos(a) * r, y: rand(o.ground + 2, o.y + 4), z: o.z + Math.sin(a) * r }, { x: Math.cos(a) * 2, y: rand(2, 7), z: Math.sin(a) * 2 }, { at: rand(0.1, 1), drag: 1, color: i % 3 ? '#ffd97a' : '#ffffff', kind: 3, size: rand(1.1, 2.3), life: rand(0.6, 1.4), bright: 1.3 }); }
    },
    level() {
      const hues = ['#ffcf5a', '#6fa8ff', '#ffffff', '#ff7a5c', '#7be0b8'];
      for (let k = 0; k < 9; k++) {
        const at = k * 0.42 + rand(0, 0.2), x = dome.x + rand(-150, 150), z = dome.z + rand(-110, 90), y = rand(92, 150), up = 1.05;
        for (let i = 0; i < 16; i++) sparks.add({ x: x + rand(-0.4, 0.4), y: y * (0.25 + 0.75 * (i / 16)), z }, { x: 0, y: 6, z: 0 }, { at: at + up * Math.sqrt(i / 16) * 0.95, drag: 2, color: '#ffdca0', kind: 3, size: 2, life: 0.5, gravity: 8 });
        const a = hues[k % hues.length], b = hues[(k + 2) % hues.length];
        for (let i = 0; i < 150; i++) { const d = ball(i % 3 ? rand(44, 50) : rand(20, 27)); sparks.add({ x, y, z }, d, { at: at + up + rand(0, 0.03), drag: 1.9, color: i % 3 ? a : b, kind: 3, size: rand(2.6, 4), life: rand(1.5, 2.3), gravity: 7, bright: 1.6 }); }
      }
    },
  };

  /** Fasst Schilder zusammen, die einander verdecken würden: Das wichtigste bleibt und zählt die übrigen. */
  const cluster = (dist) => {
    const list = [...items.values()].filter((s) => s.on).sort((a, b) => (b.id === selected) - (a.id === selected) || PRIORITY[b.kind] - PRIORITY[a.kind] || (a.id < b.id ? -1 : 1)), kept = [], reach = dist > 330 ? 40 : 27;
    for (const s of list) {
      const host = s.id !== selected && kept.find((k) => Math.abs(k.sx - s.sx) < reach && Math.abs(k.sy - s.sy) < reach * (s.merged ? 1.15 : 1));
      s.merged = !!host; s.count = 1; if (!host) kept.push(s); else if (s.kind !== 'watch' || host.kind === 'watch') host.count++; // ein Stern zählt nicht als weiteres Geschäft
    }
  };

  return {
    group, overlay,
    /** views: vollständiger Zustand je Haus (Map id → worldView-Eintrag) */
    sync(views) {
      const cloth = [];
      for (const v of views.values()) {
        const kind = signOf(v), old = items.get(v.id);
        if (v.ownerColor) { const t = topOf(v.id); t.y = footOf(v.id); cloth.push({ id: v.id, pos: t, color: v.ownerColor, own: v.owner === 'player' }); }
        if (!kind) { if (old) old.gone = true; continue; }
        const progress = kind === 'construction' ? v.construction.progress : kind === 'works' ? v.works.progress : -1;
        if (old) Object.assign(old, { kind, progress, gone: false, view: v }); else items.set(v.id, { id: v.id, kind, progress, view: v, alpha: 0, count: 1, gone: false, merged: false, sx: 0, sy: 0, phase: hash01(v.id) * 6 });
      }
      for (const [id, s] of items) if (!views.has(id)) s.gone = true;
      flags.fill(cloth); clusterAge = 1; all = views;
    },
    clear() { items.clear(); pops.length = 0; flags.fill([]); signs.flush(0); },
    select(id) { selected = id; clusterAge = 1; },
    hover(id) { hovered = id; },
    /** Haus unter einem Schild (CSS-Pixel) oder null */
    pick(x, y) { for (let i = hits.length - 1; i >= 0; i--) { const h = hits[i]; if (Math.abs(x - h.x) < h.size * 0.36 && y > h.y - h.size * 0.44 && y < h.y + h.size * 0.44) return h.id; } return null; },
    burst(id, kind, houseTop, radius, house = null) {
      const at = houseTop ?? new THREE.Vector3(dome.x, 70, dome.z);
      if (!reduced.matches) { BURSTS[kind]({ x: at.x, y: at.y, z: at.z, ground: plan.heightAt(at.x, at.z) }, radius, house); sparks.flush(); }
      if (houseTop) pops.push({ kind, pos: at.clone(), t: 0 });
    },
    resize(w, h) { view = { w, h }; signs.view.set(w, h); },
    setQuality() {},
    /** dist = Entfernung der Kamera vom Blickpunkt, light = Helligkeit der Umgebung 0..1, show = Spielmodus */
    update(dt, dist, light, show) {
      time += dt; sparks.update(dt); flags.uniforms.uLight.value = light; sparks.uniforms.uLight.value = light; flags.follow(footOf);
      hits.length = 0;
      const draw = [], still = reduced.matches, zoom = 1 - smooth(300, 900, dist) * 0.34;
      for (const s of items.values()) { const q = project(above(s.id, s.view, 4), 0); s.sx = q.x; s.sy = q.y; s.depth = q.depth; s.on = q.front && q.x > -60 && q.y > -60 && q.x < view.w + 60 && q.y < view.h + 80; }
      if ((clusterAge += dt) > 0.3) { clusterAge = 0; cluster(dist); }
      const step = still ? 1 : 1 - Math.exp(-dt * 9);
      for (const [id, s] of items) {
        s.alpha += ((show && !s.gone && !s.merged ? 1 : 0) - s.alpha) * step;
        if (s.gone && s.alpha < 0.02) { items.delete(id); continue; }
        if (!s.on || s.alpha < 0.01) continue;
        const calm = s.kind === 'listing' || s.kind === 'marked' || s.kind === 'works', focus = id === selected || id === hovered;
        const size = (s.kind === 'attention' ? 62 : s.kind === 'watch' ? 32 : calm ? 50 : 57) * zoom * (focus ? 1.22 : 1) * (0.7 + 0.3 * s.alpha), hop = s.kind === 'attention' && !still ? Math.abs(Math.sin(time * 3 + s.phase)) * 7 : 0;
        draw.push({ id, x: s.sx, y: s.sy - size * 0.36 - hop, size, alpha: s.alpha * (calm && !focus ? 0.96 : 1), progress: s.progress, cell: CELLS[s.kind], depth: focus ? 0 : s.depth, count: s.count });
      }
      if (show && selected && plan.houseById[selected] && !items.get(selected)?.on) { const q = project(above(selected, all.get(selected), 2), 0); if (q.front) draw.push({ id: selected, x: q.x, y: q.y - 20 - (still ? 0 : Math.sin(time * 3.2) * 5), size: 46, alpha: 1, progress: -1, cell: CELLS.select, depth: 0, count: 1 }); }
      draw.sort((a, b) => b.depth - a.depth);
      let n = 0;
      for (const d of draw) {
        if (n > MAX_SIGNS - 12) break;
        signs.set(n++, d.x, d.y, d.size, d.alpha, d.progress, d.cell); hits.push(d);
        if (d.count > 1) signs.set(n++, d.x + d.size * 0.31, d.y - d.size * 0.36, d.size * 0.5, d.alpha, -1, CELLS[`n${Math.min(10, d.count)}`]);
      }
      for (let i = pops.length - 1; i >= 0; i--) {
        const o = pops[i]; o.t += dt; const k = o.t / 2.1; if (k >= 1) { pops.splice(i, 1); continue; }
        const q = project(o.pos, 6), grow = Math.min(1, o.t * 5), size = 92 * (grow * (1.7 - 0.7 * grow)); if (q.front) signs.set(n++, q.x, q.y - 30 - smooth(0, 1, k) * 90, size, 1 - smooth(0.7, 1, k), -1, CELLS[o.kind]);
      }
      signs.flush(n);
      // Bezirksnamen stehen ganz da oder gar nicht: Die Schwelle hat Spiel, das Ein- und Ausblenden läuft über die Zeit
      namesOn = show && dist > (namesOn ? 500 : 535); namesShare += ((namesOn ? 1 : 0) - namesShare) * (still ? 1 : 1 - Math.exp(-dt * 6)); if (Math.abs(namesShare - (namesOn ? 1 : 0)) < 0.01) namesShare = namesOn ? 1 : 0;
      const far = namesShare, unit = (2 * Math.tan((camera.fov * Math.PI) / 360)) / view.h; // Welteinheit je Pixel bei Abstand 1
      for (const o of names) { o.sprite.visible = far > 0.01; o.sprite.material.opacity = far * 0.96; const px = 30; o.sprite.scale.set((px * o.w / o.h) * unit * 1.35, px * unit * 1.35, 1); o.sprite.position.copy(o.pos); }
    },
  };
}

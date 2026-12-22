/**
 * Leben in der Stadt: Autos im Rechtsverkehr samt Vorfahrt an Kreuzungen, rote Straßenbahnen auf dem Ring, Schiffe und eine Fähre
 * auf der Donau, Menschen auf den Gehsteigen, Vögel, Rauch aus den Kaminen im Winter und ein Zug am Bahnhof.
 *
 * Autos, Bahnen und Schiffe bewegt die CPU (ein paar hundert Instanzen); Menschen, Vögel und Rauch bewegen sich vollständig im
 * Vertexshader. Straßenprofile und Ufer kommen aus der Vermessung der Umgebung (environment/layout.js).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng, clamp, lerp } from '../sim/rng.js';
import { createLayout, LIFT } from './environment/layout.js';
import { railRoute, DECK } from './environment/station.js';

const COUNTS = { low: { cars: 55, people: 160, birds: 24, smoke: 30 }, medium: { cars: 120, people: 420, birds: 44, smoke: 60 }, high: { cars: 180, people: 760, birds: 60, smoke: 90 } };
const CAR_COLORS = ['#d8d8d4', '#f1f0ec', '#22262c', '#4a5058', '#7d858d', '#8d2f2a', '#2f4f7d', '#35564a', '#b48a3a', '#5d3b33', '#a9b4bd', '#c65b3a'];
const COATS = ['#2f3b52', '#7c3b3b', '#c9a15a', '#4d6b57', '#d8d2c4', '#3a3a3e', '#8f5f7a', '#b5533c', '#54799c', '#6d5a47', '#e0b9a0', '#264a43'];
const DENSITY = { altstadt: 3.2, josefigrund: 1.9, bahnhof: 1.9, donaulaende: 1.6, suedfeld: 0.9, neustift: 0.35, gewerbepark: 0.45 };
const WARM = '#ffcf8a', GLASS = '#26323c';

// ── Baukasten ───────────────────────────────────────────────────────────────
const tone = new THREE.Color();
/** Einfarbiges Teil; glow 0..1 leuchtet nachts in warmem Licht. */
function piece(geometry, hex, glow = 0) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry, n = g.attributes.position.count, color = new Float32Array(n * 3), light = new Float32Array(n).fill(glow);
  g.deleteAttribute('uv'); tone.set(hex); for (let i = 0; i < n; i++) tone.toArray(color, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(light, 1));
  return g;
}
/** Quader über Grund; taper verjüngt die Oberseite in Länge (x) und Breite (z), shift verschiebt sie in x. */
function block(x, y, z, l, h, w, hex, { glow = 0, taper = [1, 1], shift = 0 } = {}) {
  const g = new THREE.BoxGeometry(l, h, w), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setXYZ(i, p.getX(i) * taper[0] + shift, p.getY(i), p.getZ(i) * taper[1]);
  g.translate(x, y + h / 2, z); g.computeVertexNormals();
  const out = piece(g, hex, glow), up = out.attributes.normal; if (glow) for (let i = 0; i < up.count; i++) if (Math.abs(up.getY(i)) > 0.8) out.attributes.aGlow.setX(i, 0); // Dächer leuchten nicht
  return out;
}
const wheel = (x, z, r = 0.33) => piece(new THREE.CylinderGeometry(r, r, 0.22, 8).rotateX(Math.PI / 2).translate(x, r, z), '#17181a');
const merge = (list) => mergeGeometries(list);

const carShape = () => merge([
  block(0, 0.28, 0, 4.2, 0.5, 1.74, '#ffffff', { taper: [0.985, 0.95] }), block(-0.18, 0.78, 0, 2.5, 0.52, 1.6, GLASS, { taper: [0.72, 0.84], shift: -0.06 }), block(-0.24, 1.29, 0, 1.74, 0.05, 1.33, '#ffffff'),
  wheel(1.3, 0.8), wheel(1.3, -0.8), wheel(-1.3, 0.8), wheel(-1.3, -0.8), block(2.06, 0.55, 0, 0.08, 0.14, 1.5, '#f4f2ea', { glow: 1 }), block(-2.06, 0.55, 0, 0.08, 0.14, 1.5, '#a02018'),
]);
const vanShape = () => merge([
  block(-0.45, 0.35, 0, 4.1, 1.75, 1.9, '#ffffff', { taper: [0.99, 0.95] }), block(2.1, 0.35, 0, 1.15, 0.75, 1.86, '#ffffff', { taper: [0.8, 0.96], shift: -0.1 }), block(1.86, 1.05, 0, 0.85, 0.85, 1.76, GLASS, { taper: [0.35, 0.92], shift: -0.26 }),
  wheel(1.75, 0.85, 0.38), wheel(1.75, -0.85, 0.38), wheel(-1.6, 0.85, 0.38), wheel(-1.6, -0.85, 0.38), block(2.66, 0.6, 0, 0.06, 0.16, 1.6, '#f4f2ea', { glow: 1 }), block(-2.5, 0.7, 0, 0.06, 0.3, 1.7, '#a02018'),
]);
/** Straßenbahnwagen, 9 m; head = Kopfform vorne (+x). */
const tramShape = (head) => merge([
  block(0, 0.32, 0, 8.7, 1.05, 2.4, '#b8241f'), block(0, 1.37, 0, 8.6, 0.16, 2.42, '#f3ead8'), block(0, 1.53, 0, 8.5, 0.95, 2.34, '#2b3842', { glow: 0.85 }), block(0, 2.48, 0, 8.6, 0.42, 2.4, '#f3ead8', { taper: [0.98, 0.8] }), block(0, 2.9, 0, 6.4, 0.24, 1.2, '#8f8d86'),
  ...[-3.1, -1.05, 1.05, 3.1].map((x) => block(x, 1.53, 0, 0.18, 0.95, 2.44, '#b8241f')), block(-2.6, 0.12, 0, 1.9, 0.4, 2.0, '#26282b'), block(2.6, 0.12, 0, 1.9, 0.4, 2.0, '#26282b'),
  ...(head ? [block(head * 4.5, 0.4, 0, 0.5, 1.0, 2.2, '#b8241f', { taper: [0.8, 0.94], shift: -0.05 * head }), block(head * 4.44, 1.4, 0, 0.45, 1.05, 2.1, '#26323c', { taper: [0.5, 0.9], shift: -0.1 * head, glow: 0.25 }), block(head * 4.76, 0.72, 0, 0.06, 0.2, 1.7, '#fff6df', { glow: 1.6 }), block(0, 3.14, 0, 1.1, 0.06, 1.5, '#3a3c3e'), block(0, 3.14, 0, 0.08, 1.0, 0.08, '#3a3c3e'), block(0, 4.12, 0, 0.12, 0.05, 1.5, '#3a3c3e')] : []),
]);
const hull = (l, w, h, hex, y = -0.5) => { // Rumpf mit spitzem Bug (+x)
  const s = new THREE.Shape(); s.moveTo(-l / 2, -w / 2); s.lineTo(l * 0.28, -w / 2); s.quadraticCurveTo(l * 0.44, -w * 0.4, l / 2, 0); s.quadraticCurveTo(l * 0.44, w * 0.4, l * 0.28, w / 2); s.lineTo(-l / 2, w / 2); s.closePath();
  return piece(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2).translate(0, y, 0), hex);
};
const cruiserShape = () => merge([hull(30, 6.2, 1.5, '#f6f4ee'), hull(30.1, 6.3, 0.35, '#1f4fa3', 0.45), block(-1.5, 1.0, 0, 21, 1.35, 5, '#2b3a46', { glow: 0.9 }), block(-1.5, 2.35, 0, 22, 0.16, 5.5, '#f6f4ee'), ...[-10, -6, -2, 2, 6].map((x) => block(x, 1.0, 0, 0.3, 1.35, 5.1, '#f6f4ee')), block(6.8, 2.5, 0, 2.6, 0.8, 3, '#33424d', { taper: [0.86, 0.94], glow: 0.35 }), block(6.7, 3.3, 0, 2.7, 0.1, 3.1, '#f6f4ee'), block(-5.5, 2.5, 0, 14, 0.06, 4.7, '#b08a5a'), ...[-1.5, 0, 1.5].flatMap((z) => [-10, -7.4, -4.8, -2.2].map((x) => block(x, 2.55, z, 1.7, 0.5, 0.45, '#1f4fa3'))), block(-12.6, 2.5, 0, 0.1, 1.3, 0.1, '#ddd'), block(-13.1, 3.2, 0, 1, 0.55, 0.05, '#c8322b')]);
const bargeShape = () => merge([hull(44, 7.4, 1.2, '#3d4a50'), hull(44.1, 7.5, 0.25, '#8d2f2a', 0.35), ...[['#b5533c', -7], ['#3f6f8f', -0.6], ['#c9a15a', 5.8], ['#4d6b57', 12.2]].flatMap(([c, x], i) => [block(x, 0.75, 1.35, 6, 1.9, 2.4, c), block(x, 0.75, -1.35, 6, 1.9, 2.4, i % 2 ? '#7d858d' : '#8d4a35')]), block(-17, 0.7, 0, 5, 2.1, 5, '#efeae0', { taper: [0.9, 0.94] }), block(-15.2, 1.9, 0, 1.6, 0.8, 4.6, '#2b3a46', { glow: 0.5 })]);
const ferryShape = () => merge([block(0, -0.4, 0, 16, 1.0, 7, '#4e5a5f'), block(0, 0.6, 0, 16.2, 0.18, 7.2, '#c8b48c'), block(9, 0.45, 0, 3, 0.14, 5, '#7d858d'), block(-9, 0.45, 0, 3, 0.14, 5, '#7d858d'), block(0, 0.75, 2.9, 5.5, 1.6, 1.3, '#f1ece0'), block(0, 1.35, 2.9, 5.1, 0.7, 1.36, '#2b3a46', { glow: 0.9 }), block(0, 2.35, 2.9, 5.9, 0.14, 1.7, '#1f7d66'), block(0, 0.75, -3.4, 15.6, 0.9, 0.12, '#f1ece0'), block(3, 0.75, -0.4, 4.1, 0.7, 1.75, '#c65b3a'), block(2.8, 1.4, -0.4, 2.2, 0.5, 1.5, GLASS), block(-3, 0.75, -0.6, 4.1, 0.7, 1.75, '#54799c'), block(-3.2, 1.4, -0.6, 2.2, 0.5, 1.5, GLASS)]);
const skiffShape = () => merge([hull(7, 2.3, 0.9, '#f4f1ea', -0.35), block(-0.6, 0.45, 0, 2.6, 0.7, 1.6, '#33424d', { taper: [0.6, 0.85], glow: 0.4 }), block(-2.4, 0.5, 0, 1.2, 0.25, 1.6, '#b98a4e')]);
/** Reisezugwagen, 19 m, passend zu den stehenden Zügen im Bahnhof; mit Führerstand (+x) oder ohne. */
const coachShape = (cab) => merge([
  block(0, 0.35, 0, 17.6, 0.55, 2.3, '#2b2f33'), block(0, 0.85, 0, 19, 2.55, 2.86, '#b8322a'), block(0, 1.15, 0, 19.02, 0.35, 2.9, '#f1ece0'), block(0, 1.85, 0, 17.4, 1, 2.9, GLASS, { glow: 0.85 }), ...[-6.8, -4.1, -1.4, 1.4, 4.1, 6.8].map((x) => block(x, 1.85, 0, 0.55, 1, 2.94, '#b8322a')), block(0, 3.4, 0, 18.7, 0.35, 2.4, '#c9cdd0', { taper: [0.99, 0.9] }),
  ...(cab ? [block(9.52, 1.9, 0, 0.06, 1, 2.3, GLASS, { glow: 0.2 }), block(9.54, 1.25, 0.85, 0.06, 0.2, 0.34, '#fff6df', { glow: 1.6 }), block(9.54, 1.25, -0.85, 0.06, 0.2, 0.34, '#fff6df', { glow: 1.6 })] : []),
]);

/** Fahrzeugmaterial: Vertexfarben, Instanzfarbe, nachts leuchtende Fenster (aGlow). */
function vehicleMaterial(env, params = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, ...params });
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = env.uniforms.uNight; s.uniforms.uWarm = { value: new THREE.Color(WARM) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; uniform vec3 uWarm; varying float vGlow;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uWarm * vGlow * uNight * 1.5;');
  };
  return m;
}
function instanced(geometry, material, count) {
  const m = new THREE.InstancedMesh(geometry, material, count); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = true;
  return m;
}

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), E = new THREE.Euler();
/** Setzt Instanz i: Lage, Fahrtrichtung (dx, dz), Steigung und Schaukeln. */
function pose(mesh, i, x, y, z, dx, dz, pitch = 0, roll = 0) { E.set(roll, Math.atan2(-dz, dx), pitch, 'YZX'); mesh.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E), ONE)); }

// ── Autos ───────────────────────────────────────────────────────────────────
/** Netz gerichteter Fahrspuren; jede Spur kennt ihre Folgespuren samt Abbiegekurve. */
function createLanes(layout) {
  const lanes = [], nodes = new Map(), nodeOf = (k) => { if (!nodes.has(k)) nodes.set(k, { out: [], owner: null }); return nodes.get(k); };
  const LANE = { alt: 1.25, villa: 1.4, lane: 1.3, street: 1.7, quay: 2.5, bridge: 2.4, ring: 4.4 }, SPEED = { alt: 5, villa: 7, lane: 8, street: 10.5, quay: 11, bridge: 11, ring: 10.5 }, WEIGHT = { alt: 0.35, villa: 0.4, lane: 1, street: 1.8, quay: 2.4, bridge: 3.2, ring: 2.6 };
  for (const s of layout.streets.values()) {
    if (s.kind === 'exit') continue;
    for (const forward of [true, false]) {
      const from = forward ? s.a : s.b, to = forward ? s.b : s.a, A = layout.node(...from), B = layout.node(...to), L = Math.hypot(B.x - A.x, B.z - A.z), d = { x: (B.x - A.x) / L, z: (B.z - A.z) / L };
      const off = s.tram ? Math.min(LANE.ring, s.road - 1) : LANE[s.type], sa = Math.max(6, layout.setback(s, !forward)), sb = Math.max(6, layout.setback(s, forward));
      const at = (t) => ({ x: A.x + d.x * t - d.z * off, z: A.z + d.z * t + d.x * off });
      const lane = { p0: at(sa), p1: at(L - sb), d, len: L - sa - sb, node: nodeOf(to.join()), cars: [], speed: SPEED[s.type], weight: WEIGHT[s.type], street: s };
      nodeOf(from.join()).out.push(lane); lanes.push(lane);
    }
  }
  for (const lane of lanes) lane.next = lane.node.out.filter((o) => o.street !== lane.street).map((o) => {
    const cross = lane.d.x * o.d.z - lane.d.z * o.d.x, a = lane.p1, b = o.p0;
    const t = Math.abs(cross) > 0.2 ? ((b.x - a.x) * o.d.z - (b.z - a.z) * o.d.x) / cross : Math.hypot(b.x - a.x, b.z - a.z) / 2, c = { x: a.x + lane.d.x * t, z: a.z + lane.d.z * t };
    return { lane: o, c, len: Math.hypot(c.x - a.x, c.z - a.z) * 0.55 + Math.hypot(b.x - c.x, b.z - c.z) * 0.55 + Math.hypot(b.x - a.x, b.z - a.z) * 0.45, speed: Math.abs(cross) > 0.2 ? 5 : 9.5, weight: o.weight * (Math.abs(cross) > 0.2 ? 0.55 : 1) };
  });
  return { lanes, nodes };
}

function createTraffic(layout, plan, env, rng) {
  const { lanes, nodes } = createLanes(layout), group = new THREE.Group(), MAX = COUNTS.high.cars, usable = lanes.filter((l) => l.len > 20);
  const material = vehicleMaterial(env), cars = instanced(carShape(), material, MAX), vans = instanced(vanShape(), material, MAX), list = [];
  const pick = (options) => { let x = Math.random() * options.reduce((a, o) => a + o.weight, 0); for (const o of options) if ((x -= o.weight) <= 0) return o; return options[0]; };
  // Scheinwerferkegel, Lampen und Schlagschatten hängen als flache Vierecke am Fahrzeug
  const quad = (pts, kind) => {
    const g = new THREE.BufferGeometry(), corner = [[0, 0], [1, 0], [1, 1], [0, 1]], order = [0, 1, 2, 0, 2, 3];
    g.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => pts[i]), 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(order.flatMap((i) => [...corner[i], kind]), 3));
    return g;
  };
  const lamps = mergeGeometries([quad([[2.2, 0.1, -0.7], [11, 0.1, -2.6], [11, 0.1, 2.6], [2.2, 0.1, 0.7]], 0), ...[-0.62, 0.62].flatMap((z) => [quad([[2.0, 0.95, z - 0.45], [2.45, 0.3, z - 0.45], [2.45, 0.3, z + 0.45], [2.0, 0.95, z + 0.45]], 1), quad([[-2.0, 0.95, z - 0.4], [-2.4, 0.35, z - 0.4], [-2.4, 0.35, z + 0.4], [-2.0, 0.95, z + 0.4]], 2)])]);
  const lampMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNight: env.uniforms.uNight },
    vertexShader: 'attribute vec3 aQ; varying vec3 vQ; void main(){ vQ = aQ; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uNight; varying vec3 vQ; void main(){ vec2 q = vQ.xy * 2.0 - 1.0; float a; vec3 c; if (vQ.z < 0.5) { a = (1.0 - vQ.x) * (1.0 - vQ.x) * (1.0 - q.y * q.y) * smoothstep(0.0, 0.12, vQ.x) * 0.55; c = vec3(1.0, 0.86, 0.62); } else { a = pow(max(0.0, 1.0 - dot(q, q)), 2.0) * 1.6; c = vQ.z < 1.5 ? vec3(1.0, 0.92, 0.75) : vec3(1.0, 0.13, 0.06); } gl_FragColor = vec4(c * a * uNight, 1.0); }',
  });
  const lights = new THREE.InstancedMesh(lamps, lampMaterial, MAX); lights.frustumCulled = false; lights.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 16), 16); lights.renderOrder = 6;
  const shadeMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uSunDir: env.uniforms.uSunDir, uNight: env.uniforms.uNight }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: 'uniform vec3 uSunDir; varying vec2 vQ; void main(){ vQ = position.xz * 2.0; vec4 w = instanceMatrix * vec4(position.x * 5.6, 0.07, position.z * 3.0, 1.0); w.xz -= uSunDir.xz / max(uSunDir.y, 0.3) * 0.5; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'uniform float uNight; varying vec2 vQ; void main(){ vec2 q = max(abs(vQ) - vec2(0.62, 0.4), 0.0) / vec2(0.38, 0.6); gl_FragColor = vec4(0.03, 0.04, 0.09, (1.0 - smoothstep(0.0, 1.0, length(q))) * 0.5 * (1.0 - uNight * 0.4)); }',
  });
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadeMaterial, MAX); shade.frustumCulled = false; shade.instanceMatrix = lights.instanceMatrix; shade.renderOrder = 5;
  group.add(cars, vans, shade, lights);
  for (let i = 0; i < MAX; i++) {
    const lane = pick(usable.filter((l) => !l.cars.length || l.cars.at(-1).s > 14)), first = lane.cars.at(-1), van = rng() < 0.14;
    const car = { lane, s: first ? first.s - 9 - rng() * 8 : lane.len * rng.range(0.4, 0.95), v: 0, top: rng.range(0.82, 1.12), van, turn: null, then: null, hold: 0 };
    if (car.s < 0) car.s = 0; car.then = pick(lane.next); lane.cars.push(car); list.push(car);
    tone.set(van ? rng.pick(['#f1f0ec', '#e3dccb', '#c9a227', '#3f6f8f']) : rng.pick(CAR_COLORS)); (van ? vans : cars).setColorAt(i, tone); (van ? cars : vans).setColorAt(i, tone);
  }
  const GAP = 6.6; let count = MAX;
  const step = (car, dt) => {
    const lane = car.lane; let limit = lane.speed * car.top, room = 1e3;
    if (car.turn) limit = car.turn.speed;
    else {
      const k = lane.cars.indexOf(car);
      if (k > 0) room = lane.cars[k - 1].s - car.s - GAP;
      else {
        const left = lane.len - car.s, node = lane.node;
        if (left < 16 && node.owner !== car) { const into = car.then.lane.cars.at(-1); if (!node.owner && !node.tram && (!into || into.s > 9)) node.owner = car; else room = left; }
        if (node.owner === car) limit = Math.min(limit, Math.sqrt(car.then.speed ** 2 + 2 * 3.2 * Math.max(0, left)));
      }
      limit = Math.min(limit, Math.sqrt(Math.max(0, 2 * 3.4 * room)));
    }
    car.v += clamp(limit - car.v, -8 * dt, 2.6 * dt); car.s += car.v * dt;
    if (!car.turn && car.s >= lane.len) {
      if (lane.node.owner !== car) { car.s = lane.len; car.v = 0; } else { lane.cars.splice(lane.cars.indexOf(car), 1); car.turn = car.then; car.from = lane; car.s -= lane.len; }
    } else if (car.turn && car.s >= car.turn.len) { car.s -= car.turn.len; car.lane = car.turn.lane; car.turn = null; car.lane.cars.push(car); car.then = pick(car.lane.next); if (car.from.node.owner === car) car.from.node.owner = null; }
  };
  const place = (car, i) => {
    let x, z, dx, dz;
    if (car.turn) { const t = clamp(car.s / car.turn.len, 0, 1), u = 1 - t, a = car.from.p1, c = car.turn.c, b = car.turn.lane.p0; x = a.x * u * u + 2 * c.x * u * t + b.x * t * t; z = a.z * u * u + 2 * c.z * u * t + b.z * t * t; dx = (c.x - a.x) * u + (b.x - c.x) * t; dz = (c.z - a.z) * u + (b.z - c.z) * t; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; } else { const { p0, d } = car.lane; x = p0.x + d.x * car.s; z = p0.z + d.z * car.s; dx = d.x; dz = d.z; }
    const y = plan.heightAt(x, z), rise = y > 0.05 ? Math.atan2(plan.heightAt(x + dx * 1.5, z + dz * 1.5) - plan.heightAt(x - dx * 1.5, z - dz * 1.5), 3) : 0;
    pose(car.van ? vans : cars, i, x, y, z, dx, dz, rise); (car.van ? cars : vans).instanceMatrix.array.fill(0, i * 16, i * 16 + 16); M.toArray(lights.instanceMatrix.array, i * 16);
  };
  return {
    group, nodes,
    /** Nimmt überzählige Autos aus dem Verkehr bzw. setzt sie auf freien Spuren wieder ein. */
    setCount(n) {
      count = n; for (const m of [cars, vans, lights, shade]) m.count = n;
      list.forEach((c, i) => {
        if (i >= n && !c.off) { const k = c.lane.cars.indexOf(c); if (k >= 0) c.lane.cars.splice(k, 1); for (const x of nodes.values()) if (x.owner === c) x.owner = null; c.turn = null; c.off = true; }
        else if (i < n && c.off) { const free = usable.filter((l) => !l.cars.length); if (!free.length) return; const lane = pick(free); Object.assign(c, { lane, s: lane.len / 2, v: 0, then: pick(lane.next), off: false }); lane.cars.push(c); }
      });
    },
    update(dt) {
      for (let i = 0; i < count; i++) if (!list[i].off) { step(list[i], dt); place(list[i], i); }
      for (const m of [cars, vans, lights]) m.instanceMatrix.needsUpdate = true;
      lights.visible = env.night > 0.03;
    },
  };
}

// ── Straßenbahn ─────────────────────────────────────────────────────────────
/** Geschlossener Linienzug mit Bogenlänge; at(s) → Lage und Richtung. */
function createTrack(points) {
  const at = [0]; for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; at.push(at[i] + Math.hypot(b.x - a.x, b.z - a.z)); }
  const length = at.at(-1);
  return { length, at(s, out) {
    s = ((s % length) + length) % length; let lo = 0, hi = points.length; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= s) lo = m; else hi = m; }
    const a = points[lo], b = points[(lo + 1) % points.length], l = at[lo + 1] - at[lo] || 1, t = (s - at[lo]) / l; out.x = a.x + (b.x - a.x) * t; out.z = a.z + (b.z - a.z) * t; out.dx = (b.x - a.x) / l; out.dz = (b.z - a.z) / l; return out;
  } };
}
/** Ringgleis: Mittellinie samt Eckbögen, um side Meter nach rechts versetzt; reverse fährt gegen den Uhrzeigersinn. */
function ringTrack(layout, side, reverse) {
  const { i0, i1, j0, j1 } = layout.plan.ring, ring = [];
  for (let i = i0; i < i1; i++) ring.push([i, j0]); for (let j = j0; j < j1; j++) ring.push([i1, j]); for (let i = i1; i > i0; i--) ring.push([i, j1]); for (let j = j1; j > j0; j--) ring.push([i0, j]);
  if (reverse) ring.reverse();
  const nodes = ring.map(([i, j]) => ({ i, j, ...layout.node(i, j) })), n = nodes.length, dir = nodes.map((a, k) => { const b = nodes[(k + 1) % n], l = Math.hypot(b.x - a.x, b.z - a.z); return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }; }), points = [], crossings = [];
  const put = (x, z, d) => points.push({ x: x - d.z * side, z: z + d.x * side });
  nodes.forEach((p, k) => {
    const d0 = dir[(k + n - 1) % n], d1 = dir[k], cos = d0.x * d1.x + d0.z * d1.z, cross = d0.x * d1.z - d0.z * d1.x;
    if (cos > 0.6) { const d = { x: d0.x + d1.x, z: d0.z + d1.z }, l = Math.hypot(d.x, d.z); put(p.x, p.z, { x: d.x / l, z: d.z / l }); }
    else { // Bogen wie im Pflaster: Tangentenlänge aus den Straßenprofilen
      const arms = layout.at(p.i, p.j).filter((s) => s?.tram), t = Math.min(...arms.map((s) => layout.setback(s, !(s.a[0] === p.i && s.a[1] === p.j)))), half = Math.acos(-cos) / 2, r = t * Math.tan(half), sgn = Math.sign(cross), ax = p.x - d0.x * t, az = p.z - d0.z * t, cx = ax - d0.z * r * sgn, cz = az + d0.x * r * sgn, turn = Math.PI - 2 * half;
      for (let i = 0; i <= 12; i++) { const a = (i / 12) * turn * sgn, c = Math.cos(a), s = Math.sin(a), vx = ax - cx, vz = az - cz; put(cx + vx * c - vz * s, cz + vx * s + vz * c, { x: d0.x * c - d0.z * s, z: d0.x * s + d0.z * c }); }
    }
    crossings.push(`${p.i},${p.j}`);
  });
  return { ...createTrack(points), nodes: nodes.map((p, k) => ({ x: p.x, z: p.z, key: crossings[k] })) };
}
function createTrams(layout, env, junctions) {
  const material = vehicleMaterial(env, { roughness: 0.35 }), group = new THREE.Group(), tracks = [ringTrack(layout, 1.615, false), ringTrack(layout, 1.615, true)];
  const trams = tracks.flatMap((track) => [0, 0.5].map((f) => ({ track, s: track.length * f + 60, v: 8, wait: 0, nextStop: 0, held: null }))), n = trams.length;
  const front = instanced(tramShape(1), material, n), mid = instanced(tramShape(0), material, n), rear = instanced(tramShape(-1), material, n), o = {};
  group.add(front, mid, rear);
  const STOPS = 6;
  for (const t of trams) t.nextStop = Math.ceil((t.s / t.track.length) * STOPS);
  return {
    group,
    update(dt) {
      trams.forEach((t, i) => {
        const stopAt = (t.nextStop / STOPS) * t.track.length - 24, left = stopAt - t.s;
        if (t.wait > 0) { t.wait -= dt; t.v = 0; } else if (t.held?.owner && t.gap > 7) t.v = Math.max(0, t.v - 5 * dt); // Auto räumt noch die Kreuzung
        else { const want = Math.min(8.5, Math.sqrt(Math.max(0.05, 2 * 1.1 * left))); t.v += clamp(want - t.v, -2 * dt, 1 * dt); if (left < 0.4) { t.wait = 4.5; t.nextStop++; } }
        t.s += t.v * dt;
        [[front, 9.4], [mid, 0], [rear, -9.4]].forEach(([mesh, off]) => { t.track.at(t.s + off, o); const a = o.x, b = o.z; t.track.at(t.s + off + 2, o); const fx = o.x, fz = o.z; t.track.at(t.s + off - 2, o); const l = Math.hypot(fx - o.x, fz - o.z) || 1; pose(mesh, i, (a + (fx + o.x) / 2) / 2, 0.02, (b + (fz + o.z) / 2) / 2, (fx - o.x) / l, (fz - o.z) / l); });
        // Kreuzung freihalten, solange die Garnitur in der Nähe ist
        t.track.at(t.s + 6, o); const near = t.track.nodes.find((p) => Math.hypot(p.x - o.x, p.z - o.z) < 27), node = near ? junctions.get(near.key) : null;
        t.track.at(t.s + 14, o); t.gap = near ? (near.x - o.x) * o.dx + (near.z - o.z) * o.dz : 0; // Meter von der Stirn bis zur Kreuzungsmitte
        if (t.held && t.held !== node) t.held.tram = (t.held.tram ?? 1) - 1; if (node && t.held !== node) node.tram = (node.tram ?? 0) + 1; t.held = node;
      });
      for (const m of [front, mid, rear]) m.instanceMatrix.needsUpdate = true;
    },
  };
}

// ── Eisenbahn ───────────────────────────────────────────────────────────────
/** Ab und zu kommt ein Regionalzug aus dem Umland, setzt sich an die Garnitur in der Halle und fährt nach einer Weile wieder hinaus. */
function createTrain(layout, env, rng) {
  const HOLD = 80.6, FAR = 1500, L = 19.5, SIDE = -2, material = vehicleMaterial(env, { roughness: 0.4 }), cabs = instanced(coachShape(true), material, 2), mids = instanced(coachShape(false), material, 2), group = new THREE.Group();
  const gate = layout.node(10, 2), route = railRoute(layout), edge = route.reduce((best, p) => (Math.hypot(p.x - gate.x, p.z - gate.z) < best.d ? { d: Math.hypot(p.x - gate.x, p.z - gate.z), s: p.s } : best), { d: Infinity, s: 0 }).s;
  const line = route.map((p, i) => { // gleiche Rampe wie der Bahndamm der Umgebung
    const a = route[Math.max(0, i - 1)], b = route[Math.min(route.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z);
    return { s: p.s, x: p.x - ((b.z - a.z) / l) * SIDE, z: p.z + ((b.x - a.x) / l) * SIDE, y: Math.max(1.1, DECK + 0.3 - Math.max(0, p.s - edge) * 0.028) + layout.land(p.x, p.z) + 0.05 };
  });
  const at = (s) => { let i = 1; while (i < line.length - 1 && line[i].s < s) i++; const a = line[i - 1], b = line[i], f = (s - a.s) / (b.s - a.s); return [lerp(a.x, b.x, f), lerp(a.y, b.y, f), lerp(a.z, b.z, f)]; };
  group.add(cabs, mids); let s = 420, v = 24, leaving = false, wait = 0;
  return {
    group,
    update(dt) {
      if (wait > 0) { wait -= dt; if (wait <= 0) leaving = !leaving; } else if (leaving) { v = Math.min(26, v + 0.7 * dt); s += v * dt; if (s > FAR) { wait = rng.range(35, 80); v = 26; } } else {
        v = Math.min(26, Math.sqrt(1.5 * Math.max(0.02, s - HOLD))); s -= v * dt; if (s < HOLD + 0.05) { wait = 22; v = 0; }
      }
      group.visible = s < FAR; if (!group.visible) return;
      for (let i = 0; i < 4; i++) { const a = at(s + i * L + 1.5), b = at(s + i * L + L - 2), k = i === 3 ? -1 : 1, d = Math.hypot(a[0] - b[0], a[2] - b[2]); pose(i % 3 ? mids : cabs, i % 3 ? i - 1 : i / 3, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (k * (a[0] - b[0])) / d, (k * (a[2] - b[2])) / d, (k * (a[1] - b[1])) / d); }
      cabs.instanceMatrix.needsUpdate = mids.instanceMatrix.needsUpdate = true;
    },
  };
}

// ── Donau ───────────────────────────────────────────────────────────────────
function createBoats(layout, plan, env) {
  const group = new THREE.Group(), material = vehicleMaterial(env, { roughness: 0.55 }), level = plan.river.level, time = env.uniforms.uTime, REACH = 1050;
  const fleet = [ // [Form, Fahrspur quer zur Flussmitte (m), Tempo, Start, Länge]
    [cruiserShape(), 7, 4.6, -160, 30], [bargeShape(), -8, 3.4, 420, 44], [bargeShape(), 8, 3.1, -760, 44], [skiffShape(), 13, 8.5, 60, 7], [skiffShape(), -14, 7.2, -330, 7], [cruiserShape(), -7, 4.2, 800, 30],
  ].map(([g, side, speed, x, len]) => ({ mesh: instanced(g, material, 1), side, speed, x, len }));
  const ferry = instanced(ferryShape(), material, 1), fx = (plan.nodes[6][5].x + plan.nodes[7][5].x) / 2;
  const wakeShape = new THREE.PlaneGeometry(1, 1, 1, 1).rotateX(-Math.PI / 2).translate(-0.5, 0, 0);
  const wake = new THREE.InstancedMesh(wakeShape, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { uTime: time, uNight: env.uniforms.uNight },
    vertexShader: 'varying vec2 vQ; varying vec3 vW; void main(){ vQ = vec2(-position.x, position.z * 2.0); vec4 w = instanceMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uNight; varying vec2 vQ; varying vec3 vW; float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      void main(){ float x = vQ.x, y = abs(vQ.y), arm = 0.16 + x * 0.78, line = smoothstep(0.17, 0.0, abs(y - arm)), churn = smoothstep(0.24, 0.0, y) * (1.0 - x) * 0.9;
        float a = (line * 0.75 + churn) * (1.0 - x) * (0.45 + 0.75 * n(vW.xz * 1.7 + uTime * 0.6)); gl_FragColor = vec4(vec3(0.94, 0.97, 1.0) * mix(1.0, 0.3, uNight), clamp(a, 0.0, 1.0) * 0.7); }`,
  }), fleet.length); wake.frustumCulled = false; wake.renderOrder = 4;
  group.add(...fleet.map((b) => b.mesh), ferry, wake);
  const middle = (x) => { const b = layout.banks(x); return (b.n + b.s) / 2; };
  let ferryT = 0;
  return {
    group,
    update(dt) {
      fleet.forEach((b, i) => {
        const dir = b.side > 0 ? 1 : -1; b.x += b.speed * dir * dt; if (Math.abs(b.x) > REACH) b.x = -REACH * dir;
        const slope = (middle(b.x + 12) - middle(b.x - 12)) / 24, l = Math.hypot(1, slope), dx = dir / l, dz = (slope * dir) / l, z = middle(b.x) + b.side, t = time.value + i * 1.7, small = b.len < 10 ? 1 : 0.35;
        pose(b.mesh, 0, b.x, level + Math.sin(t * 1.3) * 0.08 * small, z, dx, dz, Math.sin(t * 1.1) * 0.02 * small, Math.sin(t * 0.9) * 0.03 * small); b.mesh.instanceMatrix.needsUpdate = true;
        const fade = b.len * (b.len < 10 ? 3.2 : 1.5); E.set(0, Math.atan2(-dz, dx), 0); wake.setMatrixAt(i, M.compose(P.set(b.x + dx * b.len * 0.3, level + 0.12, z + dz * b.len * 0.3), Q.setFromEuler(E), new THREE.Vector3(fade, 1, b.len < 10 ? 7 : 17)));
      });
      wake.instanceMatrix.needsUpdate = true;
      ferryT = (ferryT + dt / 64) % 2; // übersetzen und kurz anlegen
      const k = clamp((ferryT % 1) * 1.35 - 0.17, 0, 1), e = k * k * (3 - 2 * k), across = ferryT < 1 ? e : 1 - e, b = layout.banks(fx), inset = plan.river.quayInset + 6.5;
      pose(ferry, 0, fx, level + Math.sin(time.value) * 0.05, lerp(b.n + inset, b.s - inset, across), 1, 0, 0, Math.sin(time.value * 0.8) * 0.012); ferry.instanceMatrix.needsUpdate = true;
    },
  };
}

// ── Menschen ────────────────────────────────────────────────────────────────
/** Fußgänger umrunden Häuserblöcke; Bewegung, Schritt und Regenschirm entstehen im Vertexshader. */
function createPeople(plan, env, rng) {
  const MAX = COUNTS.high.people, part = (g, hex, role) => { const p = piece(g, hex); p.setAttribute('aRole', new THREE.BufferAttribute(new Float32Array(p.attributes.position.count).fill(role), 1)); return p; };
  // Rolle: 0 Mantel (Instanzfarbe), 1 Haut/Haar, 2/3 Beine, 4 Schirm
  const body = mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.27, 0.82, 6).translate(0, 1.08, 0), '#ffffff', 0), part(new THREE.IcosahedronGeometry(0.145, 0).translate(0, 1.66, 0), '#e2b698', 1), part(new THREE.IcosahedronGeometry(0.15, 0).scale(1, 0.7, 1).translate(-0.02, 1.75, 0), '#4b3527', 1),
    part(new THREE.BoxGeometry(0.15, 0.72, 0.15).translate(0, 0.36, 0.1), '#2b2f3a', 2), part(new THREE.BoxGeometry(0.15, 0.72, 0.15).translate(0, 0.36, -0.1), '#2b2f3a', 3), part(new THREE.ConeGeometry(0.72, 0.34, 8, 1, true).translate(0, 2.2, 0), '#ffffff', 4),
  ]);
  const g = new THREE.InstancedBufferGeometry(); g.index = body.index; Object.assign(g.attributes, body.attributes);
  const quadA = new Float32Array(MAX * 4), quadB = new Float32Array(MAX * 4), tall = new Float32Array(MAX * 4), walk = new Float32Array(MAX * 4), coat = new Float32Array(MAX * 3);
  const places = plan.blocks.filter((b) => b.kind !== 'river'), weight = (b) => (b.kind === 'build' ? DENSITY[b.district] : 4.5), total = places.reduce((a, b) => a + weight(b), 0);
  for (let i = 0; i < MAX; i++) {
    let x = rng() * total, b = places[0]; for (const p of places) if ((x -= weight(p)) <= 0) { b = p; break; }
    const out = rng.range(0.7, 2.3), c = b.center, q = b.corners.map((p) => { const l = Math.hypot(p.x - c.x, p.z - c.z); return { x: p.x + ((p.x - c.x) / l) * out * 1.4, z: p.z + ((p.z - c.z) / l) * out * 1.4 }; });
    quadA.set([q[0].x, q[0].z, q[1].x, q[1].z], i * 4); quadB.set([q[2].x, q[2].z, q[3].x, q[3].z], i * 4); tall.set(q.map((p) => plan.heightAt(p.x, p.z) + LIFT), i * 4);
    walk.set([rng(), rng.range(1.0, 1.7) * (rng() < 0.5 ? -1 : 1), rng(), rng.range(0.9, 1.1)], i * 4); tone.set(rng.pick(COATS)).toArray(coat, i * 3);
  }
  for (const [name, a, n] of [['aQuadA', quadA, 4], ['aQuadB', quadB, 4], ['aTall', tall, 4], ['aWalk', walk, 4], ['aCoat', coat, 3]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, n));
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (s) => {
    s.uniforms.uTime = env.uniforms.uTime; s.uniforms.uRain = env.uniforms.uRain; s.uniforms.uNight = env.uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 aQuadA, aQuadB, aTall, aWalk; attribute vec3 aCoat; attribute float aRole; uniform float uTime, uRain, uNight;
      vec3 walkPos(out vec2 dir){ vec2 p0 = aQuadA.xy, p1 = aQuadA.zw, p2 = aQuadB.xy, p3 = aQuadB.zw; float a = distance(p0, p1), b = distance(p1, p2), c = distance(p2, p3), d = distance(p3, p0), L = a + b + c + d;
        float s = mod(aWalk.x * L + uTime * aWalk.y, L); vec2 f, t; float h0, h1, k; if (s < a) { f = p0; t = p1; k = s / a; h0 = aTall.x; h1 = aTall.y; } else if (s < a + b) { f = p1; t = p2; k = (s - a) / b; h0 = aTall.y; h1 = aTall.z; } else if (s < a + b + c) { f = p2; t = p3; k = (s - a - b) / c; h0 = aTall.z; h1 = aTall.w; } else { f = p3; t = p0; k = (s - a - b - c) / d; h0 = aTall.w; h1 = aTall.x; }
        dir = normalize(t - f) * sign(aWalk.y); vec2 p = mix(f, t, k); return vec3(p.x, mix(h0, h1, k), p.y); }`)
      .replace('#include <color_vertex>', '#include <color_vertex>\nif (aRole < 0.5) vColor.rgb = aCoat; else if (aRole > 3.5) vColor.rgb = aWalk.z < 0.6 ? vec3(0.03, 0.035, 0.05) : aCoat * 1.3;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec2 wd; vec3 at = walkPos(wd); objectNormal = vec3(objectNormal.x * wd.x - objectNormal.z * wd.y, objectNormal.y, objectNormal.x * wd.y + objectNormal.z * wd.x);')
      .replace('#include <begin_vertex>', `vec3 q = position; float step_ = uTime * abs(aWalk.y) * 4.6 + aWalk.x * 90.0;
        if (aRole > 1.5 && aRole < 3.5) q.x += (0.72 - q.y) * sin(step_ + (aRole > 2.5 ? 3.1416 : 0.0)) * 0.62; q.y += abs(cos(step_)) * 0.05;
        float shown = step(aWalk.z, 1.0 - uNight * 0.55 - uRain * 0.25); if (aRole > 3.5) q = mix(vec3(0.0, 1.7, 0.0), q, smoothstep(0.1, 0.4, uRain));
        q *= aWalk.w * shown * 1.12; vec3 transformed = at + vec3(q.x * wd.x - q.z * wd.y, q.y, q.x * wd.y + q.z * wd.x);`);
  };
  const mesh = new THREE.Mesh(g, material); mesh.frustumCulled = false; mesh.receiveShadow = true;
  return { group: mesh, setCount(n) { g.instanceCount = n; } };
}

// ── Vögel, Rauch ────────────────────────────────────────────────────────────
function createBirds(plan, env, rng) {
  const MAX = COUNTS.high.birds, g = new THREE.InstancedBufferGeometry(), dome = plan.blocks.find((b) => b.kind === 'cathedral')?.center ?? { x: 0, z: 0 }, river = (plan.river.north[5].z + plan.river.south[5].z) / 2;
  g.setAttribute('position', new THREE.Float32BufferAttribute([0.5, 0, 0, -0.35, 0, 0, -0.05, 0, 1.15, 0.5, 0, 0, -0.05, 0, -1.15, -0.35, 0, 0, 0.75, 0, 0, -0.75, 0, 0.13, -0.75, 0, -0.13], 3));
  const home = new Float32Array(MAX * 4), way = new Float32Array(MAX * 4);
  for (let i = 0; i < MAX; i++) { const gull = i % 3 === 0; home.set(gull ? [rng.range(-260, 260), rng.range(9, 24), river + rng.range(-14, 14), 1] : [dome.x + rng.range(-7, 7), rng.range(50, 66), dome.z + rng.range(-7, 7), 0], i * 4); way.set([rng.range(0, 6.28) * (gull ? 1 : 0.14), gull ? rng.range(24, 60) : 60 + rng.range(-9, 9), gull ? rng.range(0.16, 0.26) * (rng() < 0.5 ? 1 : -1) : 0.2, rng.range(0, 6.28)], i * 4); }
  g.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4)); g.setAttribute('aWay', new THREE.InstancedBufferAttribute(way, 4));
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { uTime: env.uniforms.uTime, uNight: env.uniforms.uNight }, vertexShader: `attribute vec4 aHome, aWay; uniform float uTime; varying float vGull, vUp;
      void main(){ float a = aWay.x + uTime * aWay.z, turn = sign(aWay.z); vec2 mid = aHome.xz + (1.0 - aHome.w) * vec2(sin(uTime * 0.05), cos(uTime * 0.037)) * 110.0; vec3 c = vec3(mid.x + cos(a) * aWay.y, aHome.y + sin(uTime * 0.31 + aWay.w) * 4.0, mid.y + sin(a) * aWay.y * 0.62);
        vec2 d = normalize(vec2(-sin(a), cos(a) * 0.62)) * turn; float beat = uTime * mix(11.0, 6.5, aHome.w) + aWay.w, glide = smoothstep(-0.2, 0.6, sin(uTime * 0.7 + aWay.w)); vec3 q = position * mix(0.5, 0.95, aHome.w); q.y += abs(position.z) * mix(sin(beat) * 0.6, 0.16, glide); vUp = q.y; vGull = aHome.w;
        gl_Position = projectionMatrix * viewMatrix * vec4(c + vec3(q.x * d.x - q.z * d.y, q.y, q.x * d.y + q.z * d.x), 1.0); }`,
    fragmentShader: 'varying float vGull, vUp; void main(){ gl_FragColor = vec4(mix(vec3(0.10, 0.105, 0.13), vec3(0.86, 0.88, 0.9), vGull) * (0.9 + vUp * 0.4), 1.0); }',
  }));
  mesh.frustumCulled = false;
  return { group: mesh, setCount(n) { g.instanceCount = n; }, update() { mesh.visible = env.night < 0.5 && env.uniforms.uRain.value < 0.5; } };
}
/** Rauchfahnen über Schornsteinen, nur in der kalten Zeit. */
function createSmoke(plan, env, topOf) {
  const PUFFS = 7, MAX = COUNTS.high.smoke * PUFFS, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const from = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); g.setAttribute('aFrom', from);
  const homes = plan.houses.filter((h) => !['plot', 'hall', 'office', 'modern', 'modernvilla'].includes(h.style)).sort((a, b) => a.seed - b.seed).slice(0, COUNTS.high.smoke);
  const uniforms = { uTime: env.uniforms.uTime, uNight: env.uniforms.uNight, uCold: { value: 0 } };
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms, vertexShader: `attribute vec4 aFrom; uniform float uTime; varying vec2 vQ; varying float vK; void main(){ float k = fract(aFrom.w + uTime * 0.075); vK = k; vQ = position.xy * 2.0; float r = fract(aFrom.w * 7.31);
      vec4 v = viewMatrix * vec4(aFrom.xyz + vec3(k * k * 9.0 + k * 3.0, k * 14.0 * (1.0 - k * 0.25), k * k * 3.5) + vec3(sin(k * 9.0 + r * 6.0), 0.0, cos(k * 7.0 + r * 6.0)) * k, 1.0); v.xy += position.xy * (1.2 + k * 6.5); gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'uniform float uNight, uCold; varying vec2 vQ; varying float vK; void main(){ float r = dot(vQ, vQ), a = max(0.0, 1.0 - r); a *= a * smoothstep(0.0, 0.12, vK) * (1.0 - vK) * 0.34 * uCold; if (a < 0.004) discard; gl_FragColor = vec4(mix(vec3(0.86, 0.87, 0.9), vec3(0.2, 0.23, 0.33), uNight), a); }',
  }));
  mesh.frustumCulled = false; mesh.renderOrder = 20;
  return {
    group: mesh, setCount(n) { g.instanceCount = Math.min(n, homes.length) * PUFFS; },
    /** Schornsteine sitzen nahe der Dachmitte. */
    place() { homes.forEach((h, i) => { const t = topOf(h.id), a = h.seed % 7, x = t.x + Math.cos(a) * 1.5, z = t.z + Math.sin(a) * 1.5; for (let k = 0; k < PUFFS; k++) from.setXYZW(i * PUFFS + k, x, t.y + 0.4, z, k / PUFFS + (h.seed % 101) / 101); }); from.needsUpdate = true; },
    update() { uniforms.uCold.value = clamp(Math.max(env.snow, env.uniforms.uAutumn.value * 0.55), 0, 1); mesh.visible = uniforms.uCold.value > 0.05; },
  };
}

/** ctx: { plan, env, quality }; topOf(id) → Dachmitte */
export function createLife({ plan, env, quality }, topOf) {
  const layout = createLayout(plan), rng = makeRng(plan.seed + 77), group = new THREE.Group();
  const traffic = createTraffic(layout, plan, env, rng), trams = createTrams(layout, env, traffic.nodes), train = createTrain(layout, env, rng), boats = createBoats(layout, plan, env), people = createPeople(plan, env, rng), birds = createBirds(plan, env, rng), smoke = createSmoke(plan, env, topOf);
  const parts = [traffic, trams, train, boats, people, birds, smoke];
  for (const p of parts) group.add(p.group);
  const api = {
    group,
    setQuality(q) { const c = COUNTS[q]; traffic.setCount(c.cars); people.setCount(c.people); birds.setCount(c.birds); smoke.setCount(c.smoke); },
    /** Dachhöhen haben sich geändert. */
    sync() { smoke.place(); },
    update(dt) { const t = Math.min(dt, 0.05); for (const p of parts) p.update?.(p === traffic || p === trams ? t : dt); },
  };
  api.setQuality(quality); smoke.place();
  return api;
}

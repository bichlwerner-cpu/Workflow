/**
 * Stadtkamera für Maus und Tastatur.
 *
 * Ziehen (links/rechts) greift den Boden, Mittelziehen oder Umschalt+Ziehen dreht, Rad zoomt zum Mauszeiger,
 * WASD/Pfeile schieben, Q/E drehen, +/− zoomen. Die Neigung folgt der Entfernung: nah flach, fern steil.
 * `goal` ist die gewünschte, `cur` die geglättete Kamerastellung; Flüge (fly) und die Menüfahrt schreiben beide direkt.
 * Verdecken Fenster einen Teil des Bildes (setInsets), rückt der Blickpunkt in die Mitte der freien Fläche: Das ganze Bild
 * wird dafür seitlich verschoben (setViewOffset), Entfernung und Blickwinkel bleiben, wie sie sind.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../sim/rng.js';

const DEG = Math.PI / 180, MIN_DIST = 46, MAX_DIST = 980, CLICK_PX = 5, CELL = 5, WALL_GAP = 7;
const PANEL_PX = 450; // Platz für die 430 px breiten Fenster, solange niemand die wirklich verdeckte Fläche gemeldet hat
const MIN_ROOM = 150; // Ist weniger frei, liegt das Fenster praktisch über dem ganzen Bild: dann zählt wieder die Bildmitte
const smooth = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const typing = (el) => el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable);
const KEYS = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

/** Neigung in Abhängigkeit von der Entfernung. */
const autoPitch = (dist) => lerp(25, 58, Math.pow(clamp(Math.log(dist / 60) / Math.log(MAX_DIST / 60), 0, 1), 1.35)) * DEG;

/**
 * Höhenraster der Stadt: hält die Kamera über Dächern und prüft freie Sicht auf ein Haus.
 * Umgebung (Dom, Bäume, Riesenrad …) wird einmal von oben als Höhenbild gerendert, Häuser kommen aus dem Stadtplan dazu.
 */
function createObstacles(plan, topOf) {
  const { minX, maxX, minZ, maxZ } = plan.bounds, nx = Math.ceil((maxX - minX) / CELL) + 1, nz = Math.ceil((maxZ - minZ) / CELL) + 1;
  const scene = new Float32Array(nx * nz), roofs = new Float32Array(nx * nz), wide = new Float32Array(nx * nz); // wide: um WALL_GAP verbreitert
  /** group muss schon in der Szene hängen; liest ein Höhenbild mit doppelter Rasterdichte. */
  const scan = (renderer, group) => {
    const w = nx * 2, h = nz * 2, target = new THREE.WebGLRenderTarget(w, h, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter }), px = new Uint8Array(w * h * 4), stage = new THREE.Scene(), home = group.parent;
    const eye = new THREE.OrthographicCamera(minX - CELL / 2, minX + (nx - 0.5) * CELL, -(minZ - CELL / 2), -(minZ + (nz - 0.5) * CELL), 1, 600); eye.position.y = 400; eye.rotation.x = -Math.PI / 2; eye.updateMatrixWorld();
    stage.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float vY; void main(){\n#include <begin_vertex>\n#include <project_vertex>\nvec4 w = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nw = instanceMatrix * w;\n#endif\nvY = (modelMatrix * w).y; }', fragmentShader: 'varying float vY; void main(){ float y = clamp(vY, 0.0, 127.0) * 2.0; gl_FragColor = vec4(floor(y) / 255.0, fract(y), 0.0, 1.0); }' });
    stage.add(group); renderer.setRenderTarget(target); renderer.clear(); renderer.render(stage, eye); renderer.readRenderTargetPixels(target, 0, 0, w, h, px); renderer.setRenderTarget(null); home?.add(group);
    scene.fill(0); for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) { const o = (r * w + c) * 4, at = (nz - 1 - (r >> 1)) * nx + (c >> 1); scene[at] = Math.max(scene[at], (px[o] + px[o + 1] / 255) / 2); }
    target.dispose(); stage.overrideMaterial.dispose();
  };
  const rebuild = () => {
    roofs.set(scene);
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { let m = 0; for (let b = Math.max(0, k - 1); b <= Math.min(nz - 1, k + 1); b++) for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) m = Math.max(m, scene[b * nx + a]); wide[k * nx + i] = m; }
    for (const h of plan.houses) {
      const q = h.corners, xs = q.map((p) => p.x), zs = q.map((p) => p.z), top = topOf(h);
      const edges = q.map((a, i) => { const b = q[(i + 1) % 4], l = Math.hypot(b.x - a.x, b.z - a.z); return [a.x, a.z, (b.z - a.z) / l, -(b.x - a.x) / l]; }); // Punkt und Außennormale
      for (let k = Math.max(0, Math.floor((Math.min(...zs) - WALL_GAP - minZ) / CELL)); k <= Math.min(nz - 1, Math.ceil((Math.max(...zs) + WALL_GAP - minZ) / CELL)); k++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - WALL_GAP - minX) / CELL)); i <= Math.min(nx - 1, Math.ceil((Math.max(...xs) + WALL_GAP - minX) / CELL)); i++) {
        const x = minX + i * CELL, z = minZ + k * CELL, at = k * nx + i, off = Math.max(...edges.map(([ax, az, ox, oz]) => (x - ax) * ox + (z - az) * oz));
        if (off < WALL_GAP) wide[at] = Math.max(wide[at], top); if (off < 0.5) roofs[at] = Math.max(roofs[at], top);
      }
    }
  };
  const sample = (grid, x, z) => {
    const fx = (x - minX) / CELL, fz = (z - minZ) / CELL, i = Math.floor(fx), k = Math.floor(fz), ground = plan.heightAt(x, z);
    if (i < 0 || k < 0 || i >= nx - 1 || k >= nz - 1) return ground;
    const a = fx - i, b = fz - k, at = k * nx + i;
    return Math.max(ground, lerp(lerp(grid[at], grid[at + 1], a), lerp(grid[at + nx], grid[at + nx + 1], a), b));
  };
  return {
    scan, rebuild, height: (x, z) => sample(wide, x, z),
    /** Steht auf dem Weg von (x, y, z) in Blickrichtung zur Kamera etwas im Weg? Die ersten skip Meter gehören zum Haus selbst. */
    blocks(x, y, z, yaw, pitch, dist, skip) { const sx = Math.sin(yaw) * Math.cos(pitch), sz = Math.cos(yaw) * Math.cos(pitch), sy = Math.sin(pitch), far = Math.min(dist, 110); for (let d = skip; d < far; d += 4.5) if (sample(roofs, x + sx * d, z + sz * d) > y + sy * d) return true; return false; },
  };
}

/**
 * hooks: { topOf(house) → Dachhöhe, onSelect(clientX, clientY), onHover(clientX, clientY | null), onSteer() sobald jemand selbst zugreift }
 */
export function createCamera(canvas, plan, hooks) {
  const camera = new THREE.PerspectiveCamera(34, 1, 2, 9000);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const obstacles = createObstacles(plan, hooks.topOf);
  const goal = { x: 0, z: 0, y: 6, dist: 420, yaw: 0.35, tilt: 0 }, cur = { ...goal }, target = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), hit = new THREE.Vector3(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const center = { x: (plan.bounds.minX + plan.bounds.maxX) / 2, z: (plan.bounds.minZ + plan.bounds.maxZ) / 2 };
  const half = { x: (plan.bounds.maxX - plan.bounds.minX) / 2, z: (plan.bounds.maxZ - plan.bounds.minZ) / 2 };
  let mode = 'menu', lift = 0, flight = null, drag = null, anchor = null, view = { w: 1, h: 1 }, menuTime = 0, pitch = 0.7;
  let insets = null, shown = null, after = null; // verdeckte Pixel; Ziel des letzten Flugs, solange niemand selbst steuert; Anschlussflug { wait, go }
  const shift = { x: 0, y: 0, gx: 0, gy: 0, still: false }; // Verschiebung des Blickpunkts aus der Bildmitte in Pixeln, geglättet und gewünscht; still: Stadt bleibt dabei stehen
  const held = new Set();

  /** Bodenpunkt unter dem Mauszeiger in Höhe y; null über dem Horizont. */
  const groundAt = (cx, cy, y) => {
    ray.setFromCamera(ndc.set((cx / view.w) * 2 - 1, 1 - (cy / view.h) * 2), camera);
    plane.constant = -y;
    if (ray.ray.direction.y > -0.06 || !ray.ray.intersectPlane(plane, hit)) return null;
    return hit.distanceTo(camera.position) < 3000 ? { x: hit.x, z: hit.z } : null;
  };
  const limit = (p) => {
    const t = clamp((p.dist - 260) / (MAX_DIST - 260), 0, 1), kx = half.x * lerp(1, 0.22, t), kz = half.z * lerp(1, 0.2, t);
    p.x = clamp(p.x, center.x - kx, center.x + kx); p.z = clamp(p.z, center.z - kz, center.z + kz);
    p.dist = clamp(p.dist, MIN_DIST, MAX_DIST);
  };
  /** Setzt die Kamera nach `cur`. */
  const place = () => {
    const ty = plan.heightAt(cur.x, cur.z) + cur.y;
    pitch = clamp(autoPitch(cur.dist) + cur.tilt + lift, 11 * DEG, 86 * DEG);
    target.set(cur.x, ty, cur.z);
    camera.position.set(cur.x + Math.sin(cur.yaw) * Math.cos(pitch) * cur.dist, ty + Math.sin(pitch) * cur.dist, cur.z + Math.cos(cur.yaw) * Math.cos(pitch) * cur.dist);
    const floor = obstacles.height(camera.position.x, camera.position.z) + 3;
    if (camera.position.y < floor) camera.position.y = floor;
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };
  /** Hebt die Neigung sanft, solange die Kamera zu nah über Dächern stünde. */
  const avoid = (dt) => {
    const base = autoPitch(cur.dist) + cur.tilt, ty = target.y;
    let need = 0;
    for (let k = 0; k < 8; k++) {
      const p = base + need, x = cur.x + Math.sin(cur.yaw) * Math.cos(p) * cur.dist, z = cur.z + Math.cos(cur.yaw) * Math.cos(p) * cur.dist;
      if (ty + Math.sin(p) * cur.dist >= obstacles.height(x, z) + 9 || p > 80 * DEG) break;
      need += 5 * DEG;
    }
    lift += (need - lift) * (1 - Math.exp(-dt * (need > lift ? 7 : 1.6)));
  };
  const stop = () => { shown = after = null; hooks.onSteer(); if (!flight) return; flight = null; Object.assign(goal, cur); };

  // ── Verdeckte Ränder ──
  const room = () => { const free = insets ? view.w - insets.left - insets.right : view.w - PANEL_PX * 2; return insets ? (free < MIN_ROOM ? view.w : free) : Math.max(420, free); };
  const tall = () => { const free = view.h - (insets?.top ?? 0) - (insets?.bottom ?? 0); return free < MIN_ROOM ? view.h : free; };
  /** Blickpunkt in die Mitte der freien Fläche; bei now ohne Übergang. */
  const recenter = (now = false, still = false) => {
    shift.still = still; shift.gx = insets && room() < view.w ? (insets.left - insets.right) / 2 : 0; shift.gy = insets && tall() < view.h ? (insets.top - insets.bottom) / 2 : 0;
    if (now) { shift.x = shift.gx; shift.y = shift.gy; frame(); }
  };
  const frame = () => {
    const on = Math.abs(shift.x) > 0.05 || Math.abs(shift.y) > 0.05;
    if (on) camera.setViewOffset(view.w, view.h, -shift.x, -shift.y, view.w, view.h); else if (camera.view?.enabled) camera.clearViewOffset();
  };
  const slide = (dt) => {
    if (Math.abs(shift.gx - shift.x) + Math.abs(shift.gy - shift.y) < 0.05) return;
    const e = reduced.matches ? 1 : 1 - Math.exp(-dt * 4.5), { x, y } = shift; shift.x += (shift.gx - x) * e; shift.y += (shift.gy - y) * e; if (Math.abs(shift.gx - shift.x) + Math.abs(shift.gy - shift.y) < 0.3) { shift.x = shift.gx; shift.y = shift.gy; }
    frame(); if (!shift.still) return;
    const unit = (2 * Math.tan((camera.fov * DEG) / 2) * cur.dist) / view.h, side = (shift.x - x) * unit, back = ((shift.y - y) * unit) / Math.sin(pitch), c = Math.cos(cur.yaw), s = Math.sin(cur.yaw); // Meter je Pixel am Blickpunkt
    for (const p of [cur, goal]) { p.x += c * side + s * back; p.z += -s * side + c * back; }
  };

  // ── Eingaben ──
  const cursor = (name) => { if (canvas.style.cursor !== name) canvas.style.cursor = name; };
  let over = false;
  const down = (e) => {
    if (mode !== 'play') return;
    stop(); anchor = null; canvas.setPointerCapture(e.pointerId);
    const orbit = e.button === 1 || e.shiftKey, y = plan.heightAt(cur.x, cur.z);
    drag = { id: e.pointerId, button: e.button, orbit, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false, planeY: y, grab: orbit ? null : groundAt(e.clientX, e.clientY, y), vx: 0, vz: 0, at: e.timeStamp };
    if (e.button === 1) e.preventDefault();
  };
  const move = (e) => {
    if (!drag) { if (mode === 'play') hooks.onHover(e.clientX, e.clientY); return; }
    if (e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < CLICK_PX) return;
    if (!drag.moved) { drag.moved = true; hooks.onHover(null); cursor(drag.orbit ? 'move' : 'grabbing'); }
    drag.x = e.clientX; drag.y = e.clientY;
    if (drag.orbit) { goal.yaw -= dx * 0.0052; goal.tilt = clamp(goal.tilt + dy * 0.0036, 12 * DEG - autoPitch(goal.dist), 84 * DEG - autoPitch(goal.dist)); return; }
    const p = groundAt(e.clientX, e.clientY, drag.planeY), x0 = cur.x, z0 = cur.z;
    if (drag.grab && p) { cur.x += drag.grab.x - p.x; cur.z += drag.grab.z - p.z; }
    else { const k = (cur.dist * 1.4) / view.h; cur.x -= (Math.cos(cur.yaw) * dx + Math.sin(cur.yaw) * dy) * k; cur.z -= (-Math.sin(cur.yaw) * dx + Math.cos(cur.yaw) * dy) * k; }
    const jump = Math.hypot(cur.x - x0, cur.z - z0), max = cur.dist * 0.6; // flache Blickwinkel am Horizont nicht überschießen lassen
    if (jump > max) { cur.x = x0 + ((cur.x - x0) * max) / jump; cur.z = z0 + ((cur.z - z0) * max) / jump; }
    limit(cur); place();
    if (!p || jump > max || cur.x === x0 || cur.z === z0) drag.grab = groundAt(e.clientX, e.clientY, drag.planeY);
    const dt = Math.max(1, e.timeStamp - drag.at) / 1000, f = Math.min(1, dt * 14); drag.at = e.timeStamp;
    drag.vx = lerp(drag.vx, (cur.x - x0) / dt, f); drag.vz = lerp(drag.vz, (cur.z - z0) / dt, f);
    goal.x = cur.x; goal.z = cur.z;
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; cursor('grab');
    if (!d.moved) { if (d.button === 0 && e.type === 'pointerup') hooks.onSelect(e.clientX, e.clientY); return; }
    if (!d.orbit && e.timeStamp - d.at < 90 && !reduced.matches) { const v = Math.hypot(d.vx, d.vz), k = Math.min(1, (cur.dist * 2.2) / (v || 1)) * 0.22; goal.x += d.vx * k; goal.z += d.vz * k; limit(goal); }
  };
  const zoomBy = (factor, cx, cy) => {
    stop();
    goal.dist = clamp(goal.dist * factor, MIN_DIST, MAX_DIST);
    const y = plan.heightAt(cur.x, cur.z), p = cx == null ? null : groundAt(cx, cy, y);
    if (p && Math.hypot(p.x - cur.x, p.z - cur.z) < cur.dist * 1.6) anchor = { cx, cy, y, x: p.x, z: p.z };
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', () => { if (!drag) hooks.onHover(null); });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault(); if (mode !== 'play') return;
    const px = clamp(e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), -260, 260);
    zoomBy(Math.exp(px * 0.0017), e.clientX, e.clientY);
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (mode !== 'play' || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (KEYS[e.code] || e.code === 'KeyQ' || e.code === 'KeyE') { held.add(e.code); stop(); anchor = null; } else if (e.key === '+') zoomBy(0.8); else if (e.key === '-') zoomBy(1.25);
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); if (drag) { drag = null; cursor('grab'); } });

  const keys = (dt) => {
    if (!held.size) return;
    if (typing(document.activeElement)) { held.clear(); return; }
    let x = 0, z = 0;
    for (const k of held) if (KEYS[k]) { x += KEYS[k][0]; z += KEYS[k][1]; }
    const v = (goal.dist * 0.75 + 60) * dt, c = Math.cos(goal.yaw), s = Math.sin(goal.yaw), len = Math.hypot(x, z) || 1;
    goal.x += ((c * x + s * z) / len) * v; goal.z += ((-s * x + c * z) / len) * v;
    goal.yaw += ((held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0)) * 1.5 * dt;
  };

  // ── Flüge ──
  const fly = (to, seconds) => {
    const from = { ...cur }, next = { ...goal, tilt: 0, y: 6, ...to };
    limit(next); next.yaw = from.yaw + wrap(next.yaw - from.yaw);
    const travel = Math.hypot(next.x - from.x, next.z - from.z);
    flight = { from, to: next, t: 0, dur: reduced.matches ? 0.01 : seconds ?? clamp(0.7 + travel / 520 + Math.abs(next.yaw - from.yaw) * 0.25, 0.8, 2.4), hop: Math.min(0.55, travel / 1400) };
    anchor = null; held.clear();
  };
  const advanceFlight = (dt) => {
    const f = flight; f.t = Math.min(1, f.t + dt / f.dur);
    const k = smooth(f.t);
    for (const key of ['x', 'z', 'y', 'yaw', 'tilt']) cur[key] = lerp(f.from[key], f.to[key], k);
    cur.dist = Math.exp(lerp(Math.log(f.from.dist), Math.log(f.to.dist), k)) * (1 + Math.sin(k * Math.PI) * f.hop);
    if (f.t >= 1) flight = null;
    Object.assign(goal, cur);
  };

  // ── Menüfahrt: ruhige Schleife über die schönsten Blicke ──
  const spot = (kind) => plan.blocks.find((b) => b.kind === kind)?.center ?? center;
  const dome = spot('cathedral'), station = spot('station'), midRiver = { x: (plan.river.north[5].x + plan.river.south[5].x) / 2, z: (plan.river.north[5].z + plan.river.south[5].z) / 2 };
  // [x, z, Entfernung, Drehung, Neigung in Grad]
  const tour = [
    [dome.x - 46, dome.z + 22, 340, 0.55, 13], [midRiver.x - 60, midRiver.z - 60, 260, 0.05, 11.5], [dome.x - 90, dome.z - 20, 300, -0.75, 15], [-190, -130, 360, -1.5, 17],
    [-40, -90, 460, -2.6, 18], [station.x - 60, station.z + 30, 330, -3.6, 17], [dome.x + 40, dome.z, 280, -4.75, 14],
  ];
  const LEG = 17; // Sekunden je Abschnitt
  const tourAt = (t) => {
    const n = tour.length, s = (t / LEG) % n, i = Math.floor(s), f = s - i, turn = -Math.PI * 2;
    const p = [-1, 0, 1, 2].map((o) => { const k = i + o, w = Math.floor(k / n), v = tour[((k % n) + n) % n]; return [v[0], v[1], v[2], v[3] + w * turn, v[4]]; });
    const cr = (a, b, c, d) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f * f * f);
    return [0, 1, 2, 3, 4].map((k) => cr(p[0][k], p[1][k], p[2][k], p[3][k]));
  };
  /** Links stehen Titel und Menü: Der Blickpunkt rückt deshalb in die rechte Bildhälfte. */
  const menuPose = () => { const [px, pz, dist, yaw, deg] = tourAt(menuTime), k = dist * 0.1 * camera.aspect, x = px - Math.cos(yaw) * k, z = pz + Math.sin(yaw) * k; Object.assign(cur, { x, z, dist, yaw, tilt: deg * DEG - autoPitch(dist), y: 10 }); Object.assign(goal, cur); };

  /** Entfernung, aus der ein Haus gut in die freie Fläche passt. */
  const distFor = (house, top) => {
    const h = Math.max(6, top - house.center.y), r = Math.hypot(house.width, house.depth, h) / 2, share = Math.min(1, room() / view.h, Math.max(0.3, (tall() - 190) / view.h));
    return clamp((r * 1.45) / (Math.tan((camera.fov * DEG) / 2) * share), 78, 330);
  };
  const SIDES = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1], TILTS = [0, 6, 12, 18], ACROSS = [0.15, 0.5, 0.85], UP = [0.15, 0.5];
  /** Unter allen Straßenfronten die Stellung mit freier Sicht und wenig Drehung: sechs Strahlen von der Fassade zur Kamera, jeder verdeckte zählt voll. */
  const viewOf = (house, h, dist) => {
    let best = Infinity, yaw = goal.yaw, tilt = 0;
    for (const e of house.frontEdges) {
      const a = house.corners[e], b = house.corners[(e + 1) % 4], front = Math.atan2((a.x + b.x) / 2 - house.center.x, (a.z + b.z) / 2 - house.center.z);
      for (const side of SIDES) for (const up of TILTS) {
        const y = front + side, p = autoPitch(dist) + up * DEG; let cost = Math.abs(wrap(y - goal.yaw)) * 0.4 + Math.abs(Math.abs(side) - 0.4) * 0.35 + up * 0.03;
        for (const u of ACROSS) for (const v of UP) if (cost < best && obstacles.blocks(lerp(a.x, b.x, u), house.center.y + h * v, lerp(a.z, b.z, u), y, p, dist, 3)) cost += 0.5;
        if (cost < best) { best = cost; yaw = y; tilt = up * DEG; }
      }
    }
    return { yaw, tilt };
  };
  /** Blick auf ein Haus: Fassade zur Kamera, Größe passend zur freien Fläche. calm: weiter weg und langsamer, für den Beginn einer Partie. */
  const focusHouse = (house, top, calm = false) => {
    const h = Math.max(6, top - house.center.y), dist = calm ? Math.max(190, distFor(house, top)) : distFor(house, top);
    recenter(); fly({ x: house.center.x, z: house.center.z, dist, ...viewOf(house, h, dist), y: h * 0.42 }, calm ? 3.4 : undefined); shown = { house, top, calm };
  };
  const focusDistrict = (key) => {
    const list = plan.houses.filter((h) => h.district === key); if (!list.length) return;
    const xs = list.map((h) => h.center.x), zs = list.map((h) => h.center.z), x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    recenter(); fly({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, dist: clamp(Math.max((x1 - x0) * 0.95, (z1 - z0) * 1.35) + 110, 240, 560) }); shown = {};
  };
  /** Entfernung nachziehen, wenn sich die freie Fläche ändert, während ein Haus gezeigt wird. */
  const refit = () => {
    if (!shown?.house || shown.calm) return;
    const dist = distFor(shown.house, shown.top); if (Math.abs(dist / (flight?.to.dist ?? goal.dist) - 1) < 0.03) return;
    if (!flight) goal.dist = dist; else if (flight.t < 0.12) flight.to.dist = dist; else fly({ ...flight.to, dist }, Math.max(0.7, (1 - flight.t) * flight.dur));
  };
  /**
   * Fenster gehen auf oder zu. Ein gerade gezeigtes Haus rückt in die Mitte der freien Fläche. Steuert jemand selbst, bleibt die Stadt stehen
   * und nur der Drehpunkt wandert, außer das neue Fenster deckt das gewählte Haus zu (picked = { house, top, clicked }): dann rückt es heraus.
   * clicked: Das Haus wurde gerade in der Stadt angeklickt. Dann muss seine Mitte frei liegen, auch wenn vorher nur das Dach ins Bild ragte.
   */
  const setInsets = ({ left = 0, right = 0, top = 0, bottom = 0 }, picked = null) => {
    const n = { left, right, top, bottom }, old = insets; for (const k in n) n[k] = Math.max(0, n[k] || 0);
    if (old && (shown || !picked?.clicked) && Object.keys(n).every((k) => Math.abs(n[k] - old[k]) < 1)) return;
    insets = n; if (mode !== 'play') return;
    if (shown) { recenter(); refit(); return; }
    let covered = false;
    if (picked) {
      const { center } = picked.house; hit.set(center.x, (center.y + picked.top) / 2, center.z).project(camera); const x = (hit.x + 1) * 0.5 * view.w, y = (1 - hit.y) * 0.5 * view.h;
      const free = (i, m) => x > i.left + m && x < view.w - i.right - m && y > i.top + (i.top && m) && y < view.h - i.bottom - (i.bottom && m); covered = hit.z < 1 && (picked.clicked || free(old ?? { left: 0, right: 0, top: 0, bottom: 0 }, 0)) && !free(n, 40);
    }
    recenter(false, !covered); if (covered) { fly({ x: picked.house.center.x, z: picked.house.center.z, dist: goal.dist, yaw: goal.yaw, tilt: goal.tilt, y: goal.y }); shown = {}; }
  };

  return {
    camera, target, cur, goal,
    get mode() { return mode; }, get dragging() { return !!drag?.moved; }, get flying() { return !!flight; }, get pitch() { return pitch; },
    /** home = { house, top }: Der Flug beginnt am Dom und endet nach einer kurzen Rast beim eigenen Haus. */
    setMode(to, home = null) {
      if (to === mode && to === 'play' && !home) return;
      mode = to; drag = null; anchor = null; after = shown = null; held.clear();
      if (to === 'menu') { flight = null; menuTime = 0; cursor('default'); shift.still = false; shift.gx = shift.gy = 0; }
      else { cursor('grab'); recenter(); fly({ x: dome.x - 6, z: dome.z + 22, dist: 300, yaw: -0.42, tilt: -5 * DEG }, 2.2); shown = {}; if (home) after = { wait: 0.7, go: () => focusHouse(home.house, home.top, true) }; }
    },
    hover(on) { over = on; if (!drag && mode === 'play') cursor(over ? 'pointer' : 'grab'); },
    focusHouse(house, top) { after = null; focusHouse(house, top); }, focusDistrict(key) { after = null; focusDistrict(key); }, setInsets, rebuildObstacles: obstacles.rebuild, scanObstacles: obstacles.scan,
    resize(w, h) {
      view = { w, h }; camera.aspect = w / h; camera.updateProjectionMatrix(); if (mode === 'play') { recenter(true); refit(); }
    },
    update(dt) {
      slide(dt);
      if (mode === 'menu') { if (!reduced.matches) menuTime += dt; menuPose(); }
      else if (flight) advanceFlight(dt);
      else {
        if (after && (after.wait -= dt) <= 0) { const { go } = after; after = null; go(); }
        keys(dt); limit(goal);
        const e = (k) => 1 - Math.exp(-dt * k);
        if (!drag?.moved || drag.orbit) { cur.x += (goal.x - cur.x) * e(9); cur.z += (goal.z - cur.z) * e(9); }
        cur.dist = Math.exp(lerp(Math.log(cur.dist), Math.log(goal.dist), e(8.5)));
        cur.yaw += (goal.yaw - cur.yaw) * e(13); cur.tilt += (goal.tilt - cur.tilt) * e(13);
        if (held.size || drag?.moved) goal.y += (6 - goal.y) * e(3);
        cur.y += (goal.y - cur.y) * e(6);
      }
      avoid(dt); place();
      if (anchor) { // Punkt unter dem Mauszeiger beim Zoomen festhalten
        const p = groundAt(anchor.cx, anchor.cy, anchor.y);
        if (p) { cur.x += anchor.x - p.x; cur.z += anchor.z - p.z; limit(cur); goal.x = cur.x; goal.z = cur.z; place(); }
        if (Math.abs(cur.dist / goal.dist - 1) < 0.002) anchor = null;
      }
    },
  };
}

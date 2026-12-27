/**
 * Die 3D-Stadt: baut alle Module zusammen, verteilt den Spielzustand, führt Uhrzeit, Bildgüte und Hauptschleife.
 * Schnittstelle siehe ARCHITEKTUR.md; flatmap.js erfüllt dieselbe in 2D.
 */
import * as THREE from 'three';
import { clamp, lerp } from '../sim/rng.js';
import { createEnv, sunTimes } from './env.js';
import { createSky } from './sky.js';
import { createCamera } from './camera.js';
import { createMarkers } from './markers.js';
import { createPost } from './post.js';
import { createBuildings } from './buildings.js';
import { createSurroundings } from './surroundings.js';
import { createLife } from './life.js';

const TIERS = ['low', 'medium', 'high'];
const MAX_RATIO = { low: 1, medium: 1.25, high: 2 }; // Obergrenze der Gerätepixel je CSS-Pixel
const DAY_SECONDS = 190, NIGHT_SECONDS = 44;          // ein ganzer Tag in knapp vier Minuten, Nächte kurz
const START_SUN = 0.27;                              // Sonnenhöhe zu Beginn: warmes Spätnachmittagslicht

/** Uhr für „auto“: phase 0..1 Tag (Dämmerung bis Dämmerung, die goldenen Stunden laufen langsamer), 1..2 Nacht. */
function hourOf(phase, month) {
  const { rise, set } = sunTimes(month), from = rise - 0.75, to = set + 0.75;
  if (phase < 1) return lerp(from, to, phase + Math.sin(phase * Math.PI * 2) * 0.1);
  return (to + (phase - 1) * (24 - to + from)) % 24;
}
/** Phase am Nachmittag, bei der die Sonne auf START_SUN steht. */
function startPhase(env, month) {
  let phase = 1; do env.set(hourOf(phase -= 0.01, month), month); while (env.sunHeight < START_SUN && phase > 0.5);
  return phase;
}

export class World {
  constructor(canvas, plan, { quality = 'auto' } = {}) {
    this.canvas = canvas; this.plan = plan; this.wish = quality; this.handlers = {}; this.views = new Map();
    this.mode = 'menu'; this.hovered = null; this.selected = null; this.clicked = null; this.pointer = null; this.daytime = 'auto'; this.phase = null; this.month = 4; this.running = false;
    this.tier = TIERS.includes(quality) ? quality : 'medium'; this.share = 1; this.w = 1; this.h = 1;
    this.meter = { since: 0, frames: 0, fps: 60, slow: 0, fast: 0, retries: 0, calls: 0, triangles: 0 };
  }
  on(type, fn) { (this.handlers[type] ??= []).push(fn); }
  emit(type, x) { for (const f of this.handlers[type] ?? []) f(x); }

  async build(step) {
    await step('Licht wird eingerichtet …', 0.12);
    const renderer = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    renderer.toneMapping = THREE.NoToneMapping; renderer.info.autoReset = false;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    const scene = this.scene = new THREE.Scene(), env = this.env = createEnv(), { plan } = this;
    this.cam = createCamera(this.canvas, plan, { topOf: (h) => this.top(h.id).y, onSelect: (x, y) => { this.clicked = this.pick(x, y); this.emit('select', this.clicked); }, onSteer: () => { this.clicked = null; }, onHover: (x, y) => { this.pointer = x == null ? null : [x, y]; this.pointerMoved = true; } });
    const ctx = this.ctx = { scene, plan, env, quality: this.tier, renderer, camera: this.cam.camera };
    this.sky = createSky(ctx);
    await step('Straßen und Donau werden angelegt …', 0.22);
    this.surroundings = await createSurroundings(ctx);
    await step('Häuser werden gebaut …', 0.45);
    this.buildings = await createBuildings(ctx);
    await step('Die Straßenbahn fährt los …', 0.7);
    this.life = createLife(ctx, (id) => { const t = this.top(id), v = this.views.get(id); if (v && (v.type === 'plot' || v.construction)) t.y = -500; return t; }); // kein Rauch über Baugruben
    this.markers = await createMarkers(ctx, (id, out) => this.top(id, out), (id) => this.buildings.foot(id));
    this.post = createPost(renderer);
    this.modules = [this.surroundings, this.buildings, this.life, this.markers, this.sky];
    for (const m of this.modules) scene.add(m.group);
    this.applyTier(this.tier); this.resize(); this.cam.scanObstacles(renderer, this.surroundings.group); this.cam.rebuildObstacles();
    await step('Farben werden gemischt …', 0.8);
    this.advance(0.016);
    renderer.setRenderTarget(this.post.target); // Programme hängen vom Ziel ab: für das Szenenbild übersetzen, nicht für die Leinwand
    if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, this.cam.camera); else renderer.compile(scene, this.cam.camera);
    renderer.setRenderTarget(null);
    await step('Probefahrt …', 0.9);
    this.update(0.016);
    if (this.wish === 'auto') this.applyTier(this.benchmark());
    this.meter.since = performance.now();
  }

  // ── Bildgüte ──
  /** Misst zwei Bilder samt Warten auf die Grafikkarte. */
  benchmark() {
    const gl = this.renderer.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    wait(); const t = performance.now(); this.update(0.016); this.update(0.016); wait();
    const ms = (performance.now() - t) / 2;
    return ms < 7 ? 'high' : ms < 22 ? 'medium' : 'low';
  }
  applyTier(tier) {
    const changed = tier !== this.ctx.quality; this.tier = this.ctx.quality = tier;
    this.sky.setQuality(tier); this.post.setQuality(tier);
    if (changed) for (const m of this.modules) if (m !== this.sky) m.setQuality?.(tier);
    this.sky.invalidateShadow();
    if (this.w > 1) this.resize();
  }
  setQuality(q) {
    this.wish = q; Object.assign(this.meter, { slow: 0, fast: 0, retries: 0 }); this.share = 1;
    this.applyTier(q === 'auto' ? this.benchmark() : q);
  }
  /** Regelt bei „auto“ zuerst die Auflösung, dann die Stufe; steigt nur vorsichtig wieder auf. */
  adapt() {
    const m = this.meter, now = performance.now(), span = (now - m.since) / 1000;
    m.frames++;
    if (span < 1) return;
    m.fps = m.frames / span; m.since = now; m.frames = 0;
    if (span > 1.6 && m.fps > 20) return; // Fenster war im Hintergrund
    if (this.wish !== 'auto' || document.hidden) return;
    m.slow = m.fps < 48 ? m.slow + 1 : 0; m.fast = m.fps > 57 ? m.fast + 1 : 0;
    if (m.slow >= 3) {
      m.slow = 0; m.retries++;
      if (this.share > 0.72) { this.share = Math.max(0.7, this.share - 0.15); this.resize(); }
      else if (this.tier !== 'low') { this.share = 0.85; this.applyTier(TIERS[TIERS.indexOf(this.tier) - 1]); }
      else if (this.share > 0.55) { this.share = 0.55; this.resize(); }
    } else if (m.fast >= 12 && m.retries < 3 && this.share < 1) { m.fast = 0; this.share = Math.min(1, this.share + 0.15); this.resize(); }
  }
  resize() {
    const w = this.w = this.canvas.clientWidth || innerWidth || 1, h = this.h = this.canvas.clientHeight || innerHeight || 1, ratio = this.ratio = Math.min(devicePixelRatio || 1, MAX_RATIO[this.tier]);
    this.renderer.setPixelRatio(ratio); this.renderer.setSize(w, h, false);
    this.post.resize(Math.round(w * ratio), Math.round(h * ratio), this.share);
    this.cam.resize(w, h); this.markers.resize(w, h);
  }

  // ── Spielzustand ──
  top(id, out) { return this.buildings.top(id, out); }
  sync(views, full = false) {
    if (full) { this.views.clear(); this.markers.clear(); }
    const before = this.views.size;
    for (const v of views) this.views.set(v.id, v);
    this.buildings.sync(views, full); this.markers.sync(this.views);
    if (full || !before) this.settle();
  }
  /** Gebautes hat sich verändert: Höhenraster der Kamera, Rauchfänge und Schatten nachziehen. */
  settle() { this.cam.rebuildObstacles(); this.life.sync(); this.sky.invalidateShadow(); }
  setProjects(list) {
    this.surroundings.setProjects(list);
    const key = list.map((p) => `${p.id}${p.stage}${Math.floor((p.progress ?? 0) * 4)}`).join(); if (key === this.projectKey) return;
    this.projectKey = key; this.sky.invalidateShadow(); this.cam.scanObstacles(this.renderer, this.surroundings.group); this.cam.rebuildObstacles();
  }
  setOverlay(o) { this.buildings.setOverlay(o); }
  select(id) { this.selected = id; this.markers.select(id); this.buildings.highlight(this.hovered, id); }
  focus(id) { const h = this.plan.houseById[id]; if (h) this.cam.focusHouse(h, this.top(id).y); }
  focusDistrict(key) { this.cam.focusDistrict(key); }
  /** Von Fenstern verdeckte Pixel an den Bildrändern: Der Blickpunkt rückt in die Mitte der freien Fläche. */
  setInsets(left = 0, right = 0, top = 0, bottom = 0) { const house = this.plan.houseById[this.selected]; this.cam.setInsets({ left, right, top, bottom }, house ? { house, top: this.top(house.id).y, clicked: this.clicked === house.id } : null); }
  /** homeId: eigenes Haus, zu dem der Eröffnungsflug nach dem Dom weiterzieht. */
  setMode(mode, homeId = null) {
    const house = mode === 'play' && homeId ? this.plan.houseById[homeId] : null;
    if (mode !== this.mode) this.phase = null; // jede Partie und das Menü beginnen im Abendlicht
    this.mode = mode; this.pointer = null; this.setHover(null); this.cam.setMode(mode, house ? { house, top: this.top(homeId).y } : null);
  }

  // ── Maus ──
  setHover(id) { if (id === this.hovered) return; this.hovered = id; this.markers.hover(id); this.buildings.highlight(id, this.selected); this.cam.hover(!!id); this.emit('hover', id); }
  pick(x, y) {
    if (this.mode !== 'play') return null;
    const sign = this.markers.pick(x, y); if (sign) return sign;
    this.raycaster ??= new THREE.Raycaster(); this.ndc ??= new THREE.Vector2();
    this.raycaster.setFromCamera(this.ndc.set((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam.camera);
    return this.buildings.pick(this.raycaster);
  }
  screenPosition(id) {
    const p = this.top(id).clone().project(this.cam.camera), x = (p.x + 1) * 0.5 * this.w, y = (1 - p.y) * 0.5 * this.h;
    return { x, y, visible: p.z < 1 && x > 0 && y > 0 && x < this.w && y < this.h };
  }

  // ── Umgebung ──
  setTime({ month, running }) { this.month = month; this.running = running; }
  setDaytime(mode) { this.daytime = mode; }
  clock(dt) {
    const m = ((this.month % 12) + 12) % 12, { rise, set } = sunTimes(m);
    // Beim Laden springt der Monat; Schnee und Laub gleiten dann in Sekunden statt schlagartig
    const gap = m - (this.shownMonth ?? m), turn = gap > 6 ? gap - 12 : gap < -6 ? gap + 12 : gap;
    this.shownMonth = Math.abs(turn) < 0.02 || this.shownMonth == null ? m : (this.shownMonth + turn * (1 - Math.exp(-dt * 4)) + 12) % 12;
    if (this.daytime === 'auto') {
      this.phase ??= startPhase(this.env, m);
      this.phase = (this.phase + (dt * (this.running ? 1 : 0.28)) / (this.phase < 1 ? DAY_SECONDS : NIGHT_SECONDS)) % 2;
      this.env.set(hourOf(this.phase, this.shownMonth), this.shownMonth);
    } else this.env.set({ day: 11, evening: set - 1.35, night: 23.5 }[this.daytime] ?? rise + 2, this.shownMonth);
    this.env.tick(dt);
  }
  burst(id, kind) { const h = id && this.plan.houseById[id]; this.markers.burst(id, kind, h ? this.top(id) : null, h ? Math.min(h.width, h.depth) / 2 : 10, h); }

  /** Alles außer dem Zeichnen: Uhr, Kamera, Licht, Bewegung, Schilder. */
  advance(dt) {
    const { cam, env } = this;
    this.clock(dt); cam.update(dt);
    this.look = this.sky.update(dt, { x: cam.cur.x, z: cam.cur.z, dist: cam.cur.dist, yaw: cam.cur.yaw, camera: cam.camera, px: this.ratio * this.share });
    for (const m of [this.surroundings, this.buildings, this.life]) m.update(dt);
    for (const id of this.buildings.razed()) this.burst(id, 'raze');
    if (this.buildings.settled()) this.settle();
    this.markers.update(dt, cam.cur.dist, clamp(1.02 - env.night * 0.45, 0, 1), this.mode === 'play');
  }
  update(dt) {
    const { cam, env, renderer } = this;
    this.adapt(); this.advance(dt);
    if (this.mode === 'play' && !cam.dragging && (this.pointerMoved || cam.flying)) { this.pointerMoved = false; this.setHover(this.pointer ? this.pick(...this.pointer) : null); }
    renderer.info.reset();
    this.post.render(this.scene, cam.camera, { exposure: this.look.exp, night: env.night, golden: env.golden, dist: cam.cur.dist });
    this.buildings.drawOutline(renderer, cam.camera, this.post.target.depthTexture);
    renderer.autoClear = false; renderer.render(this.markers.overlay, cam.camera); renderer.autoClear = true;
    this.meter.calls = renderer.info.render.calls; this.meter.triangles = renderer.info.render.triangles;
  }
  stats() { return { fps: Math.round(this.meter.fps), calls: this.meter.calls, triangles: this.meter.triangles, quality: this.tier, scale: this.share }; }
}

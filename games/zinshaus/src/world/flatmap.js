/** 2D-Ersatzkarte: gleiche Schnittstelle wie World. Für Geräte ohne WebGL und zum Entwickeln (?world=flat). */
import { hash01 } from '../sim/rng.js';
const FILL = { altstadt: '#e6c06a', josefigrund: '#d99b73', bahnhof: '#c08587', neustift: '#e9ddc4', donaulaende: '#a9c6d6', suedfeld: '#c6c5d8', gewerbepark: '#b8bec6' };
export class FlatMap {
  constructor(canvas, plan) { this.canvas = canvas; this.plan = plan; this.ctx = canvas.getContext('2d'); this.view = { x: 0, z: 0, k: 1.5 }; this.items = new Map(); this.handlers = {}; this.hovered = null; this.selected = null; this.overlay = null; this.mode = 'menu'; this.insets = [0, 0, 0, 0]; this.flight = null; this.shown = false; this.dirty = true; this.bind(); this.resize(); }
  on(type, fn) { (this.handlers[type] ??= []).push(fn); }
  emit(type, x) { for (const f of this.handlers[type] ?? []) f(x); }
  bind() {
    const c = this.canvas; let drag = null, moved = 0;
    c.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; moved = 0; this.flight = null; this.shown = false; c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => { if (drag) { moved += Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]); this.view.x -= (e.clientX - drag[0]) / this.view.k; this.view.z -= (e.clientY - drag[1]) / this.view.k; drag = [e.clientX, e.clientY]; this.dirty = true; } else { const id = this.pick(e.clientX, e.clientY); if (id !== this.hovered) { this.hovered = id; this.dirty = true; this.emit('hover', id); } } });
    c.addEventListener('pointerup', (e) => { if (moved < 5 && this.mode === 'play') this.emit('select', this.pick(e.clientX, e.clientY)); drag = null; });
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.flight = null; this.shown = false; this.view.k = Math.min(6, Math.max(0.8, this.view.k * Math.exp(-e.deltaY * 0.001))); this.dirty = true; }, { passive: false });
  }
  resize() { const r = Math.min(2, devicePixelRatio || 1); this.w = innerWidth; this.h = innerHeight; this.canvas.width = this.w * r; this.canvas.height = this.h * r; this.r = r; this.dirty = true; }
  /** Mitte der freien Fläche zwischen den Fenstern; deckt ein Fenster fast alles zu, zählt die Bildmitte. */
  middle() { const [l, r, t, b] = this.insets, free = (a, c, size) => (size - a - c < 150 ? size / 2 : (a + size - c) / 2); return [free(l, r, this.w), free(t, b, this.h)]; }
  /** Verdeckte Pixel wie in World. Die Karte bleibt stehen, außer das gerade gezeigte Haus soll in die Mitte. */
  setInsets(left = 0, right = 0, top = 0, bottom = 0) {
    const [x0, y0] = this.middle(); this.insets = [left, right, top, bottom].map((v) => Math.max(0, v || 0)); const [x1, y1] = this.middle();
    if (!this.shown) { this.view.x += (x1 - x0) / this.view.k; this.view.z += (y1 - y0) / this.view.k; } this.dirty = true;
  }
  toScreen(p) { const [mx, my] = this.middle(); return [(p.x - this.view.x) * this.view.k + mx, (p.z - this.view.z) * this.view.k + my]; }
  pick(cx, cy) { const [mx, my] = this.middle(), x = (cx - mx) / this.view.k + this.view.x, z = (cy - my) / this.view.k + this.view.z; for (const h of this.plan.houses) { const q = h.corners; let ok = true; for (let i = 0; i < 4 && ok; i++) { const a = q[i], b = q[(i + 1) % 4]; ok = (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x) >= 0; } if (ok) return h.id; } return null; }
  poly(q) { const c = this.ctx; c.beginPath(); q.forEach((p, i) => { const [x, y] = this.toScreen(p); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); }
  /** Eröffnungsflug: kurz über dem Dom, dann sanft zum eigenen Haus. */
  glide(dt) { const f = this.flight; f.t += dt; const t = Math.min(1, Math.max(0, (f.t - 0.8) / 1.8)), k = t * t * (3 - 2 * t); for (const key of ['x', 'z', 'k']) this.view[key] = f.from[key] + (f.to[key] - f.from[key]) * k; this.dirty = true; if (t >= 1) this.flight = null; }
  update(dt = 0.016) {
    if (this.flight) this.glide(dt); if (!this.dirty) return; this.dirty = false; const c = this.ctx; c.setTransform(this.r, 0, 0, this.r, 0, 0); c.fillStyle = '#cfdcb9'; c.fillRect(0, 0, this.w, this.h);
    for (const b of this.plan.blocks) { this.poly(b.corners); c.fillStyle = b.kind === 'river' ? '#6fa3c4' : b.kind === 'build' ? '#eceff2' : '#9cc387'; c.fill(); }
    for (const h of this.plan.houses) { const v = this.items.get(h.id), o = this.overlay?.values[h.id]; this.poly(h.corners); c.fillStyle = this.overlay ? (o == null ? '#e3e6ea' : `hsl(${215 - o * 175} 70% ${62 - o * 8}%)`) : v?.type === 'plot' ? '#d8d2c2' : FILL[h.district]; c.globalAlpha = 0.86 + hash01(h.id) * 0.14; c.fill(); c.globalAlpha = 1; c.lineWidth = h.id === this.selected ? 4 : h.id === this.hovered ? 3 : 1; c.strokeStyle = h.id === this.selected ? '#f4bd38' : v?.ownerColor ?? '#55607a'; if (v?.ownerColor && h.id !== this.selected) c.lineWidth = 3; c.stroke(); if (v?.listed || v?.auction) { const [x, y] = this.toScreen(h.center); c.fillStyle = v.auction ? '#b93a2b' : '#1f4fa3'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); } if (v?.watched && v.owner !== 'player') { const [x, y] = this.toScreen(h.center); c.fillStyle = '#f4bd38'; c.strokeStyle = '#163a7b'; c.lineWidth = 1; c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832 - 1.5708, r = i % 2 ? 3 : 7; c.lineTo(x + Math.cos(a) * r, y - (v.listed || v.auction ? 9 : 0) + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); } }
  }
  sync(list) { for (const x of list) this.items.set(x.id, x); this.dirty = true; }
  setProjects() {} setOverlay(o) { this.overlay = o; this.dirty = true; } select(id) { this.selected = id; this.dirty = true; }
  focus(id) { const h = this.plan.houseById[id]; if (h) { this.flight = null; this.shown = true; this.view.x = h.center.x; this.view.z = h.center.z; this.view.k = Math.max(this.view.k, 2.6); this.dirty = true; } }
  focusDistrict(key) { const l = this.plan.houses.filter((h) => h.district === key); this.flight = null; this.shown = true; this.view.x = l.reduce((a, h) => a + h.center.x, 0) / l.length; this.view.z = l.reduce((a, h) => a + h.center.z, 0) / l.length; this.dirty = true; }
  setMode(m, homeId = null) {
    this.mode = m; this.flight = null; this.shown = false; this.dirty = true; const h = m === 'play' && homeId ? this.plan.houseById[homeId] : null, dome = this.plan.blocks.find((b) => b.kind === 'cathedral')?.center;
    if (!h) return; if (dome) Object.assign(this.view, { x: dome.x, z: dome.z, k: 1.5 }); this.shown = true; this.flight = { t: 0, from: { ...this.view }, to: { x: h.center.x, z: h.center.z, k: 2.2 } };
  }
  setTime() {} setQuality() {} setDaytime() {} burst() {} stats() { return { fps: 60, calls: 0, triangles: 0 }; }
  screenPosition(id) { const [x, y] = this.toScreen(this.plan.houseById[id].center); return { x, y, visible: x > 0 && y > 0 && x < this.w && y < this.h }; }
}

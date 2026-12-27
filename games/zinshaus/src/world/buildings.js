/**
 * Die Häuser der Stadt. Jedes Haus wird aus Stadtplan und Zustand gezeichnet (architecture/), alle liegen in zwei Stapeln:
 * ein geschlossener und ein durchbrochener (Geländer, Zäune, Kräne). Umgebaut wird nur, was sich sichtbar verändert hat.
 */
import * as THREE from 'three';
import { clamp, lerp, hash01 } from '../sim/rng.js';
import { Geo, quadFrames, netHeight } from './architecture/geo.js';
import { createMaterials, STATE_TEXELS } from './architecture/material.js';
import { HouseBatch } from './architecture/batch.js';
import { Outline } from './architecture/outline.js';
import { House, findNeighbours } from './architecture/house.js';
import { baroque, gruenderzeit, jugendstil } from './architecture/altbau.js';
import { postwar, slab, modern, office, loft, hall, tower } from './architecture/neubau.js';
import { villa, modernvilla } from './architecture/villa.js';
import { plot, construction, constructionStage, works, worksStage, craneTop } from './architecture/sites.js';

const STYLES = { baroque, gruenderzeit, jugendstil, postwar, slab, modern, office, loft, hall, tower, villa, modernvilla };
const CRANES = 24, REBUILD_BUDGET = 7; // ms je Bild
/** Pixel je Meter, ab denen mittlere bzw. feine Details gezeichnet werden. */
const DETAIL = { high: [3.0, 8.5], medium: [5.0, 14], low: [11, 60] };

/** Zustand, solange noch keine Partie läuft (Titelbild). */
const initialView = (h) => ({ id: h.id, type: h.style === 'plot' ? 'plot' : 'house', style: h.style, floors: h.floors, condition: 42 + 55 * hash01(h.seed, 3), fresh: false, vacant: 0.12 * hash01(h.seed, 5), attic: false, solar: hash01(h.seed, 9) < 0.06, unitFloor: null, works: null, construction: null });
const shapeKey = (v) => (v.construction ? `c|${v.style}|${v.construction.floors}|${constructionStage(v).key}` : `${v.type === 'plot' ? 'plot' : v.style}|${v.floors}|${+!!v.attic}${+!!v.solar}|${worksStage(v)}${v.style === 'office' && v.fresh ? '|f' : ''}`);

export function createBuildings(ctx) {
  const { plan, env } = ctx, houses = plan.houses, n = houses.length, neighbours = findNeighbours(houses), index = new Map(houses.map((h, i) => [h.id, i]));
  const rows = n + CRANES, state = new THREE.DataTexture(new Float32Array(rows * STATE_TEXELS * 4), STATE_TEXELS, rows, THREE.RGBAFormat, THREE.FloatType), data = state.image.data;
  const mats = createMaterials(env, state), solid = new Geo(40000), cut = new Geo(4000), group = new THREE.Group(); group.name = 'häuser';
  const views = houses.map(initialView), keys = new Array(n), meta = new Array(n), cranes = new Map(), growing = new Map(), falling = new Map(), queue = new Set();
  const stretch = new Float32Array(n).fill(1), sunk = new Float32Array(n), fallen = [], reduced = matchMedia('(prefers-reduced-motion: reduce)'); // Höhenmaß und Absenkung je Haus, solange es wächst oder einstürzt
  let quality = DETAIL[ctx.quality] ? ctx.quality : 'high', overlay = 0, overlayTarget = 0, hover = -1, selected = -1, time = 0, changed = false;

  function draw(i) {
    const h = houses[i], v = views[i], H = new House(plan, h, v, neighbours.get(h.id), solid.reset(), cut.reset());
    if (v.construction) construction(H, (house) => (STYLES[v.style] ?? modern)(house)); else if (v.type === 'plot' || v.style === 'plot') plot(H); else { (STYLES[v.style] ?? modern)(H); if (v.works) works(H); }
    // H.top zählt Türmchen und Rauchfänge mit. Der Mast steht auf dem, was an seiner Stelle wirklich gebaut ist
    const made = [solid.finish(), cut.finish()], { x, z } = H.spot ?? { x: 0, z: 0 };
    keys[i] = shapeKey(v); meta[i] = { base: H.base, levels: H.levels, eave: H.eave, top: H.top, foot: H.foot ?? netHeight(made[0], x, z) ?? H.top, spot: H.spot, bare: v.type === 'plot' && !v.construction, crane: H.moving };
    return made;
  }
  const parts = houses.map((_, i) => draw(i)), jib = [new Geo(4000), new Geo(400)]; craneTop(...jib); const jibs = jib.map((g) => g.finish());
  const batches = [new HouseBatch(mats.solid, [...parts.map((p) => p[0]), ...Array(CRANES).fill(jibs[0])]), new HouseBatch(mats.cut, [...parts.map((p) => p[1]), ...Array(CRANES).fill(jibs[1])], mats.depth)];
  for (const b of batches) { houses.forEach((h, i) => b.place(i, h.center.x, meta[i].base, h.center.z)); for (let k = n; k < rows; k++) b.mesh.setVisibleAt(k, false); group.add(b.mesh); }
  const outline = new Outline(batches[0]); houses.forEach((_, i) => { writeRow(i); placeCrane(i); });

  function writeRow(i) {
    const v = views[i], m = meta[i], o = i * STATE_TEXELS * 4, was = data.slice(o, o + 12), sel = i === selected, band = sel && v.unitFloor != null && m.levels[v.unitFloor];
    data[o] = v.type === 'plot' || v.construction ? 0.9 : v.works?.progress > 0.75 ? Math.max(0.7, v.condition / 100) : v.condition / 100; data[o + 1] = v.fresh || v.construction ? 1 : 0; data[o + 2] = v.construction ? 1 : clamp(v.vacant ?? 0, 0, 1); data[o + 3] = 0;
    data[o + 5] = sel ? 1 : i === hover ? 0.5 : 0; data[o + 6] = band ? band.v : 0; data[o + 7] = band ? band.v + band.h : 0; data[o + 8] = m.base; data[o + 11] = hash01(houses[i].seed);
    const c = cranes.get(i); if (c) data.copyWithin(c.slot * STATE_TEXELS * 4, o, o + 12);
    for (let k = 0; k < 12; k++) if (was[k] !== data[o + k]) { state.needsUpdate = true; return; }
  }
  function placeCrane(i) {
    const m = meta[i].crane, c = cranes.get(i); if (!m) { if (c) { for (const b of batches) b.mesh.setVisibleAt(c.slot, false); cranes.delete(i); } return; }
    let slot = c?.slot; if (slot == null) { const used = new Set([...cranes.values()].map((x) => x.slot)); for (let k = n; k < rows; k++) if (!used.has(k)) { slot = k; break; } if (slot == null) return; }
    const h = houses[i]; cranes.set(i, { slot, x: h.center.x + m.x, y: meta[i].base + m.y, z: h.center.z + m.z, phase: hash01(h.seed, 4) * 6.28 }); for (const b of batches) b.mesh.setVisibleAt(slot, true); state.needsUpdate = true;
  }
  /** Setzt ein Haus an seinen Platz: s = Höhenmaß, down = Meter unter dem Erdgeschoß, shake = Zittern. */
  function put(i, s = 1, down = 0, shake = 0) { const { x, z } = houses[i].center; stretch[i] = s; sunk[i] = down; for (const b of batches) b.place(i, x + shake, meta[i].base - down, z - shake * 0.6, 0, s); }
  function rebuild(i, animate) {
    if (falling.has(i)) return; // der Einsturz läuft noch, danach wird ohnehin neu gebaut
    if (animate && !meta[i].bare && views[i].type === 'plot' && !views[i].construction && !reduced.matches) { growing.delete(i); falling.set(i, 0); fallen.push(houses[i].id); return; }
    changed = true; const before = meta[i].top, made = draw(i); batches.forEach((b, k) => b.replace(i, made[k])); placeCrane(i); writeRow(i);
    if (animate && views[i].construction && meta[i].top > before + 0.5) { const from = clamp(before / meta[i].top, 0.6, 0.98); growing.set(i, { t: 0, from }); put(i, from); } else { growing.delete(i); put(i); }
  }

  /** Detailstufe je Haus aus Entfernung, Blickwinkel und Bildhöhe. */
  const buffer = new THREE.Vector2();
  function detail(camera) {
    if (!camera) return; ctx.renderer?.getDrawingBufferSize(buffer); const [mid, fine] = DETAIL[quality], scale = ((buffer.y || 900) / 2) * camera.projectionMatrix.elements[5], p = camera.matrixWorld.elements;
    for (let i = 0; i < n; i++) { const h = houses[i], d = Math.max(4, Math.hypot(h.center.x - p[12], (h.center.y + meta[i].top * 0.5) - p[13], h.center.z - p[14]) - Math.max(h.width, h.depth) * 0.5), ppm = scale / d, l = ppm > fine ? 2 : ppm > mid ? 1 : 0; batches[0].level[i] = batches[1].level[i] = l; }
  }

  // ── Treffer ───────────────────────────────────────────────────────────────
  const planes = houses.map((h) => quadFrames(h.corners).map((F) => ({ nx: F.nx, nz: F.nz, d: F.nx * F.ox + F.nz * F.oz + 0.25 })));
  function pick(raycaster) {
    const { origin: o, direction: d } = raycaster.ray; let best = Infinity, hit = null;
    for (let i = 0; i < n; i++) {
      const m = meta[i], y0 = m.base - 1.5, y1 = m.base + Math.max(3, lerp(m.eave, m.top, 0.6)); let near = 0, far = best;
      const clip = (den, num) => { if (Math.abs(den) < 1e-9) { if (num < 0) far = -1; } else { const t = num / den; if (den > 0) far = Math.min(far, t); else near = Math.max(near, t); } }; // Halbraum den·t ≤ num
      clip(d.y, y1 - o.y); clip(-d.y, o.y - y0); for (const p of planes[i]) { clip(p.nx * d.x + p.nz * d.z, p.d - p.nx * o.x - p.nz * o.z); if (near > far) break; }
      if (near <= far && near < best) { best = near; hit = i; }
    }
    return hit == null ? null : houses[hit].id;
  }

  return {
    group,
    /** Zustand je Haus übernehmen. full: neuer Spielstand, alles sofort; sonst verteilt auf die nächsten Bilder. */
    sync(list, full = false) {
      for (const v of list) { const i = index.get(v.id); if (i == null) continue; views[i] = v; if (falling.has(i) && (full || shapeKey(v) === keys[i])) { falling.delete(i); put(i); } if (shapeKey(v) !== keys[i]) full ? rebuild(i, false) : queue.add(i); else { queue.delete(i); writeRow(i); } }
      if (full) { queue.clear(); fallen.length = 0; }
    },
    setOverlay(o) { overlayTarget = o ? 1 : 0; if (!o) return; for (let i = 0; i < n; i++) { const x = o.values[houses[i].id]; data[i * STATE_TEXELS * 4 + 4] = x == null ? -1 : clamp(x, 0, 1); } state.needsUpdate = true; },
    highlight(hoverId, selectedId) { const a = [hover, selected]; hover = index.get(hoverId) ?? -1; selected = index.get(selectedId) ?? -1; if (a[0] === hover && a[1] === selected) return; for (const i of new Set([...a, hover, selected])) if (i >= 0) writeRow(i); outline.set(hover, selected); },
    pick,
    /** Umriss um gewähltes und angezeigtes Haus; wird nach der Bildnachbearbeitung auf die Leinwand gezeichnet. depth: Tiefenbild der Szene. */
    drawOutline(renderer, camera, depth) { outline.draw(renderer, camera, depth); },
    /** Dachmitte, auch während ein Haus wächst oder einstürzt; out spart das Anlegen eines neuen Vektors. */
    top(id, out = new THREE.Vector3()) { const i = index.get(id); if (i == null) return null; const { center: c } = houses[i], { spot, base, top } = meta[i]; return out.set(c.x + (spot?.x ?? 0), base + top * stretch[i] - sunk[i], c.z + (spot?.z ?? 0)); },
    /** Höhe, auf der ein Mast steht: Dach, oberste Decke oder der blanke Grund. */
    foot(id) { const i = index.get(id); return meta[i].base + meta[i].foot * stretch[i] - sunk[i]; },
    /** Häuser, die seit der letzten Abfrage einzustürzen begonnen haben. */
    razed: () => fallen.splice(0),
    /** true, wenn seit der letzten Abfrage etwas umgebaut wurde und nichts mehr wartet. */
    settled() { if (!changed || queue.size || growing.size || falling.size) return false; changed = false; return true; },
    update(dt) {
      time += dt; const u = mats.uniforms, hr = env.hour ?? 16, ease = 1 - Math.exp(-dt * 7);
      u.uClock.value = hr; u.uPulse.value = 0.5 + 0.5 * Math.sin(time * 3.2); overlay += (overlayTarget - overlay) * ease; if (Math.abs(overlayTarget - overlay) < 0.004) overlay = overlayTarget; u.uOverlay.value = overlay;
      u.uLit.value = hr >= 16 ? lerp(0.78, 0.4, clamp((hr - 20.5) / 3.5, 0, 1)) : hr < 5 ? lerp(0.4, 0.1, clamp(hr / 2.5, 0, 1)) : lerp(0.1, 0.55, clamp((hr - 5) / 1.8, 0, 1));
      if (queue.size) { const t0 = performance.now(); for (const i of queue) { queue.delete(i); rebuild(i, true); if (performance.now() - t0 > REBUILD_BUDGET) break; } }
      for (const [i, was] of falling) { // knickt ein, sackt zusammen und verschwindet im Staub
        const t = Math.min(1, was + dt / 1.25), k = t * t * (1.6 - 0.6 * t); falling.set(i, t); put(i, lerp(1, 0.42, k), meta[i].top * 0.42 * k, Math.sin(time * 71) * 0.16 * (1 - t));
        if (t >= 1) { falling.delete(i); rebuild(i, false); }
      }
      for (const [i, a] of growing) { a.t = Math.min(1, a.t + dt / 0.9); put(i, lerp(a.from, 1, 1 - (1 - a.t) ** 3)); if (a.t >= 1) growing.delete(i); }
      for (const c of cranes.values()) for (const b of batches) b.place(c.slot, c.x, c.y, c.z, c.phase + Math.sin(time * 0.11 + c.phase) * 1.3);
      detail(ctx.camera);
    },
    setQuality(q) { quality = DETAIL[q] ? q : 'high'; },
  };
}

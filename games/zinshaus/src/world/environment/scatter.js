/**
 * Streuung: zeichnet tausende gleiche Dinge (Bäume, Autos, Laternen) sparsam. Die Welt ist in Felder geteilt; je Feld wird
 * entschieden, ob es im Bild ist und ob das feine oder das grobe Netz reicht. Nur bei Änderungen werden die Listen neu gefüllt.
 * Im Schattendurchgang gelten alle Instanzen, damit Bäume außerhalb des Bildes trotzdem Schatten hereinwerfen.
 */
import * as THREE from 'three';

const CELL = 72;

export function createScatter() {
  const kinds = [], cells = new Map(), group = new THREE.Group(), frustum = new THREE.Frustum(), view = new THREE.Matrix4(), o = new THREE.Object3D(), tint = new THREE.Color();
  const shown = new Set();
  let share = {}, lodScale = 1, dirty = true;
  group.name = 'streuung';
  const cellOf = (x, z) => { const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL), key = `${cx},${cz}`; if (!cells.has(key)) cells.set(key, { index: cells.size, sphere: new THREE.Sphere(new THREE.Vector3((cx + 0.5) * CELL, 0, (cz + 0.5) * CELL), 0), lo: 1e9, hi: -1e9, seen: true, dist: 0 }); return cells.get(key); };

  /** Füllt feines und grobes Netz einer Art nach dem Zustand der Felder. */
  function fill(kind) {
    const { near, far, parts, matrices, colors, lod, reach } = kind, part = share[kind.budget] ?? 1; let n = 0, f = 0, rest = 0; const later = [];
    const copy = (mesh, at, from, count) => { mesh.instanceMatrix.array.set(matrices.subarray(from * 16, (from + count) * 16), at * 16); mesh.instanceColor.array.set(colors.subarray(from * 3, (from + count) * 3), at * 3); };
    for (const [cell, start, total, tag] of parts) {
      if (tag && !shown.has(tag)) continue;
      const count = Math.ceil(total * part - 1e-6), fine = far && cell.dist < lod * lodScale;
      if (cell.seen && cell.dist < reach && fine) { copy(near, n, start, count); n += count; later.push([start, count]); } else if (cell.seen && cell.dist < reach) { copy(far ?? near, f, start, count); f += count; } else if (kind.shadow) later.push([start, count]);
    }
    const main = far ?? near; if (kind.shadow) { rest = f; for (const [start, count] of later) { copy(main, rest, start, count); rest += count; } }
    for (const m of [near, far]) if (m) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    if (far) near.count = n; main.count = f; main.userData.all = rest;
  }

  return {
    group,
    /** Marke für alles, was gerade vorgemerkt wird: markierte Dinge erscheinen erst mit `show(marke, true)`. */
    tag: '',
    show(tag, on) { if (shown.has(tag) !== on) { on ? shown.add(tag) : shown.delete(tag); dirty = true; } },
    isShown: (tag) => !tag || shown.has(tag),
    /**
     * @param {object} spec { name, near, far?, material, depth?, shadow, receive, lod: Meter bis zum groben Netz, reach: Sichtweite, budget: Schlüssel für setQuality }
     * @param {Array} list [x, y, z, Drehung, Größe, Streckung, r, g, b, Marke]
     */
    add(spec, list) {
      const byCell = new Map(); for (const i of list) { const c = cellOf(i[0], i[2]), key = `${c.index}|${i[9] ?? ''}`; c.lo = Math.min(c.lo, i[1]); c.hi = Math.max(c.hi, i[1] + 14); byCell.has(key) ? byCell.get(key).push(i) : byCell.set(key, [i]); }
      const matrices = new Float32Array(list.length * 16), colors = new Float32Array(list.length * 3), parts = []; let at = 0;
      for (const items of byCell.values()) { parts.push([cellOf(items[0][0], items[0][2]), at, items.length, items[0][9]]); for (const [x, y, z, ry, s, stretch, r, g, b] of items) { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, s * stretch, s); o.updateMatrix(); o.matrix.toArray(matrices, at * 16); colors.set([r, g, b], at * 3); at++; } }
      const make = (geometry) => { const m = new THREE.InstancedMesh(geometry, spec.material, list.length); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 3), 3).setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.receiveShadow = spec.receive ?? true; m.name = spec.name; if (spec.depth) m.customDepthMaterial = spec.depth; group.add(m); return m; };
      const kind = { shadow: false, reach: Infinity, lod: 0, ...spec, matrices, colors, parts, near: make(spec.near), far: spec.far ? make(spec.far) : null }, main = kind.far ?? kind.near;
      if (kind.shadow) { main.castShadow = true; let drawn = 0; main.onBeforeShadow = () => { drawn = main.count; main.count = main.userData.all; }; main.onAfterShadow = () => { main.count = drawn; }; }
      kinds.push(kind); dirty = true;
    },
    /** Anteil je Budget-Schlüssel und Faktor für die Reichweite der feinen Netze. */
    setQuality(parts, scale) { share = parts; lodScale = scale; dirty = true; },
    update(camera) {
      if (camera) {
        frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse.copy(camera.matrixWorld).invert()));
        for (const c of cells.values()) {
          if (!c.sphere.radius) { c.sphere.center.y = (c.lo + c.hi) / 2; c.sphere.radius = Math.hypot(CELL * 0.7072, (c.hi - c.lo) / 2) + 6; }
          const seen = frustum.intersectsSphere(c.sphere), d = Math.max(0, c.sphere.center.distanceTo(camera.position) - CELL * 0.5), step = Math.round(d / 24) * 24;
          if (seen !== c.seen || (seen && step !== c.dist)) { c.seen = seen; c.dist = step; dirty = true; }
        }
      }
      if (dirty) { dirty = false; kinds.forEach(fill); }
    },
  };
}

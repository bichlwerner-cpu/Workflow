/**
 * Boden der Stadt: ein einziges Netz aus Fahrbahnen, Kreuzungen, Randsteinen, Gehsteigen und allen Innenflächen.
 * Jede Fläche trägt eine Kennung (SURF) und Straßenkoordinaten; Muster und Markierungen zeichnet der Shader.
 */
import * as THREE from 'three';
import { rgb } from './kit.js';
import { SURF, FLAG } from './materials.js';
import { LIFT, mix, unit, sub, len, along, dist } from './layout.js';

export class Ground {
  constructor(heightAt) { this.h = heightAt; this.pos = []; this.nor = []; this.col = []; this.surf = []; this.lane = []; this.idx = []; this.set('#888888', SURF.junction); }
  set(hex, surf, flags = 0) { this.c = rgb(hex); this.s = surf; this.f = flags; return this; }
  vert(x, z, lift, a = 0, b = 0, c = 0, d = 0, shade = 1) {
    const h = this.h, y = h(x, z), e = 1.5, gx = (h(x - e, z) - h(x + e, z)) / (2 * e), gz = (h(x, z - e) - h(x, z + e)) / (2 * e), l = Math.hypot(gx, 1, gz);
    this.pos.push(x, y + lift, z); this.nor.push(gx / l, 1 / l, gz / l); this.col.push(this.c[0] * shade, this.c[1] * shade, this.c[2] * shade); this.surf.push(this.s, this.f); this.lane.push(a, b, c, d);
    return this.pos.length / 3 - 1;
  }
  /** Dreieck mit Blick nach oben, Umlaufsinn egal. */
  tri(a, b, c) {
    const p = this.pos, up = (p[c * 3] - p[a * 3]) * (p[b * 3 + 2] - p[a * 3 + 2]) - (p[b * 3] - p[a * 3]) * (p[c * 3 + 2] - p[a * 3 + 2]);
    if (up > 0) this.idx.push(a, b, c); else this.idx.push(a, c, b);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  /** Viereck als Raster aus n × m Feldern (für Hanglagen); lane = fn(u, v) liefert vier Werte. */
  patch(q, lift, n = 1, m = n, lane = null, shade = 1) {
    const rows = [];
    for (let k = 0; k <= m; k++) { const a = mix(q[0], q[3], k / m), b = mix(q[1], q[2], k / m), row = []; for (let i = 0; i <= n; i++) { const p = mix(a, b, i / n); row.push(this.vert(p.x, p.z, lift, ...(lane ? lane(i / n, k / m) : [0, 0, 0, 0]), shade)); } rows.push(row); }
    for (let k = 0; k < m; k++) for (let i = 0; i < n; i++) this.quad(rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]);
    return this;
  }
  /** Beliebiges Vieleck mit Löchern; lange Dreiecke werden geteilt, damit sie dem Gelände folgen. */
  poly(outline, lift, { holes = [], max = 12, frame = null, shade = 1 } = {}) {
    const pts = [outline, ...holes].flat(), tris = THREE.ShapeUtils.triangulateShape(outline.map((p) => new THREE.Vector2(p.x, p.z)), holes.map((h) => h.map((p) => new THREE.Vector2(p.x, p.z))));
    const list = pts.map((p) => ({ x: p.x, z: p.z })), cache = new Map(), flat = list.every((p) => this.h(p.x, p.z) < 0.01);
    const half = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!cache.has(k)) { list.push(mix(list[a], list[b], 0.5)); cache.set(k, list.length - 1); } return cache.get(k); };
    const out = [], split = (a, b, c) => {
      const e = [dist(list[a], list[b]), dist(list[b], list[c]), dist(list[c], list[a])], m = Math.max(...e);
      if (flat || m <= max) { out.push([a, b, c]); return; }
      if (m === e[0]) { const h = half(a, b); split(a, h, c); split(h, b, c); } else if (m === e[1]) { const h = half(b, c); split(a, b, h); split(a, h, c); } else { const h = half(c, a); split(a, b, h); split(h, b, c); }
    };
    for (const [a, b, c] of tris) split(a, b, c);
    const o = frame ?? { x: 0, z: 0, ux: 1, uz: 0 }, at = list.map((p) => { const dx = p.x - o.x, dz = p.z - o.z; return this.vert(p.x, p.z, lift, dx * o.ux + dz * o.uz, -dx * o.uz + dz * o.ux, o.w ?? 0, o.h ?? 0, shade); });
    for (const [a, b, c] of out) this.tri(at[a], at[b], at[c]);
    return this;
  }
  /** Senkrechte Kante unter einem Linienzug (Randstein, Beeteinfassung); links von a→b liegt die sichtbare Seite. */
  curb(points, top, depth) {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1], d = unit(sub(b, a)); if (dist(a, b) < 1e-3) continue;
      const at = [a, b].flatMap((p) => { const y = this.h(p.x, p.z); return [[p.x, y + top, p.z], [p.x, y + top - depth, p.z]]; }), base = this.pos.length / 3;
      for (const p of at) { this.pos.push(...p); this.nor.push(d.z, 0, -d.x); this.col.push(this.c[0] * 0.8, this.c[1] * 0.8, this.c[2] * 0.8); this.surf.push(SURF.kerb, 0); this.lane.push(0, 0, 0, 0); }
      this.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    return this;
  }
  /** Schürze unter einer Außenkante: beidseitig sichtbar, beleuchtet wie der Boden darüber. */
  skirt(a, b, top, depth) {
    const n = Math.max(1, Math.ceil(dist(a, b) / 5)); let last = null;
    for (let i = 0; i <= n; i++) { const p = mix(a, b, i / n), t = this.vert(p.x, p.z, top), u = this.vert(p.x, p.z, top - depth); if (last) this.idx.push(last[0], t, last[1], last[1], t, u, last[0], last[1], t, last[1], u, t); last = [t, u]; }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Int8Array.from(this.nor, (x) => Math.round(x * 127)), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(Uint16Array.from(this.col, (x) => Math.round(Math.min(1, x) * 65535)), 3, true)); g.setAttribute('aSurf', new THREE.BufferAttribute(Uint8Array.from(this.surf), 2)); g.setAttribute('aLane', new THREE.Float32BufferAttribute(this.lane, 4));
    g.setIndex(this.idx); g.computeBoundingSphere();
    return g;
  }
}

export const TONE = { asphalt: '#5d6168', oldAsphalt: '#666a6e', cobble: '#8d867b', pavement: '#b9b4a8', altPavement: '#b3aa99', kerb: '#c9c4b8', bridge: '#8f897e' };

/**
 * Baut alle Straßen und Gehsteige. Rückgabe: Streifen (gerade Straßenhälften) zum Aufstellen von Laternen, Bäumen, Autos.
 * Jede Zelle zeichnet ihre Hälfte der umliegenden Straßen; Nachbarzellen teilen sich die Punkte der Mittellinie.
 */
export function buildStreets(g, layout) {
  const strips = [];
  for (const cell of layout.cells) {
    const { corners, sides, kerb, inner } = cell, tangent = [];
    // Bordsteinecken: Ausrundung, wo zwei Straßen zusammentreffen
    for (let k = 0; k < 4; k++) {
      const prev = sides[(k + 3) % 4], next = sides[k];
      if (!prev || !next) { tangent.push({ a: kerb[k], b: kerb[k], arc: [] }); continue; }
      const r = Math.max(layout.radius(prev), layout.radius(next)), toPrev = unit(sub(kerb[(k + 3) % 4], kerb[k])), toNext = unit(sub(kerb[(k + 1) % 4], kerb[k])), a = along(kerb[k], toPrev, r), b = along(kerb[k], toNext, r), arc = [];
      for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; arc.push({ x: a.x * u * u + 2 * kerb[k].x * u * t + b.x * t * t, z: a.z * u * u + 2 * kerb[k].z * u * t + b.z * t * t }); }
      tangent.push({ a, b, arc });
    }
    // Lage der Mittellinienpunkte je Seite
    const line = sides.map((s, k) => {
      if (!s) return null;
      const A = corners[k], B = corners[(k + 1) % 4], d = unit(sub(B, A)), L = dist(A, B), forward = k === 0 || k === 1; // Seiten 2 und 3 laufen gegen a→b
      return { s, A, B, d, sa: layout.setback(s, !forward), sb: layout.setback(s, forward), L };
    });
    for (let k = 0; k < 4; k++) {
      const q = line[k], prev = line[(k + 3) % 4], t0 = tangent[k];
      // Eckfeld zwischen Vorgängerseite und dieser Seite
      if (q && prev) {
        const stone = q.s.type === 'alt' && prev.s.type === 'alt', n = corners[k], tram = [q.s, prev.s].filter((s) => s.tram);
        const [ni, nj] = [n.i, n.j], around = layout.at(ni, nj), bent = tram.length && isBend(around);
        const rail = !bent && tram.length ? (tram.includes(q.s) && straight(around, q.s) ? q : tram.includes(prev.s) && straight(around, prev.s) ? prev : null) : null;
        g.set(stone ? TONE.cobble : TONE.asphalt, stone ? SURF.cobbleJunction : SURF.junction, bent ? FLAG.bend : rail ? FLAG.rails : 0);
        const off = (p) => (rail ? Math.abs((p.x - n.x) * rail.d.z - (p.z - n.z) * rail.d.x) : 50), v = (p) => g.vert(p.x, p.z, 0, off(p), 0, 0, 99);
        const c0 = along(prev.B, prev.d, -prev.sb), c1 = along(q.A, q.d, q.sa), fan = [c0, ...t0.arc, c1].map(v), o = v(n);
        for (let i = 0; i < fan.length - 1; i++) g.tri(o, fan[i], fan[i + 1]);
      }
      if (!q) continue;
      const { s } = q, end = tangent[(k + 1) % 4], single = !prev, singleEnd = !line[(k + 1) % 4];
      // Querschnitte entlang der Seite: [Mittellinie, Bordstein, Innenkante, s]
      const a = along(q.A, q.d, q.sa), b = along(q.B, q.d, -q.sb), L = q.L - q.sa - q.sb, n = Math.max(2, Math.ceil(L / 9)), cuts = [];
      const ka = single ? along(t0.b, q.d, q.sa) : t0.b, kb = singleEnd ? along(end.a, q.d, -q.sb) : end.a, wide = !cell.river && cell.inside;
      const pa = single ? along(inner[k], q.d, q.sa) : inner[k], pb = singleEnd ? along(inner[(k + 1) % 4], q.d, -q.sb) : inner[(k + 1) % 4];
      for (let i = 0; i <= n; i++) { const t = i / n; cuts.push({ c: mix(a, b, t), k: mix(ka, kb, t), p: mix(pa, pb, t), s: t * L }); }
      const lead = single && q.sa > 0 ? { c: q.A, k: t0.b, p: inner[k], s: -q.sa } : null, tail = singleEnd && q.sb > 0 ? { c: q.B, k: end.a, p: inner[(k + 1) % 4], s: L + q.sb } : null;
      const busy = s.type !== 'alt' && s.type !== 'villa' && s.type !== 'exit', parking = (s.type === 'lane' || s.type === 'street') && wide;
      const flags = (busy && q.sa > 0 ? FLAG.zebraA : 0) | (busy && q.sb > 0 ? FLAG.zebraB : 0) | (['street', 'quay', 'bridge', 'exit'].includes(s.type) && !s.tram ? FLAG.dashes : 0) | (parking ? FLAG.parking : 0) | (s.type === 'exit' || s.type === 'bridge' ? FLAG.edge : 0) | (s.tram ? FLAG.rails : 0);
      const road = (list, tone, surf, f) => {
        g.set(tone, surf, f);
        const at = list.map((x) => [g.vert(x.c.x, x.c.z, 0, 0, x.s, L, s.road), g.vert(x.k.x, x.k.z, 0, s.road, x.s, L, s.road)]);
        for (let i = 0; i < at.length - 1; i++) g.quad(at[i][0], at[i + 1][0], at[i + 1][1], at[i][1]);
      };
      const stone = s.type === 'alt', tone = stone ? TONE.cobble : s.type === 'villa' ? TONE.oldAsphalt : TONE.asphalt;
      road(cuts, tone, stone ? SURF.cobble : SURF.road, flags);
      const extra = s.tram ? FLAG.rails : 0;
      if (lead) road([lead, cuts[0]], tone, stone ? SURF.cobble : SURF.road, extra); if (tail) road([cuts.at(-1), tail], tone, stone ? SURF.cobble : SURF.road, extra);
      // Gehsteig samt Eckfeldern
      const full = [lead, ...cuts, tail].filter(Boolean), shade = stone ? TONE.altPavement : TONE.pavement;
      g.set(shade, SURF.pavement);
      const walk = full.map((x) => [g.vert(x.k.x, x.k.z, LIFT, s.road, x.s, 0, s.road), g.vert(x.p.x, x.p.z, LIFT, s.half, x.s, 0, s.road)]);
      for (let i = 0; i < walk.length - 1; i++) g.quad(walk[i][0], walk[i + 1][0], walk[i + 1][1], walk[i][1]);
      if (t0.arc.length) { const o = g.vert(inner[k].x, inner[k].z, LIFT, s.half, 0, 0, s.road), fan = t0.arc.map((p, i) => g.vert(p.x, p.z, LIFT, s.road, (i - 6) * 0.7, 0, s.road)); for (let i = 0; i < fan.length - 1; i++) g.tri(o, fan[i], fan[i + 1]); }
      g.set(TONE.kerb, SURF.kerb).curb([...t0.arc.slice(0, -1), ...full.map((x) => x.k)], LIFT, 0.5);
      const inward = unit({ x: -q.d.z, z: q.d.x });
      strips.push({ cell, side: k, street: s, a: ka, b: kb, dir: unit(sub(kb, ka)), in: inward, length: dist(ka, kb), walk: s.half - s.road });
    }
    cap(g, layout, cell);
  }
  // Gleisbögen an den Ringecken
  const bends = [];
  for (const [i, j] of [[plan(layout).i0, plan(layout).j0], [plan(layout).i1, plan(layout).j0], [plan(layout).i1, plan(layout).j1], [plan(layout).i0, plan(layout).j1]]) {
    const n = layout.node(i, j), arms = layout.at(i, j).filter((s) => s?.tram).map((s) => { const o = s.a[0] === i && s.a[1] === j ? layout.node(...s.b) : layout.node(...s.a); return { d: unit(sub(o, n)), t: layout.setback(s, !(s.a[0] === i && s.a[1] === j)) }; });
    if (arms.length !== 2) continue;
    const t = Math.min(arms[0].t, arms[1].t), bis = unit({ x: arms[0].d.x + arms[1].d.x, z: arms[0].d.z + arms[1].d.z }), cos = arms[0].d.x * arms[1].d.x + arms[0].d.z * arms[1].d.z, half = Math.acos(cos) / 2;
    bends.push({ x: n.x + bis.x * (t / Math.cos(half)), z: n.z + bis.z * (t / Math.cos(half)), r: t * Math.tan(half) });
  }
  return { strips, bends };
}
const plan = (layout) => layout.plan.ring;
const isBend = (around) => { const t = around.map((s) => !!s?.tram); return t.filter(Boolean).length === 2 && t[0] !== t[2]; };
const straight = (around, s) => { const k = around.indexOf(s); return !!around[(k + 2) % 4]?.tram; };

/** Viertelkreis, wo zwei Randstraßen am Stadteck ohne Fortsetzung zusammentreffen. */
function cap(g, layout, cell) {
  for (let k = 0; k < 4; k++) {
    if (cell.sides[k] || cell.sides[(k + 3) % 4]) continue;
    const n = cell.corners[k], around = layout.at(n.i, n.j), [far1, far2] = [[1, 2], [2, 3], [3, 0], [0, 1]][k].map((x) => around[(x + 2) % 4]);
    if (!far1 || !far2) continue;
    // Achsen in die Zelle hinein: entlang Seite k und entlang der Vorgängerseite (rückwärts)
    const u = unit(sub(cell.corners[(k + 1) % 4], n)), v = unit(sub(cell.corners[(k + 3) % 4], n));
    // Die Straße quer zu u begrenzt die Ausdehnung entlang u
    const vertical = around[0] ?? around[2], horizontal = around[1] ?? around[3], [su, sv] = k % 2 === 0 ? [vertical, horizontal] : [horizontal, vertical];
    const ring = (get) => Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (Math.PI / 2), ru = get(su), rv = get(sv); return { x: n.x + u.x * Math.cos(a) * ru + v.x * Math.sin(a) * rv, z: n.z + u.z * Math.cos(a) * ru + v.z * Math.sin(a) * rv }; });
    const road = ring((s) => s.road), edge = ring((s) => s.half);
    g.set(TONE.asphalt, SURF.junction); const o = g.vert(n.x, n.z, 0), r = road.map((p) => g.vert(p.x, p.z, 0)); for (let i = 0; i < 8; i++) g.tri(o, r[i], r[i + 1]);
    g.set(TONE.pavement, SURF.pavement); const w0 = road.map((p, i) => g.vert(p.x, p.z, LIFT, su.road, i, 0, su.road)), w1 = edge.map((p, i) => g.vert(p.x, p.z, LIFT, su.half, i, 0, su.road)); for (let i = 0; i < 8; i++) g.quad(w0[i], w0[i + 1], w1[i + 1], w1[i]);
    g.set(TONE.kerb, SURF.kerb).curb([...road].reverse(), LIFT, 0.5);
    cell.caps = [...(cell.caps ?? []), { corner: k, edge }];
  }
}
export const polyLength = (points) => points.slice(1).reduce((a, p, i) => a + len(sub(p, points[i])), 0);

/**
 * Möblierung der Straßen: Laternen, Alleebäume, geparkte Autos, Ampeln, Haltestellen, Litfaßsäulen, Schanigärten, Würstelstände.
 * Grundlage sind die Straßenstreifen aus ground.js (Bordsteinkante a→b, `in` zeigt zum Haus).
 */
import { FX } from './kit.js';
import { LIFT, along } from './layout.js';
import { CAR_COLORS } from './props.js';

const CLOTH = ['#d8b25a', '#b8463a', '#4f7a5a', '#e4dcc8', '#c97a3a'];

export function furnishStreets(x, strips) {
  const { layout, rng, trees, props, k } = x, H = layout.plan.heightAt;
  let kiosks = 0;
  for (const s of strips) {
    const { street, cell } = s, type = street.type, L = s.length, ry = Math.atan2(-s.dir.z, s.dir.x), face = Math.atan2(s.in.x, s.in.z), old = type === 'alt' || type === 'ring' || (street.kind === 'quay' && s.street.a[1] === 5);
    /** Punkt bei Strecke t; off > 0 auf dem Gehsteig, < 0 auf der Fahrbahn. */
    const P = (t, off) => along(along(s.a, s.dir, t), s.in, off), ground = (p, off) => H(p.x, p.z) + (off > 0 ? LIFT : 0.01);
    const thing = (kind, t, off, turn = 0, color, r = 0.4, scale = 1) => { const p = P(t, off); if (r && !layout.free(p.x, p.z, r)) return false; if (r) layout.claim(p.x, p.z, r); props.add(kind, p.x, ground(p, off), p.z, ry + turn, color, scale); return true; };
    const tree = (kind, t, off, scale) => { const p = P(t, off); if (!layout.free(p.x, p.z, 1.1) || layout.clearance(p.x, p.z) < 1.9) return; layout.claim(p.x, p.z, 1.1); trees.add(kind, p.x, ground(p, off), p.z, scale * rng.range(0.9, 1.1), rng.range(0.92, 1.12)); };
    const rowOf = (from, step, fn) => { for (let t = from; t < L - from + 0.5; t += step) fn(t); };
    const river = cell.river, under = street.id === 'h9_1' || street.id === 'h9_2'; // unter den Hochbahnen

    // Laternen: abwechselnd je Straßenseite
    const gap = type === 'villa' ? 30 : type === 'alt' ? 21 : 25, shift = s.side % 3 ? 0.5 : 0; if (type !== 'exit') rowOf(5 + shift * gap * 0.6, gap, (t) => thing(old || under ? 'laterne' : 'leuchte', t, under ? 1.6 : 0.42, old ? 0 : Math.PI, undefined, 0, under ? 0.8 : 1));
    if (type === 'ring') { rowOf(9, 9.2, (t) => tree('kastanie', t, 1.35, 0.86)); for (let i = 0; i < 2; i++) thing('bank', rng.range(12, L - 12), 2.6, Math.PI, undefined, 0.7); }
    if (street.kind === 'quay' && river) { rowOf(8, 10.5, (t) => tree(s.street.a[1] === 5 ? 'linde' : 'pappel', t, 1.3, s.street.a[1] === 5 ? 0.86 : 0.7)); rowOf(13, 21, (t) => thing('bank', t, 1.9, 0, undefined, 0.6)); }
    if (type === 'street' && cell.inside) rowOf(10, 15, (t) => tree(rng.pick(['linde', 'birke', 'linde']), t, 1.2, 0.74));
    if (type === 'villa' && cell.inside) rowOf(14, 19, (t) => rng.chance(0.55) && tree(rng.pick(['linde', 'obst', 'birke']), t, 1.1, 0.7));
    if (type === 'exit') rowOf(9, 12, (t) => tree('linde', t, 4.4, 0.95));
    // Parkstreifen, in Wohngassen jeder fünfte Platz ein Baum
    if ((type === 'lane' || type === 'street' || type === 'villa') && cell.inside) {
      const fill = { lane: 0.74, street: 0.5, villa: 0.24 }[type], green = type === 'lane' && !under && !street.districts.includes('gewerbepark') ? (street.districts.includes('bahnhof') ? 0.09 : 0.2) : 0; let i = 0;
      rowOf(9, 5.6, (t) => { i++; if (green && i % 3 === 0 && rng() < green * 3) { const p = P(t, -1.05); if (layout.clearance(p.x, p.z) > 2.4) { layout.claim(p.x, p.z, 1.4); x.g.set('#7a6a52', 7).poly([[-1, -0.9], [1, -0.9], [1, 0.9], [-1, 0.9]].map(([a, b]) => P(t + a, -1.05 + b)), 0.05); trees.add(rng.pick(['linde', 'linde', 'birke', 'kastanie']), p.x, ground(p, -1), p.z, rng.range(0.66, 0.84), 1.05); } } else if (rng() < fill) thing(rng.chance(0.1) ? 'bus' : rng.chance(0.3) ? 'kombi' : 'auto', t, -1.08, rng.chance(0.12) ? Math.PI : 0, rng.pick(CAR_COLORS), 1.0); });
    }
    if (type === 'alt' && cell.inside) {
      // Schanigärten, Blumenkübel, Poller an den Ecken
      const lively = cell.block.kind !== 'cathedral' && rng.chance(0.55), from = rng.range(9, 18), cloth = rng.pick(CLOTH); if (lively) for (let i = 0; i < 4; i++) thing('cafe', from + i * 3.7, 1.55, rng() * 6, cloth, 1.2, 0.86);
      for (let i = 0; i < 3; i++) thing('kuebel', rng.range(7, L - 7), 2.45, 0, undefined, 0.5, 0.9); for (const t of [0.6, 2.3, 4, L - 4, L - 2.3, L - 0.6]) thing('poller', t, 0.3, 0, undefined, 0);
      if (rng.chance(0.3)) for (let i = 0; i < 5; i++) thing('rad', L * 0.6 + i * 0.7, 2.1, Math.PI / 2, rng.pick(CAR_COLORS), 0.3);
    }
    if (type !== 'exit' && type !== 'bridge' && rng.chance(0.62)) thing('mist', rng.range(5, L - 5), 0.55, 0, undefined, 0.3);
    if ((type === 'ring' || type === 'lane' || type === 'quay') && cell.inside && rng.chance(type === 'ring' ? 0.7 : 0.16)) thing('litfass', 3.2, type === 'lane' ? 1.1 : 2.0, 0, undefined, 0.8, type === 'lane' ? 0.85 : 1);
    if (type === 'lane' && cell.inside && rng.chance(0.4)) for (let i = 0; i < 4; i++) thing('rad', L * 0.45 + i * 0.7, 1.15, Math.PI / 2, rng.pick(CAR_COLORS), 0.25);
    // Ampeln am Ende der Fahrtrichtung
    if (['ring', 'quay', 'street'].includes(type) && !river && L > 30) thing('ampel', L - 4.6, 0.35, Math.PI, undefined, 0);
    // Haltestellen am Ring und am Kai
    if (street.tram && cell.inside && (cell.i + cell.j) % 2 === 0 && L > 40) { const p = P(L * 0.62, street.kind === 'quay' ? 2.3 : 2.9); k.at(p.x, H(p.x, p.z) + LIFT, p.z, face + Math.PI, () => shelter(k)); }
    if (street.kind === 'quay' && !river && kiosks < 3 && cell.i % 3 === 1) { const p = P(L * 0.3, 1.8); if (layout.clearance(p.x, p.z) > 1.5) { kiosks++; layout.claim(p.x, p.z, 2); k.at(p.x, LIFT, p.z, face + Math.PI, () => sausageStand(k)); } }
  }
}
function shelter(k) {
  k.use('#3f4a4d', FX.metal); for (const a of [-1.9, 1.9]) k.box(a, 0, -0.5, 0.09, 2.4, 0.09); k.box(0, 2.4, 0, 4.4, 0.12, 1.5, { bottom: true }); k.use('#9fb8c2', FX.glass).face([[-1.85, 0.3, -0.5], [1.85, 0.3, -0.5], [1.85, 2.2, -0.5], [-1.85, 2.2, -0.5]]).face([[1.85, 0.3, -0.52], [-1.85, 0.3, -0.52], [-1.85, 2.2, -0.52], [1.85, 2.2, -0.52]]);
  k.use('#a5703f', FX.wood).box(0, 0.42, -0.25, 2.8, 0.07, 0.35, { bottom: true }); k.use('#c8402f').box(2.6, 0, 0.3, 0.07, 2.9, 0.07).box(2.6, 2.4, 0.3, 0.08, 0.55, 0.6); k.use('#fff3d8', FX.lamp).face([[-1.5, 2.38, -0.2], [1.5, 2.38, -0.2], [1.5, 2.38, 0.2], [-1.5, 2.38, 0.2]]);
}
function sausageStand(k) {
  k.use('#b8322a').box(0, 0, 0, 3.4, 1.1, 2).use('#f1ece0').box(0, 1.1, -0.2, 3.2, 1.3, 1.6); k.use('#ffdca0', FX.window, 1, 0.1).box(0, 1.2, 0.1, 2.9, 0.95, 1.3, { top: false }); k.use('#e8e4da').box(0, 2.4, 0, 4, 0.16, 2.8, { bottom: true }).use('#b8322a').box(0, 2.56, 0.9, 3.2, 0.6, 0.12); k.use('#ffe2a0', FX.bulbs, 1, 0.3); for (let i = 0; i < 8; i++) k.box(-1.75 + i * 0.5, 2.28, 1.35, 0.1, 0.1, 0.1);
}

/**
 * Stadtplan von Marienbruck: reine Geometrie + Stammdaten, ohne DOM und ohne Three.js.
 * Simulation und 3D-Welt lesen beide denselben Plan. Deterministisch: gleicher Seed → gleiche Stadt.
 *
 * Koordinaten: x nach Osten, z nach Süden, y nach oben, 1 Einheit = 1 Meter.
 */
import { makeRng, clamp } from './rng.js';

/** Bezirke auf dem Raster. Zeichen siehe LEGEND; Zeile 5 ist die Donau. */
const MAP = [
  'NNNJJJBBBB',
  'NNNJJJBBSB',
  'NNJJAAAJBB',
  'NPJAADAAJB',
  'LLLAAALLLL',
  '~~~~~~~~~~',
  'FFFFRGGGGG',
  'FFFFFGGGGG',
];
const LEGEND = {
  N: ['neustift', 'build'], J: ['josefigrund', 'build'], B: ['bahnhof', 'build'], A: ['altstadt', 'build'],
  L: ['donaulaende', 'build'], F: ['suedfeld', 'build'], G: ['gewerbepark', 'build'],
  D: ['altstadt', 'cathedral'], P: ['josefigrund', 'park'], S: ['bahnhof', 'station'], R: ['suedfeld', 'fairground'], '~': [null, 'river'],
};
export const COLS = 10, ROWS = 8, RIVER_ROW = 5;
export const BRIDGE_COLS = [2, 5, 8];
const COL_W = [82, 80, 78, 76, 76, 76, 76, 80, 84, 84];
const ROW_H = [74, 72, 72, 74, 66, 78, 80, 78];
const RING = { i0: 3, i1: 7, j0: 2, j1: 5 };

const STREET_NAMES_H = ['Weinbergweg', 'Neustiftgasse', 'Josefigasse', 'Domgasse', 'Herrengasse', 'Donaukai', 'Südlände', 'Feldstraße', 'Industriestraße'];
const STREET_NAMES_V = ['Rebenweg', 'Kellergasse', 'Lindengasse', 'Burgring', 'Marktgasse', 'Rathausplatz', 'Theaterring', 'Eisenbahnstraße', 'Bahnhofplatz', 'Frachtgasse', 'Ostring'];

const STYLE_BY_DISTRICT = {
  altstadt: [['baroque', 5], ['gruenderzeit', 3], ['jugendstil', 2]],
  josefigrund: [['gruenderzeit', 6], ['jugendstil', 2], ['postwar', 1.4], ['modern', 0.8]],
  bahnhof: [['gruenderzeit', 3.5], ['postwar', 4], ['modern', 0.6]],
  neustift: [['villa', 5], ['modernvilla', 1.6]],
  donaulaende: [['modern', 4], ['office', 3], ['loft', 2]],
  suedfeld: [['slab', 5], ['postwar', 1.5]],
  gewerbepark: [['hall', 4], ['office', 1.6]],
};
const YEARS = { baroque: [1690, 1790], gruenderzeit: [1862, 1912], jugendstil: [1898, 1914], postwar: [1951, 1974], modern: [1996, 2023], villa: [1905, 1968], modernvilla: [2001, 2022], office: [1972, 2019], loft: [1888, 1925], slab: [1963, 1982], hall: [1978, 2016], plot: [0, 0] };
const FLOORS = { baroque: [3, 4], gruenderzeit: [4, 5], jugendstil: [4, 6], postwar: [4, 6], modern: [5, 8], villa: [2, 2], modernvilla: [2, 3], office: [6, 11], loft: [4, 5], slab: [7, 11], hall: [1, 2], plot: [0, 0] };

/** Sanfte Verzerrung, damit das Raster gewachsen wirkt. */
function warp(x, z) {
  return {
    x: x + 15 * Math.sin(z * 0.0085 + 0.8) + 7 * Math.sin((x + z) * 0.013),
    z: z + 13 * Math.sin(x * 0.0078 + 0.4) + 6 * Math.cos((x - z) * 0.012),
  };
}
const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
/** Bilineare Abbildung im Blockviereck: u West→Ost, v Nord→Süd. Ecken: [NW, NO, SO, SW]. */
export const quadPoint = (q, u, v) => mix(mix(q[0], q[1], u), mix(q[3], q[2], u), v);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const centroid = (q) => ({ x: (q[0].x + q[1].x + q[2].x + q[3].x) / 4, z: (q[0].z + q[1].z + q[2].z + q[3].z) / 4 });
export function quadArea(q) {
  let a = 0;
  for (let i = 0; i < 4; i++) { const p = q[i], n = q[(i + 1) % 4]; a += p.x * n.z - n.x * p.z; }
  return Math.abs(a / 2);
}

/** Geländehöhe: Weinberg im Nordwesten, sonst eben. Der Fluss liegt separat tiefer (river.level). */
export function heightAt(x, z) {
  const dx = (x + 440) / 250, dz = (z + 330) / 225;
  const d = Math.sqrt(dx * dx + dz * dz);
  const t = clamp(1.25 - d, 0, 1);
  return 46 * t * t * (3 - 2 * t);
}

export function createCityPlan(seed = 1873) {
  const rng = makeRng(seed);
  const totalW = COL_W.reduce((a, b) => a + b, 0), totalH = ROW_H.reduce((a, b) => a + b, 0);
  const nodes = [];
  let gx = -totalW / 2;
  for (let i = 0; i <= COLS; i++) {
    nodes.push([]);
    let gz = -totalH / 2;
    for (let j = 0; j <= ROWS; j++) {
      const p = warp(gx, gz);
      nodes[i].push({ i, j, x: p.x, z: p.z, y: heightAt(p.x, p.z) });
      gz += ROW_H[j] ?? 0;
    }
    gx += COL_W[i] ?? 0;
  }

  const onRing = (i, j, horizontal) => horizontal
    ? (j === RING.j0 || j === RING.j1) && i >= RING.i0 && i < RING.i1
    : (i === RING.i0 || i === RING.i1) && j >= RING.j0 && j < RING.j1;

  const streets = [];
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i < COLS; i++) {
    const kind = j === RIVER_ROW || j === RIVER_ROW + 1 ? 'quay' : onRing(i, j, true) ? 'ring' : j >= 6 ? 'street' : 'lane';
    streets.push({ id: `h${i}_${j}`, a: [i, j], b: [i + 1, j], width: kind === 'ring' ? 20 : kind === 'quay' ? 16 : kind === 'street' ? 15 : 12, kind, name: STREET_NAMES_H[j] });
  }
  for (let i = 0; i <= COLS; i++) for (let j = 0; j < ROWS; j++) {
    const river = j === RIVER_ROW;
    if (river && !BRIDGE_COLS.includes(i)) continue;
    const kind = river ? 'bridge' : onRing(i, j, false) ? 'ring' : j > RIVER_ROW ? 'street' : 'lane';
    streets.push({ id: `v${i}_${j}`, a: [i, j], b: [i, j + 1], width: kind === 'ring' ? 20 : kind === 'bridge' ? 16 : kind === 'street' ? 15 : 12, kind, name: STREET_NAMES_V[i] });
  }
  const widthOf = new Map(streets.map((s) => [s.id, s.width]));

  const blocks = [], houses = [];
  let serial = 0;
  const houseNumbers = {};
  const nextNumber = (street) => (houseNumbers[street] = (houseNumbers[street] ?? 0) + rng.int(1, 3));

  function addHouse(block, corners, frontEdges, style, opts = {}) {
    const w = (dist(corners[0], corners[1]) + dist(corners[3], corners[2])) / 2;
    const d = (dist(corners[0], corners[3]) + dist(corners[1], corners[2])) / 2;
    const c = centroid(corners);
    const [f0, f1] = FLOORS[style], [y0, y1] = YEARS[style];
    // Straße der ersten Frontkante: 0=Nord, 1=Ost, 2=Süd, 3=West
    const edge = frontEdges[0];
    const street = edge === 0 ? STREET_NAMES_H[block.j] : edge === 2 ? STREET_NAMES_H[block.j + 1] : edge === 3 ? STREET_NAMES_V[block.i] : STREET_NAMES_V[block.i + 1];
    const number = nextNumber(street);
    houses.push({
      id: `H${String(++serial).padStart(3, '0')}`, blockId: block.id, district: block.district, style,
      corners, frontEdges, center: { x: c.x, y: heightAt(c.x, c.z), z: c.z },
      width: w, depth: d, footprint: Math.round(quadArea(corners)),
      floors: opts.floors ?? rng.int(f0, f1), year: style === 'plot' ? 0 : rng.int(y0, y1),
      roof: opts.roof ?? ({ baroque: 'hip', gruenderzeit: 'mansard', jugendstil: 'mansard', postwar: 'gable', villa: 'hip', loft: 'sawtooth', hall: 'flat' }[style] ?? 'flat'),
      street, number, address: `${street} ${number}`, seed: Math.floor(rng() * 1e9),
      attached: opts.attached ?? false, // geschlossene Bauweise: Seitenwände ohne Fenster
    });
  }
  const pickStyle = (district) => {
    const list = STYLE_BY_DISTRICT[district];
    let x = rng() * list.reduce((a, [, w]) => a + w, 0);
    for (const [s, w] of list) if ((x -= w) <= 0) return s;
    return list[0][0];
  };

  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) {
    const [district, kind] = LEGEND[MAP[j][i]];
    const outer = [nodes[i][j], nodes[i + 1][j], nodes[i + 1][j + 1], nodes[i][j + 1]];
    const W = (dist(outer[0], outer[1]) + dist(outer[3], outer[2])) / 2, H = (dist(outer[0], outer[3]) + dist(outer[1], outer[2])) / 2;
    const half = (id, fallback) => ((widthOf.get(id) ?? fallback) / 2);
    // Straßenraum abziehen → Blockkante (Gehsteig ist Teil des Straßenraums)
    const u0 = half(`v${i}_${j}`, 12) / W, u1 = 1 - half(`v${i + 1}_${j}`, 12) / W;
    const v0 = half(`h${i}_${j}`, 12) / H, v1 = 1 - half(`h${i}_${j + 1}`, 12) / H;
    const corners = kind === 'river' ? outer.map(({ x, z }) => ({ x, z })) : [quadPoint(outer, u0, v0), quadPoint(outer, u1, v0), quadPoint(outer, u1, v1), quadPoint(outer, u0, v1)];
    const block = { id: `B${i}_${j}`, i, j, district, kind, corners, center: centroid(corners) };
    blocks.push(block);
    if (kind !== 'build') continue;
    const sub = (a, b, c, d) => [quadPoint(corners, a, c), quadPoint(corners, b, c), quadPoint(corners, b, d), quadPoint(corners, a, d)];

    if (district === 'altstadt' || district === 'josefigrund' || district === 'bahnhof') {
      // Blockrandbebauung mit Innenhof: Nord- und Südzeile über volle Breite, Ost/West füllt die Mitte
      const bw = dist(corners[0], corners[1]), bh = dist(corners[0], corners[3]);
      const depth = 13.5, dv = depth / bh, du = depth / bw;
      const rows = [[0, dv, 0], [1 - dv, 1, 2]];
      for (const [va, vb, edge] of rows) {
        const n = district === 'altstadt' ? 3 : rng.int(2, 3);
        const cuts = [0];
        for (let k = 1; k < n; k++) cuts.push(k / n + rng.range(-0.05, 0.05));
        cuts.push(1);
        for (let k = 0; k < n; k++) {
          const fronts = [edge]; if (k === 0) fronts.push(3); if (k === n - 1) fronts.push(1);
          const gap = district !== 'altstadt' && k > 0 && k < n - 1 && rng.chance(0.16);
          addHouse(block, sub(cuts[k], cuts[k + 1], va, vb), fronts, gap ? 'plot' : pickStyle(district), { attached: true });
        }
      }
      for (const [ua, ub, edge] of [[0, du, 3], [1 - du, 1, 1]]) {
        const gap = rng.chance(district === 'bahnhof' ? 0.3 : district === 'josefigrund' ? 0.12 : 0.04);
        addHouse(block, sub(ua, ub, dv, 1 - dv), [edge], gap ? 'plot' : pickStyle(district), { attached: true });
      }
    } else if (district === 'neustift') {
      // Villen mit Garten, freistehend
      for (const [a, b, c, d, e] of [[0.08, 0.38, 0.1, 0.4, 0], [0.62, 0.92, 0.1, 0.4, 0], [0.08, 0.38, 0.62, 0.9, 2], [0.62, 0.92, 0.62, 0.9, 2]]) {
        const s = rng.range(0.62, 0.84), cu = (a + b) / 2 + rng.range(-0.03, 0.03), cv = (c + d) / 2 + rng.range(-0.03, 0.03);
        const hu = ((b - a) / 2) * s, hv = ((d - c) / 2) * rng.range(0.7, 0.92);
        addHouse(block, sub(cu - hu, cu + hu, cv - hv, cv + hv), [e], rng.chance(0.1) ? 'plot' : pickStyle(district));
      }
    } else if (district === 'donaulaende') {
      for (const [a, b] of rng.chance(0.5) ? [[0.03, 0.45], [0.55, 0.97]] : [[0.02, 0.3], [0.37, 0.63], [0.7, 0.98]])
        addHouse(block, sub(a, b, 0.14, rng.range(0.66, 0.82)), [2, 0], rng.chance(0.15) ? 'plot' : pickStyle(district));
    } else if (district === 'suedfeld') {
      for (const [a, b, c, d, e] of [[0.05, 0.62, 0.05, 0.27, 0], [0.05, 0.62, 0.72, 0.94, 2], [0.76, 0.98, 0.1, 0.9, 1]])
        addHouse(block, sub(a, b, c, d), [e], rng.chance(0.12) ? 'plot' : pickStyle(district));
    } else if (district === 'gewerbepark') {
      const style = pickStyle(district);
      if (style === 'hall') { addHouse(block, sub(0.04, 0.6, 0.08, 0.92), [0], 'hall'); addHouse(block, sub(0.7, 0.96, 0.12, rng.range(0.5, 0.8)), [1], rng.chance(0.4) ? 'plot' : 'office'); }
      else { addHouse(block, sub(0.05, 0.45, 0.1, 0.55), [0], 'office'); addHouse(block, sub(0.55, 0.95, 0.35, 0.92), [2], rng.chance(0.4) ? 'plot' : 'hall'); }
    }
  }

  const bank = (j) => nodes.map((col) => ({ x: col[j].x, z: col[j].z }));
  const xs = nodes.flat().map((n) => n.x), zs = nodes.flat().map((n) => n.z);
  return {
    seed, cols: COLS, rows: ROWS, nodes, streets, blocks, houses,
    houseById: Object.fromEntries(houses.map((h) => [h.id, h])),
    river: { north: bank(RIVER_ROW), south: bank(RIVER_ROW + 1), level: -5, quayInset: 9 },
    ring: RING,
    bounds: { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) },
    heightAt,
  };
}

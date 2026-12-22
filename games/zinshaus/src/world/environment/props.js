/**
 * Stadtmöbel und Fahrzeuge als vielfach gesetzte Netze. Jede Art ist ein kleines Modell aus dem Baukasten;
 * die Instanzfarbe tönt helle Flächen (Lack, Stoff), dunkle Teile bleiben dunkel.
 * `detail` heißt: aus großer Entfernung unsichtbar und dann auch nicht gezeichnet.
 */
import { makeRng } from '../../sim/rng.js';
import { Kit, FX, TAU, rgb } from './kit.js';

const wheels = (k, xs, z, r) => { k.use('#1d1f22'); for (const x of xs) for (const s of [1, -1]) k.push(x, r, z * s, 0, 1, (s * Math.PI) / 2).cyl(0, -0.12, 0, r, r, 0.12, 7).use('#9a9d9f').cyl(0, 0, 0, r * 0.5, r * 0.5, 0.015, 5).use('#1d1f22').pop(); };
const carBody = (k, L, W, cab, x0, h, roof) => {
  wheels(k, [L * 0.31, -L * 0.3], W / 2, 0.33);
  k.use('#ffffff').box(0, 0.24, 0, L, 0.34, W); k.box(-0.02, 0.58, 0, L * 0.985, 0.26, W * 0.97, { taper: 0.965 });
  k.use('#2b3740', FX.glass).box(x0, 0.84, 0, cab, h, W * 0.88, { taper: 0.8, top: false }); k.use('#ffffff').box(x0, 0.84 + h, 0, cab * roof, 0.06, W * 0.72);
  k.use('#fff7dc', FX.lamp, 0.7).box(L / 2, 0.52, W * 0.33, 0.05, 0.15, 0.36).box(L / 2, 0.52, -W * 0.33, 0.05, 0.15, 0.36); k.use('#a82a22').box(-L / 2, 0.56, W * 0.35, 0.05, 0.14, 0.3).box(-L / 2, 0.56, -W * 0.35, 0.05, 0.14, 0.3); k.use('#23262a').box(L / 2, 0.26, 0, 0.06, 0.16, W * 0.7).box(-L / 2, 0.26, 0, 0.06, 0.16, W * 0.7);
};
const parasol = (k, cloth) => { k.use('#e9e4d8').cyl(0, 0, 0, 0.045, 0.045, 2.5, 5, { cap: false }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU, r = 1.55; k.use(i % 2 && cloth ? '#f6f1e4' : '#ffffff', 0, i % 2 && !cloth ? 0.86 : 1).face([[Math.cos(b) * r, 2.12, Math.sin(b) * r], [Math.cos(a) * r, 2.12, Math.sin(a) * r], [0, 2.72, 0]]); k.use('#8d8878').face([[Math.cos(a) * r, 2.12, Math.sin(a) * r], [Math.cos(b) * r, 2.12, Math.sin(b) * r], [0, 2.66, 0]]); } };

/** Name → [Bauplan, { detail, shadow, lamp }] */
const MODELS = {
  auto: [(k) => carBody(k, 4.2, 1.76, 2.2, -0.18, 0.52, 0.8), { shadow: true }],
  kombi: [(k) => carBody(k, 4.7, 1.82, 3.0, -0.55, 0.56, 0.86), { shadow: true }],
  bus: [(k) => { wheels(k, [1.45, -1.4], 0.95, 0.35); k.use('#ffffff').box(-0.35, 0.3, 0, 4.2, 1.75, 1.92, { taper: 0.985 }).box(2.1, 0.3, 0, 0.75, 0.75, 1.86); k.use('#2b3740', FX.glass).face([[2.46, 1.05, 0.9], [2.46, 1.05, -0.9], [1.76, 1.95, -0.88], [1.76, 1.95, 0.88]]).box(1.1, 1.2, 0, 1.1, 0.6, 1.95, { top: false }); k.use('#fff7dc', FX.lamp, 0.7).box(2.48, 0.62, 0.7, 0.04, 0.16, 0.3).box(2.48, 0.62, -0.7, 0.04, 0.16, 0.3); }, { shadow: true }],
  lkw: [(k) => { wheels(k, [3.6, -1.6, -2.8], 1.18, 0.48); k.use('#33383d').box(0, 0.7, 0, 9, 0.3, 1.9); k.use('#f4f2ec').box(-1.2, 1.0, 0, 6.8, 2.7, 2.5); k.use('#ffffff').box(-1.2, 1.5, 0, 6.6, 0.7, 2.56, { top: false }).box(3.6, 0.6, 0, 1.9, 2.4, 2.4, { taper: 0.95 }); k.use('#2b3740', FX.glass).box(3.75, 1.75, 0, 1.7, 0.85, 2.36, { top: false }); }, { shadow: true }],
  laterne: [(k) => { k.use('#2c3a36', FX.metal).lathe(0, 0, [[0.34, 0], [0.34, 0.18], [0.2, 0.5], [0.13, 1.1], [0.07, 1.4], [0.055, 4.3]], 6); k.beam([-0.5, 4.0, 0], [0.5, 4.0, 0], 0.07); k.use('#fff0c8', FX.lamp).cyl(0, 4.36, 0, 0.17, 0.3, 0.62, 4); k.use('#2c3a36', FX.metal).cyl(0, 4.98, 0, 0.4, 0.08, 0.32, 4).cyl(0, 5.3, 0, 0.05, 0.02, 0.24, 4); }, { lamp: 4.7, shadow: true }],
  leuchte: [(k) => { k.use('#6d767b', FX.metal).cyl(0, 0, 0, 0.11, 0.07, 7.6, 5, { cap: false }).beam([0, 7.5, 0], [0, 7.9, 1.7], 0.09); k.use('#5a6267', FX.metal).box(0, 7.86, 2.0, 0.34, 0.12, 1.0); k.use('#fff3d8', FX.lamp).face([[-0.15, 7.85, 1.55], [0.15, 7.85, 1.55], [0.15, 7.85, 2.45], [-0.15, 7.85, 2.45]]); }, { lamp: 7.8, shadow: true }],
  ampel: [(k) => { k.use('#3f474b', FX.metal).cyl(0, 0, 0, 0.07, 0.06, 3.3, 5, { cap: false }).use('#22272a').box(0, 2.5, 0, 0.3, 0.95, 0.28); k.use('#ff4a38', FX.lamp).box(0.16, 3.14, 0, 0.03, 0.2, 0.2); k.use('#3a2f14').box(0.16, 2.86, 0, 0.03, 0.2, 0.2); k.use('#14351f').box(0.16, 2.58, 0, 0.03, 0.2, 0.2); }, { detail: true }],
  bank: [(k) => { k.use('#a5703f', FX.wood); for (const z of [-0.14, 0.06, 0.26]) k.box(0, 0.42, z, 1.8, 0.06, 0.16, { bottom: true }); k.box(0, 0.62, -0.26, 1.8, 0.14, 0.05).box(0, 0.82, -0.3, 1.8, 0.14, 0.05); k.use('#2f3a37', FX.metal).box(-0.75, 0, 0, 0.08, 0.42, 0.5).box(0.75, 0, 0, 0.08, 0.42, 0.5); }, { detail: true }],
  mist: [(k) => { k.use('#e07b2a').cyl(0, 0.25, 0, 0.22, 0.26, 0.6, 7).use('#4a4f52').cyl(0, 0, 0, 0.05, 0.05, 0.3, 4, { cap: false }); }, { detail: true }],
  tonne: [(k) => { k.use('#ffffff').box(0, 0.1, 0, 1.1, 0.95, 0.8, { taper: 1.06 }).use('#dddddd').box(0, 1.05, 0, 1.24, 0.14, 0.92); k.use('#222222').box(-0.45, 0, 0, 0.12, 0.12, 0.7).box(0.45, 0, 0, 0.12, 0.12, 0.7); }, { detail: true }],
  poller: [(k) => { k.use('#33403c', FX.metal).lathe(0, 0, [[0.14, 0], [0.09, 0.15], [0.08, 0.75], [0.12, 0.82], [0, 0.95]], 6); }, { detail: true }],
  litfass: [(k) => { k.use('#6d736f', FX.stone).cyl(0, 0, 0, 0.82, 0.8, 0.35, 14); const p = ['#c94f3d', '#f1e4c0', '#2f5f8f', '#e0b040', '#f4f1e8', '#4f8a6a', '#d98aa0']; for (let i = 0; i < 7; i++) k.use(p[i]).lathe(0, 0, [[0.72, 0.35], [0.72, 1.75]], 2, { start: (i / 7) * TAU, arc: TAU / 7 }).use(p[(i + 3) % 7]).lathe(0, 0, [[0.72, 1.75], [0.72, 2.9]], 2, { start: ((i + 0.5) / 7) * TAU, arc: TAU / 7 }); k.use('#3f5a50', FX.metal).lathe(0, 0, [[0.86, 2.9], [0.86, 3.1], [0.5, 3.45], [0.16, 3.6], [0, 4.1]], 14); }, { shadow: true }],
  rad: [(k) => { for (const x of [-0.52, 0.52]) for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, b = ((i + 1) / 8) * TAU, p = (t, r) => [x + Math.cos(t) * r, 0.34 + Math.sin(t) * r, 0]; k.use('#26282a'); const q = [p(a, 0.34), p(b, 0.34), p(b, 0.28), p(a, 0.28)]; k.face(q).face([...q].reverse()); } k.use('#ffffff').rail([[-0.52, 0.34, 0], [-0.1, 0.34, 0], [0.38, 0.8, 0], [-0.18, 0.82, 0], [-0.1, 0.34, 0]], 0.045).beam([0.38, 0.92, 0], [0.52, 0.34, 0], 0.045).use('#222').box(-0.2, 0.86, 0, 0.24, 0.05, 0.12).beam([0.36, 0.95, -0.22], [0.36, 0.95, 0.22], 0.035); }, { detail: true }],
  cafe: [(k) => { parasol(k, true); k.use('#8a6a48', FX.wood).cyl(0, 0.7, 0, 0.52, 0.52, 0.05, 8); for (let i = 0; i < 4; i++) k.at(Math.cos(i * 1.571 + 0.5) * 0.95, 0, Math.sin(i * 1.571 + 0.5) * 0.95, -i * 1.571 - 0.5, () => { k.use('#5b4632').box(0, 0, 0, 0.4, 0.44, 0.4).box(0.18, 0.44, 0, 0.05, 0.44, 0.4); }); }, { detail: true, shadow: true }],
  stand: [(k) => { k.use('#8a6a48', FX.wood).box(0, 0, 0, 2.8, 0.85, 1.4); for (const x of [-1.35, 1.35]) for (const z of [-0.95, 0.95]) k.box(x, 0, z, 0.08, z > 0 ? 2.1 : 2.55, 0.08); for (let i = 0; i < 6; i++) k.use(i % 2 ? '#f6f1e4' : '#ffffff').face([[-1.6 + i * 0.533, 2.05, 1.3], [-1.6 + (i + 1) * 0.533, 2.05, 1.3], [-1.6 + (i + 1) * 0.533, 2.7, -1.1], [-1.6 + i * 0.533, 2.7, -1.1]]).face([[-1.6 + (i + 1) * 0.533, 1.8, 1.3], [-1.6 + (i + 1) * 0.533, 2.05, 1.3], [-1.6 + i * 0.533, 2.05, 1.3], [-1.6 + i * 0.533, 1.8, 1.3]].reverse()); for (let i = 0; i < 6; i++) k.use(['#d8402f', '#e8a02a', '#6f9a45', '#f0d060', '#8d4a7a', '#b8c860'][i]).box(-1.12 + i * 0.45, 0.85, 0.15, 0.4, 0.14, 0.95); }, { shadow: true }],
  kuebel: [(k) => { k.use('#b0694a').cyl(0, 0, 0, 0.42, 0.55, 0.62, 8).use('#5f8f45', FX.leaf, 1, 0.4).ball(0, 1.05, 0, 0.62, 7, 5); }, { detail: true }],
  waesche: [(k) => { k.use('#7d8386', FX.metal).box(-2, 0, 0, 0.07, 2, 0.07).box(2, 0, 0, 0.07, 2, 0.07).box(0, 1.95, 0, 4, 0.03, 0.03, { bottom: true }); for (let i = 0; i < 6; i++) { const x = -1.6 + i * 0.62, c = ['#f4f1e8', '#d98aa0', '#7fa6c4', '#f4f1e8', '#e0b040', '#9fb77f'][i], h = i % 2 ? 0.85 : 0.6, q = [[x - 0.24, 1.93 - h, 0.03], [x + 0.24, 1.93 - h, -0.02], [x + 0.24, 1.95, 0], [x - 0.24, 1.95, 0]]; k.use(c).face(q).face([...q].reverse()); } }, { detail: true }],
  container: [(k) => { k.use('#ffffff').box(0, 0, 0, 6.06, 2.6, 2.44); k.use('#d8d8d8').box(0, 0.15, 0, 5.6, 2.3, 2.5, { top: false }); }, { shadow: true }],
};

export const CAR_COLORS = ['#e9e9e6', '#c9ccce', '#8e9499', '#3a3f45', '#23262b', '#7c1f1f', '#b23a2c', '#2f4d73', '#5d7f9c', '#41604a', '#d3c7a6', '#a9803c', '#e9e9e6', '#6a6f74'];

/** Grobe Fahrzeuge für die Totale: Wanne, Dach, Schatten der Räder. */
const coarseCar = (L, W, cab, x0, h, roof) => (k) => { k.use('#1d1f22').box(0, 0, 0, L * 0.86, 0.3, W * 0.96, { top: false }).use('#ffffff').box(0, 0.26, 0, L, 0.58, W, { taper: 0.98 }).use('#2b3740', FX.glass).box(x0, 0.84, 0, cab, h, W * 0.88, { taper: 0.8, top: false }).use('#ffffff').box(x0, 0.84 + h, 0, cab * roof, 0.06, W * 0.72); };
const COARSE = { auto: coarseCar(4.2, 1.76, 2.2, -0.18, 0.52, 0.8), kombi: coarseCar(4.7, 1.82, 3.0, -0.55, 0.56, 0.86), laterne: (k) => k.use('#2c3a36', FX.metal).cyl(0, 0, 0, 0.12, 0.07, 4.36, 3, { cap: false }).use('#fff0c8', FX.lamp).box(0, 4.36, 0, 0.4, 0.62, 0.4) };

export function createProps(mats, scatter) {
  const lists = {}, lamps = [];
  return {
    lamps,
    /** ry = Drehung; Vorderseite der Modelle zeigt nach +x (Fahrzeuge) bzw. +z (Möbel, Laternenarm). */
    add(kind, x, y, z, ry = 0, color = '#ffffff', scale = 1) { (lists[kind] ??= []).push([x, y, z, ry, color, scale, scatter.tag]); const lamp = MODELS[kind][1].lamp; if (lamp) lamps.push({ x: x + (kind === 'leuchte' ? Math.sin(ry) * 1.8 : 0), y: y + lamp, z: z + (kind === 'leuchte' ? Math.cos(ry) * 1.8 : 0), power: kind === 'leuchte' ? 1 : 0.85, tag: scatter.tag }); },
    build() {
      const rng = makeRng(7), shape = (model) => { const k = new Kit(); model(k); return k.build(); };
      for (const [kind, list] of Object.entries(lists)) {
        const [model, opt] = MODELS[kind], coarse = COARSE[kind]; for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
        scatter.add({ name: kind, near: shape(model), far: coarse && shape(coarse), material: mats.paint, shadow: !!opt.shadow, lod: 170, reach: opt.detail ? 330 : Infinity, budget: opt.lamp ? 'lamp' : 'prop' }, list.map(([x, y, z, ry, color, s, tag]) => [x, y, z, ry, s, 1, ...rgb(color), tag]));
      }
    },
  };
}

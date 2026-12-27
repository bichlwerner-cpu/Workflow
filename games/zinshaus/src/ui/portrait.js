/**
 * Gezeichnete Köpfe: flache Plakatfiguren mit Licht von links oben, vollständig aus Pfaden berechnet.
 *
 *   portrait(seed, { size, mood: 0..100, role, name, trait }) → SVGElement
 *     role: seller | banker | tenant | family | student | senior | worker | judge | official | firm | baker | doctor
 *     name: optional; ein Vorname sorgt dafür, dass „Anna“ keinen Vollbart trägt
 *     trait: Eigenschaft aus tenants.js, wählt die passende Rolle, wenn role fehlt
 *   portraitFor(name, { size, mood, role, seed }) → SVGElement
 *     feste Gesichter für Konkurrenz, Banken, Team und Oma; alle anderen Namen bekommen ein stabiles Zufallsgesicht
 *   personPortrait(person, opts): Kurzform für Mieter und Bewerber ({ name, trait, portrait, mood })
 */
import { s } from './dom.js';
import { hash01, clamp, lerp } from '../sim/rng.js';

const CX = 50, EYE = 46;
let serial = 0;

// ── Farben ──────────────────────────────────────────────────────────────────

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const dark = (c, t = 0.24) => mix(c, '#1b1f3a', t);
const light = (c, t = 0.2) => mix(c, '#fff3dc', t);

/** [Grundton, Schatten, Wange, Lippe] */
const SKIN = [
  ['#f7dcc6', '#e7b99c', '#ee9d8b', '#b9564f'], ['#f3cdab', '#dda682', '#e58d74', '#ab4c43'], ['#e9b68f', '#cd8f69', '#d97a5c', '#984236'],
  ['#d79f75', '#b57850', '#c4694b', '#84382c'], ['#b87d55', '#935c3b', '#a5523a', '#6c2c25'], ['#94613f', '#724629', '#86452f', '#55221f'], ['#6f4731', '#51301f', '#6a3526', '#3f1a1a'],
];
const HAIR = { black: '#26222e', espresso: '#3d2a24', brown: '#6a4530', chestnut: '#8d4b2c', copper: '#b9592c', blond: '#d6a75a', flax: '#ead096', iron: '#6f747d', silver: '#b4b8be', white: '#ebe8e0' };
const BACK = ['#b9d2e6', '#ecd9a8', '#e8c3ab', '#bdd6c5', '#cdc7e2', '#eac9c5', '#b8d5d8', '#dcd5c5'];
const CLOTH = ['#2f5d8c', '#c4573a', '#3f7f6b', '#d99a3c', '#7a5a8c', '#a9444f', '#4f6f8f', '#5e7a3f', '#c97f6a', '#35506b'];

// ── Pfadwerkzeug ────────────────────────────────────────────────────────────

const n = (v) => Math.round(v * 100) / 100;
const d = (parts, ...vals) => parts.reduce((a, p, i) => a + p + (i < vals.length ? (typeof vals[i] === 'number' ? n(vals[i]) : vals[i]) : ''), '');
const ring = (x, y, r, ry = r) => d`M${x - r},${y}a${r},${ry} 0 1 1 ${r * 2},0a${r},${ry} 0 1 1 ${-r * 2},0Z`;
const path = (p, fill, more = {}) => s('path', { d: p, fill, ...more });
const line = (p, stroke, width = 1.6, more = {}) => s('path', { d: p, fill: 'none', stroke, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...more });
/** Fläche mit Schattenseite rechts: die Form wird nach links oben versetzt noch einmal hell über den Schatten gelegt. */
function shaded(p, color, shade = dark(color), dx = -5, dy = -1.5, inside = []) {
  const id = `zp${++serial}`;
  return s('g', {}, s('clipPath', { id }, s('path', { d: p })), s('g', { 'clip-path': `url(#${id})` }, path(p, shade), path(p, color, { transform: `translate(${dx} ${dy})` }), inside));
}

// ── Kopfform und Frisuren ───────────────────────────────────────────────────

function geometry(look) {
  const { w = 17.5, jaw = 0.84, chin = 70, top = 23 } = look.head;
  return { w, jaw, chin, T: top, L: CX - w, R: CX + w, neck: look.fem ? 6.6 : 8.2 };
}
function headPath({ w, jaw, chin, T }) {
  const side = (k) => d`${CX + k * w * 0.62},${T} ${CX + k * w},${T + 9} ${CX + k * w},${EYE - 1}`;
  const j = w * jaw;
  return d`M${CX},${T}C${side(1)}C${CX + w},${EYE + 11} ${CX + j + 1},${chin - 9} ${CX + j * 0.7},${chin - 4}C${CX + j * 0.42},${chin} ${CX + 4},${chin} ${CX},${chin}C${CX - 4},${chin} ${CX - j * 0.42},${chin} ${CX - j * 0.7},${chin - 4}C${CX - j - 1},${chin - 9} ${CX - w},${EYE + 11} ${CX - w},${EYE - 1}C${CX - w},${T + 9} ${CX - w * 0.62},${T} ${CX},${T}Z`;
}
/** Haarkappe: Außenkante mit Höhe `up` und Breite `out`, dazu eine frei gezeichnete Haaransatz-Linie. */
const cap = ({ L, R, T }, up, out, low, hairline) => d`M${L - 1},${low}C${L - out - 1},${T + 9} ${L + 3},${T - up} ${CX},${T - up}C${R - 3},${T - up} ${R + out + 1},${T + 9} ${R + 1},${low}${hairline}Z`;
const curls = (x, y, r, from, to, count, size) => Array.from({ length: count }, (_, i) => { const a = lerp(from, to, i / (count - 1)); return ring(x + Math.cos(a) * r, y + Math.sin(a) * r, size); }).join('');

/** back: hinter Hals und Schultern, front: über der Stirn, over: Strähnen vor den Schultern. */
const STYLES = {
  bald: () => ({}),
  crop: (g) => ({ front: cap(g, 6, 2.4, EYE + 3, d`L${g.R - 1.8},${EYE - 1}C${g.R - 1.8},${g.T + 14} ${g.R - 3},${g.T + 11} ${g.R - 6},${g.T + 10}C56,${g.T + 7.5} 45,${g.T + 8} ${g.L + 6},${g.T + 10}C${g.L + 3},${g.T + 11} ${g.L + 1.8},${g.T + 14} ${g.L + 1.8},${EYE - 1}`) }),
  part: (g) => ({ front: d`M${g.L - 1},${EYE + 3}C${g.L - 4},${g.T + 9} ${g.L + 1},${g.T - 2} ${g.L + 9},${g.T - 4}C50,${g.T - 10} ${g.R + 2},${g.T - 7} ${g.R + 3.6},${g.T + 6}C${g.R + 4},${g.T + 14} ${g.R + 2},${EYE - 4} ${g.R + 1},${EYE + 3}L${g.R - 1.8},${EYE - 2}C${g.R - 1.6},${g.T + 16} ${g.R - 4},${g.T + 12} ${g.R - 8},${g.T + 11}C53,${g.T + 10} ${g.L + 12},${g.T + 8} ${g.L + 9},${g.T + 3}C${g.L + 8},${g.T + 9} ${g.L + 2},${g.T + 12} ${g.L + 1.8},${EYE - 1}Z` }),
  quiff: (g) => ({ front: d`M${g.L - 1},${EYE + 2}C${g.L - 3.4},${g.T + 8} ${g.L - 1},${g.T} ${g.L + 5},${g.T - 3}C${g.L + 7},${g.T - 12} ${g.R - 9},${g.T - 14} ${g.R - 1},${g.T - 8}C${g.R + 5},${g.T - 3} ${g.R + 3},${g.T + 10} ${g.R + 1},${EYE + 2}L${g.R - 1.8},${EYE - 3}C${g.R - 2},${g.T + 13} ${g.R - 5},${g.T + 9} ${g.R - 10},${g.T + 8.5}C50,${g.T + 8} ${g.L + 10},${g.T + 11} ${g.L + 5},${g.T + 9}C${g.L + 2},${g.T + 12} ${g.L + 1.8},${g.T + 16} ${g.L + 1.8},${EYE - 3}Z` }),
  slick: (g) => ({ front: cap(g, 4, 1.6, EYE + 2, d`L${g.R - 1.6},${EYE - 4}C${g.R - 2},${g.T + 10} ${g.R - 5},${g.T + 4.5} ${g.R - 8},${g.T + 4}C56,${g.T + 4} 53,${g.T + 8} ${CX},${g.T + 8}C47,${g.T + 8} 44,${g.T + 4} ${g.L + 8},${g.T + 4}C${g.L + 5},${g.T + 4.5} ${g.L + 2},${g.T + 10} ${g.L + 1.6},${EYE - 4}`) }),
  buzz: (g) => ({ soft: true, front: cap(g, 1.8, 0.2, EYE - 1, d`L${g.R - 0.8},${EYE - 5}C${g.R - 3},${g.T + 12} ${g.R - 6},${g.T + 9} ${CX},${g.T + 8.5}C${g.L + 6},${g.T + 9} ${g.L + 3},${g.T + 12} ${g.L + 0.8},${EYE - 5}`) }),
  tufts: (g) => ({ front: [1, -1].map((k) => d`M${CX + k * (g.w + 2)},${EYE + 6}C${CX + k * (g.w + 5)},${EYE - 6} ${CX + k * (g.w + 3)},${g.T + 10} ${CX + k * (g.w - 1.4)},${g.T + 8}C${CX + k * (g.w - 0.4)},${g.T + 14} ${CX + k * (g.w - 2)},${EYE - 5} ${CX + k * (g.w - 1.4)},${EYE + 3}Z`).join('') }),
  short: (g) => ({ front: cap(g, 7, 3, EYE + 5, d`L${g.R - 1.6},${EYE - 1}C${g.R - 2},${g.T + 16} ${g.R - 4},${g.T + 13} ${g.R - 6},${g.T + 9}C57,${g.T + 14} ${g.L + 13},${g.T + 17} ${g.L + 3},${g.T + 15}C${g.L + 2},${g.T + 19} ${g.L + 1.6},${EYE - 3} ${g.L + 1.4},${EYE + 2}`) }),
  mop: (g) => ({ front: cap(g, 9, 4.6, EYE + 4, d`L${g.R - 1.6},${EYE - 3}C${g.R - 2},${g.T + 15} ${g.R - 5},${g.T + 13} ${g.R - 6},${g.T + 10}Q${g.R - 11},${g.T + 17.5} ${CX + 1},${g.T + 17.5}Q${CX + 4},${g.T + 14.5} ${CX + 3.4},${g.T + 11.5}Q${CX - 4},${g.T + 18.5} ${g.L + 6},${g.T + 17.5}Q${g.L + 9},${g.T + 14.5} ${g.L + 8.4},${g.T + 11.5}Q${g.L + 3},${g.T + 15} ${g.L + 1.6},${EYE - 2}`) }),
  curly: (g) => ({ front: curls(CX, g.T + 13, g.w + 0.5, Math.PI * 0.94, Math.PI * 2.06, 9, 5.8) + cap(g, 5, 1, EYE - 4, d`L${g.R - 2},${EYE - 6}C${g.R - 4},${g.T + 13} ${g.R - 7},${g.T + 10} ${CX},${g.T + 10}C${g.L + 7},${g.T + 10} ${g.L + 4},${g.T + 13} ${g.L + 2},${EYE - 6}`) }),
  afro: (g) => ({ back: ring(CX, g.T + 11, g.w + 11.5, g.w + 10), front: cap(g, 7, 3, EYE - 2, d`L${g.R - 1},${EYE - 6}C${g.R - 3},${g.T + 13} ${g.R - 7},${g.T + 9} ${CX},${g.T + 9}C${g.L + 7},${g.T + 9} ${g.L + 3},${g.T + 13} ${g.L + 1},${EYE - 6}`) }),
  bob: (g) => ({
    back: d`M${g.L - 6},${g.chin - 2}C${g.L - 9},${g.T + 14} ${g.L - 5},${g.T - 8} ${CX},${g.T - 8}C${g.R + 5},${g.T - 8} ${g.R + 9},${g.T + 14} ${g.R + 6},${g.chin - 2}C${g.R},${g.chin + 5} ${g.L},${g.chin + 5} ${g.L - 6},${g.chin - 2}Z`,
    front: cap(g, 7.5, 4.4, EYE + 13, d`C${g.R - 0.5},${EYE + 4} ${g.R - 1},${g.T + 17} ${g.R - 7},${g.T + 6}C54,${g.T + 13} ${g.L + 9},${g.T + 15} ${g.L + 2.4},${EYE - 4}C${g.L + 0.5},${EYE + 2} ${g.L + 0.6},${EYE + 8} ${g.L - 1},${EYE + 13}`),
  }),
  fringe: (g) => ({
    back: d`M${g.L - 5},${g.chin}C${g.L - 9},${g.T + 14} ${g.L - 5},${g.T - 8} ${CX},${g.T - 8}C${g.R + 5},${g.T - 8} ${g.R + 9},${g.T + 14} ${g.R + 5},${g.chin}C${g.R},${g.chin + 5} ${g.L},${g.chin + 5} ${g.L - 5},${g.chin}Z`,
    front: cap(g, 7.5, 4, EYE + 14, d`C${g.R - 0.5},${EYE + 5} ${g.R - 1},${EYE} ${g.R - 1.8},${EYE - 6}Q${CX},${EYE - 10.5} ${g.L + 1.8},${EYE - 6}C${g.L + 1},${EYE} ${g.L + 0.5},${EYE + 5} ${g.L - 1},${EYE + 14}`),
  }),
  long: (g) => ({
    back: d`M${g.L - 7},96C${g.L - 10},70 ${g.L - 10},${g.T - 8} ${CX},${g.T - 8}C${g.R + 10},${g.T - 8} ${g.R + 10},70 ${g.R + 7},96Z`,
    front: cap(g, 7.5, 4, EYE + 16, d`C${g.R},${EYE + 6} ${g.R - 0.5},${g.T + 17} ${g.R - 5},${g.T + 11}C${g.R - 9},${g.T + 7} 53,${g.T + 5} 51,${g.T + 1}C47,${g.T + 6} ${g.L + 9},${g.T + 8} ${g.L + 5},${g.T + 12}C${g.L + 0.5},${g.T + 17} ${g.L},${EYE + 6} ${g.L - 1},${EYE + 16}`),
    over: d`M${g.L - 3},${g.chin - 8}C${g.L - 8},${g.chin + 6} ${g.L - 5},${g.chin + 14} ${g.L - 4},${g.chin + 28}L${g.L + 7},${g.chin + 28}C${g.L + 7},${g.chin + 16} ${g.L + 6},${g.chin + 4} ${g.L + 1},${g.chin - 8}Z`,
  }),
  waves: (g) => ({
    back: d`M${g.L - 6},${g.chin + 10}C${g.L - 13},${g.chin} ${g.L - 4},${EYE + 10} ${g.L - 9},${EYE}C${g.L - 11},${g.T + 6} ${g.L},${g.T - 9} ${CX},${g.T - 9}C${g.R},${g.T - 9} ${g.R + 11},${g.T + 6} ${g.R + 9},${EYE}C${g.R + 4},${EYE + 10} ${g.R + 13},${g.chin} ${g.R + 6},${g.chin + 10}C${g.R - 2},${g.chin + 14} ${g.L + 2},${g.chin + 14} ${g.L - 6},${g.chin + 10}Z`,
    front: d`M${g.L - 2},${EYE + 16}C${g.L - 8},${EYE + 6} ${g.L - 4},${g.T + 14} ${g.L - 4},${g.T + 9}C${g.L - 3},${g.T - 3} ${g.L + 8},${g.T - 8.5} ${CX},${g.T - 8.5}C${g.R - 3},${g.T - 8.5} ${g.R + 5},${g.T - 1} ${g.R + 4.5},${g.T + 10}C${g.R + 4},${g.T + 17} ${g.R + 8},${EYE + 7} ${g.R + 2},${EYE + 16}C${g.R},${EYE + 6} ${g.R + 1},${g.T + 17} ${g.R - 4},${g.T + 12}C${g.R - 8},${g.T + 9} ${g.L + 13},${g.T + 9} ${g.L + 10},${g.T + 2}C${g.L + 8},${g.T + 10} ${g.L + 1},${g.T + 12} ${g.L + 1},${EYE}C${g.L + 1},${EYE + 6} ${g.L},${EYE + 11} ${g.L - 2},${EYE + 16}Z`,
  }),
  bun: (g) => ({ back: ring(CX + 1, g.T - 7, 8.6, 7.8), front: cap(g, 5, 2, EYE + 1, d`L${g.R - 1.4},${EYE - 4}C${g.R - 3},${g.T + 11} ${g.R - 8},${g.T + 6} ${CX},${g.T + 6}C${g.L + 8},${g.T + 6} ${g.L + 3},${g.T + 11} ${g.L + 1.4},${EYE - 4}`) }),
  knot: (g) => ({ back: ring(g.R + 1, g.chin - 8, 8), front: cap(g, 6, 2.6, EYE + 4, d`L${g.R - 1},${EYE - 3}C${g.R - 2},${g.T + 14} ${g.R - 7},${g.T + 9} 54,${g.T + 3}C48,${g.T + 11} ${g.L + 6},${g.T + 11} ${g.L + 1.2},${EYE - 2}`) }),
  tail: (g) => ({ back: d`M${g.R - 10},${g.T - 1}C${g.R + 8},${g.T - 8} ${g.R + 17},${g.T + 14} ${g.R + 11},${g.T + 46}C${g.R + 8},${g.T + 52} ${g.R + 3},${g.T + 44} ${g.R + 3},${g.T + 30}Z`, front: cap(g, 5.4, 2.2, EYE + 2, d`L${g.R - 1.4},${EYE - 4}C${g.R - 3},${g.T + 12} ${g.R - 7},${g.T + 8} 55,${g.T + 8}C47,${g.T + 12} ${g.L + 5},${g.T + 11} ${g.L + 1.4},${EYE - 3}`) }),
  braid: (g) => ({
    front: cap(g, 6.4, 3, EYE + 6, d`L${g.R - 1.2},${EYE - 2}C${g.R - 2},${g.T + 14} ${g.R - 7},${g.T + 10} 55,${g.T + 2}C48,${g.T + 11} ${g.L + 5},${g.T + 12} ${g.L + 1},${EYE}`),
    over: [0, 1, 2, 3].map((i) => ring(g.L - 1.5 + i * 0.9, g.chin - 7 + i * 7.6, 5.4 - i * 0.5, 4.9)).join('') + ring(g.L + 2.6, g.chin + 23, 3, 4.6),
    tie: [g.L + 2.4, g.chin + 19],
  }),
  perm: (g) => ({ back: curls(CX, g.T + 17, g.w + 4, Math.PI * 0.72, Math.PI * 2.28, 12, 7), front: curls(CX, g.T + 14, g.w - 0.5, Math.PI * 0.98, Math.PI * 2.02, 8, 6.4) }),
  scarf: (g) => ({
    cloth: true,
    back: d`M${g.L - 8},88C${g.L - 9},64 ${g.L - 9},${g.T - 9} ${CX},${g.T - 9}C${g.R + 9},${g.T - 9} ${g.R + 9},64 ${g.R + 8},88Z`,
    front: d`M${g.L - 5.5},${EYE + 16}C${g.L - 7},${g.T + 6} ${g.L + 2},${g.T - 8} ${CX},${g.T - 8}C${g.R - 2},${g.T - 8} ${g.R + 7},${g.T + 6} ${g.R + 5.5},${EYE + 16}C${g.R + 4},${g.chin + 9} ${CX + 9},${g.chin + 13} ${CX},${g.chin + 13}C${CX - 9},${g.chin + 13} ${g.L - 4},${g.chin + 9} ${g.L - 5.5},${EYE + 16}ZM${CX},${g.T + 7}C${g.L + 5},${g.T + 7} ${g.L + 0.6},${g.T + 16} ${g.L + 0.6},${EYE + 1}C${g.L + 0.6},${EYE + 12} ${g.L + 6},${g.chin - 1.5} ${CX},${g.chin - 1.5}C${g.R - 6},${g.chin - 1.5} ${g.R - 0.6},${EYE + 12} ${g.R - 0.6},${EYE + 1}C${g.R - 0.6},${g.T + 16} ${g.R - 5},${g.T + 7} ${CX},${g.T + 7}Z`,
    fold: d`M${g.L - 3},${EYE + 16}C${g.L + 6},${g.chin + 6} ${CX + 8},${g.chin + 6} ${g.R + 2},${EYE + 22}`,
  }),
};

function beard(kind, g, color, skin, turn) {
  const { L, R, chin } = g, aside = { transform: `translate(${turn * 1.7} -0.4)` }, moustache = (k) => d`M${CX},${EYE + 12.2}C${CX - 4},${EYE + 10} ${CX - 8 * k},${EYE + 11.5} ${CX - 9.5 * k},${EYE + 14.5 + k}C${CX - 6},${EYE + 15.6} ${CX - 3},${EYE + 16 + k * 0.4} ${CX},${EYE + 14.4}C${CX + 3},${EYE + 16 + k * 0.4} ${CX + 6},${EYE + 15.6} ${CX + 9.5 * k},${EYE + 14.5 + k}C${CX + 8 * k},${EYE + 11.5} ${CX + 4},${EYE + 10} ${CX},${EYE + 12.2}Z`;
  const full = (low) => d`M${L - 0.6},${EYE + 1}C${L - 0.6},${EYE + 17} ${L + 3},${chin + low} ${CX},${chin + low}C${R - 3},${chin + low} ${R + 0.6},${EYE + 17} ${R + 0.6},${EYE + 1}C${R - 1.6},${EYE + 7} ${R - 3},${EYE + 11.5} ${R - 7},${EYE + 11.5}C${CX + 5},${EYE + 11} ${CX + 3},${EYE + 11} ${CX},${EYE + 11.8}C${CX - 3},${EYE + 11} ${CX - 5},${EYE + 11} ${L + 7},${EYE + 11.5}C${L + 3},${EYE + 11.5} ${L + 1.6},${EYE + 7} ${L - 0.6},${EYE + 1}Z`;
  if (kind === 'stubble') return path(full(0), color, { opacity: 0.24 });
  if (kind === 'full') return s('g', {}, shaded(full(4), color, dark(color, 0.2), -4, -1), s('ellipse', { cx: CX + turn * 1.9, cy: EYE + 16.6, rx: 6.6, ry: 3, fill: skin[1] }));
  if (kind === 'short') return s('g', {}, shaded(full(1.2), color, dark(color, 0.2), -4, -1), s('ellipse', { cx: CX + turn * 1.9, cy: EYE + 16.6, rx: 7, ry: 3.2, fill: skin[1] }));
  if (kind === 'goatee') return s('g', aside, path(d`M${CX - 6},${EYE + 21.4}C${CX - 5},${chin + 5} ${CX + 5},${chin + 5} ${CX + 6},${EYE + 21.4}C${CX + 3},${EYE + 22.8} ${CX - 3},${EYE + 22.8} ${CX - 6},${EYE + 21.4}Z`, color), path(moustache(0.72), color));
  if (kind === 'walrus') return path(moustache(1.18), color, aside);
  if (kind === 'moustache') return path(moustache(0.86), color, aside);
  // Kaiserbart: Koteletten bis zum Schnauzer, Kinn frei
  if (kind === 'chops') return s('g', {}, [1, -1].map((k) => shaded(d`M${CX + k * (g.w + 0.8)},${EYE + 1}C${CX + k * (g.w + 6)},${EYE + 11} ${CX + k * (g.w + 3)},${chin - 1} ${CX + k * 9.5},${chin + 1}C${CX + k * 8.5},${chin - 4} ${CX + k * 9},${EYE + 18.5} ${CX + k * 7},${EYE + 15.5}C${CX + k * 10},${EYE + 13} ${CX + k * (g.w - 3)},${EYE + 11} ${CX + k * (g.w - 1.6)},${EYE + 1}Z`, color, dark(color, 0.16), -2.4, -1)), path(moustache(1.14), color, aside));
  return null;
}

function hat(kind, g, color, band) {
  const { L, R, T } = g;
  if (kind === 'hut') return s('g', {},
    shaded(d`M${L + 1},${T + 6}C${L + 1},${T - 8} ${L + 6},${T - 15} ${CX - 6},${T - 14}C${CX - 2},${T - 11.5} ${CX + 2},${T - 11.5} ${CX + 6},${T - 14}C${R - 6},${T - 15} ${R - 1},${T - 8} ${R - 1},${T + 6}Z`, color, dark(color), -6, 0),
    path(d`M${L + 0.8},${T + 6}C${L + 0.8},${T + 3} ${L + 1},${T + 1} ${L + 1.3},${T - 1}Q${CX},${T + 3} ${R - 1.3},${T - 1}C${R - 1},${T + 1} ${R - 0.8},${T + 3} ${R - 0.8},${T + 6}Z`, band),
    shaded(d`M${L - 10},${T + 5}C${L - 2},${T + 3} ${R + 2},${T + 3} ${R + 10},${T + 5}C${R + 6},${T + 12} ${L - 6},${T + 12} ${L - 10},${T + 5}Z`, light(color, 0.1), dark(color, 0.18), -8, 0));
  if (kind === 'haube') return s('g', {}, shaded(d`M${L - 2},${T + 9}C${L - 5},${T - 7} ${CX - 10},${T - 12} ${CX},${T - 12}C${CX + 10},${T - 12} ${R + 5},${T - 7} ${R + 2},${T + 9}Z`, color, dark(color), -6, 0),
    shaded(d`M${L - 3.4},${T + 5}Q${CX},${T + 0.5} ${R + 3.4},${T + 5}Q${R + 4.6},${T + 8.5} ${R + 3},${T + 12}Q${CX},${T + 8} ${L - 3},${T + 12}Q${L - 4.6},${T + 8.5} ${L - 3.4},${T + 5}Z`, band, dark(band), -7, 0), [-12, -4, 4, 12].map((x) => line(d`M${CX + x},${T + 3.6 + Math.abs(x) * 0.09}v4.6`, dark(band, 0.16), 1)));
  if (kind === 'helm') return s('g', {}, shaded(d`M${L - 2},${T + 8}C${L - 3},${T - 7} ${CX - 10},${T - 12} ${CX},${T - 12}C${CX + 10},${T - 12} ${R + 3},${T - 7} ${R + 2},${T + 8}Z`, color, dark(color, 0.18), -6, 0),
    path(d`M${CX - 4},${T + 6}V${T - 11.6}Q${CX},${T - 14.6} ${CX + 4},${T - 11.6}V${T + 6}Z`, light(color, 0.4)), shaded(d`M${L - 5},${T + 7}Q${CX},${T + 1} ${R + 5},${T + 7}Q${R + 4},${T + 11} ${R + 1},${T + 11}Q${CX},${T + 7} ${L - 1},${T + 11}Q${L - 4},${T + 11} ${L - 5},${T + 7}Z`, light(color, 0.18), dark(color, 0.12), -8, 0));
  if (kind === 'kappe') return s('g', {}, shaded(d`M${L - 3},${T + 8}C${L - 8},${T - 3} ${L + 5},${T - 10} ${CX},${T - 9}C${R - 3},${T - 9} ${R + 7},${T - 3} ${R + 3},${T + 8}Z`, color, dark(color), -6, 0), path(d`M${L + 0.5},${T + 8}Q${CX},${T + 2.5} ${R - 0.5},${T + 8}Q${R - 2},${T + 13} ${CX},${T + 11}Q${L + 2},${T + 13} ${L + 0.5},${T + 8}Z`, dark(color, 0.34)));
  if (kind === 'backhaube') return s('g', {}, shaded(d`M${L},${T + 5}C${L - 11},${T - 4} ${L - 3},${T - 17} ${CX - 8},${T - 13}C${CX - 4},${T - 20} ${CX + 7},${T - 20} ${CX + 9},${T - 13}C${R + 3},${T - 16} ${R + 10},${T - 4} ${R},${T + 5}Z`, '#ffffff', '#cfd6e2', -5, 0), shaded(d`M${L - 0.6},${T + 3}Q${CX},${T - 1.5} ${R + 0.6},${T + 3}V${T + 10}Q${CX},${T + 5.5} ${L - 0.6},${T + 10}Z`, '#eef1f6', '#c4ccda', -7, 0));
  return null;
}

function glasses(kind, x, dx, g, color) {
  const lens = { fill: '#ffffff', 'fill-opacity': 0.22, stroke: color, 'stroke-width': kind === 'half' ? 1.2 : 1.7, 'stroke-linejoin': 'round' };
  const one = (k) => { const cx = x + k * dx; return kind === 'square' ? s('rect', { x: cx - 6, y: EYE - 4.6, width: 12, height: 9.6, rx: 2.4, ...lens }) : kind === 'half' ? s('path', { d: d`M${cx - 5.4},${EYE + 3.4}H${cx + 5.4}C${cx + 5.4},${EYE + 9.6} ${cx - 5.4},${EYE + 9.6} ${cx - 5.4},${EYE + 3.4}Z`, ...lens }) : kind === 'cat' ? s('path', { d: d`M${cx - k * 5.4},${EYE - 3.4}L${cx + k * 7.6},${EYE - 5.6}C${cx + k * 7},${EYE + 6.6} ${cx - k * 5.4},${EYE + 7} ${cx - k * 5.4},${EYE - 3.4}Z`, ...lens }) : s('circle', { cx, cy: EYE + 0.4, r: 5.9, ...lens }); };
  const y = kind === 'half' ? EYE + 4 : EYE - 0.6, inner = dx - (kind === 'round' ? 5.9 : 5.6);
  return s('g', {}, one(-1), one(1), line(d`M${x - inner},${y}Q${x},${y - 1.8} ${x + inner},${y}`, color, 1.5), line(d`M${x - dx - 6},${y - 0.6}L${g.L},${EYE - 1}M${x + dx + 6},${y - 0.6}L${g.R},${EYE - 1}`, color, 1.4));
}

// ── Kleidung ────────────────────────────────────────────────────────────────

function torso(look, g, skin) {
  const { clothes, main, accent = '#f4f1ea' } = look, nw = g.neck, sw = look.fem ? 33 : 38;
  const body = d`M${CX - sw - 3},130L${CX - sw - 2},104C${CX - sw},91 ${CX - sw + 8},85.5 ${CX - 14},81.5L${CX - nw},76.5Q${CX},86 ${CX + nw},76.5L${CX + 14},81.5C${CX + sw - 8},85.5 ${CX + sw},91 ${CX + sw + 2},104L${CX + sw + 3},130Z`;
  const out = s('g', {});
  const wear = (color, inside) => out.append(shaded(body, color, dark(color, 0.2), -9, 0, inside));
  const vee = (deep, color, wide = nw + 1) => path(d`M${CX - wide},76L${CX},${deep}L${CX + wide},76Q${CX},83 ${CX - wide},76Z`, color);
  const skinVee = (deep) => path(d`M${CX - nw - 0.6},75L${CX},${deep}L${CX + nw + 0.6},75Z`, skin[1]);
  const collar = (color, len = 9, spread = 9) => [1, -1].map((k) => path(d`M${CX + k * (nw - 0.6)},74.5L${CX + k * (nw + 3)},78L${CX + k * spread},${78 + len}L${CX},83.5Z`, k > 0 ? dark(color, 0.1) : color));
  const lapels = (color, deep = 100) => [1, -1].map((k) => path(d`M${CX + k * (nw + 1.5)},76.5L${CX + k * (nw + 9)},83L${CX + k * (nw + 7)},88L${CX + k * (nw + 9.5)},90L${CX},${deep}L${CX + k * 1},${deep - 5}Z`, k > 0 ? dark(color, 0.34) : dark(color, 0.14)));
  const buttons = (color, from = 90, x = CX) => [0, 1].map((i) => s('circle', { cx: x, cy: from + i * 7, r: 1.1, fill: color }));
  const neckline = (r) => path(ring(CX, 77, r, 6), skin[1]);
  ({
    tee: () => wear(main, [neckline(nw + 3)]),
    stripes: () => wear(main, [[86.5, 92, 97.5].map((y) => line(d`M8,${y + 2}Q${CX},${y - 1.5} 92,${y + 2}`, accent, 2.2)), neckline(nw + 4)]),
    sweater: () => { wear(main, [vee(80, accent)]); out.append(line(d`M${CX - nw - 2},77.5Q${CX},88.5 ${CX + nw + 2},77.5`, dark(main, 0.14), 4, { 'stroke-linecap': 'butt' }), ...collar(accent, 5, 8)); },
    turtle: () => { wear(main); out.append(shaded(d`M${CX - nw - 2},71Q${CX},76 ${CX + nw + 2},71L${CX + nw + 3.4},82Q${CX},88 ${CX - nw - 3.4},82Z`, light(main, 0.1), dark(main, 0.16), -5, 0)); },
    shirt: () => { wear(main, [skinVee(85), line(d`M${CX},85V104`, dark(main, 0.18), 1.2)]); out.append(...collar(light(main, 0.26)), ...buttons(dark(main, 0.4))); },
    cardigan: () => { wear(accent, [skinVee(84)]); out.append(...collar(light(accent, 0.3), 6, 8), ...[1, -1].map((k) => shaded(d`M${CX + k * (nw + 1)},77.5L${CX + k * 14},81.5C${CX + k * (sw - 8)},85.5 ${CX + k * sw},91 ${CX + k * (sw + 2)},104H${CX + k * 1.5}V96Z`, main, dark(main, 0.2), -9, 0)), ...buttons(light(main, 0.5), 97)); },
    suit: () => {
      wear(main, [vee(103, accent, nw + 3)]);
      if (look.tie) out.append(path(d`M${CX - 2.6},83.5H${CX + 2.6}L${CX + 1.8},87L${CX + 3.6},100L${CX},104L${CX - 3.6},100L${CX - 1.8},87Z`, look.tie));
      out.append(...lapels(main), ...collar(light(accent, 0.5), 6, 6.5));
    },
    blazer: () => { wear(main, [vee(103, accent, nw + 4), skinVee(88)]); out.append(...lapels(main)); },
    hoodie: () => { wear(main); out.append(shaded(d`M${CX - 17},84C${CX - 17},74 ${CX - 10},72 ${CX - nw},73Q${CX},90 ${CX + nw},73C${CX + 10},72 ${CX + 17},74 ${CX + 17},84C${CX + 9},93 ${CX - 9},93 ${CX - 17},84Z`, light(main, 0.12), dark(main, 0.18), -6, 0), line(d`M${CX - 4.5},88V96M${CX + 4.5},88V95`, accent, 1.5)); },
    janker: () => { wear(main, [vee(98, accent, nw + 3)]); out.append(...lapels(main).map((el, i) => { el.setAttribute('fill', i ? '#3f6b4c' : '#33573e'); return el; }), ...collar(light(accent, 0.5), 7, 7), path(d`M${CX - 1.8},83L${CX - 7},80.4V87.4ZM${CX + 1.8},83L${CX + 7},80.4V87.4Z`, look.tie ?? '#8d2f2a')); },
    robe: () => { wear('#262936', [vee(94, '#f6f4ee', nw + 2)]); out.append(...[1, -1].map((k) => path(d`M${CX + k * (nw + 1)},76L${CX + k * (nw + 8)},79.5C${CX + k * (nw + 8)},90 ${CX + k * 8},98 ${CX + k * 6},104H${CX + k * 0.5}V95Z`, k > 0 ? '#4b2f66' : '#5f3d80')), ...collar('#ffffff', 5, 6)); },
    vest: () => { wear(main, [neckline(nw + 2)]); out.append(...[1, -1].map((k) => shaded(d`M${CX + k * 10},80.5L${CX + k * 22},84.5C${CX + k * 25},92 ${CX + k * 25},98 ${CX + k * 25},104H${CX + k * 2}L${CX + k * 3},94Z`, '#ef7d2d', '#cf6220', -6, 0, [path(d`M${CX + k * 26},92.5H${CX}V97H${CX + k * 26}Z`, '#f3f0df')]))); },
    coat: () => { wear('#f7f8fa', [vee(100, accent, nw + 3)]); out.append(...lapels('#e4e8ef'), ...(look.stethoscope ? [line(d`M${CX - 12},80C${CX - 13},92 ${CX - 6},97 ${CX - 6},97M${CX + 12},80C${CX + 13},90 ${CX + 9},93 ${CX + 9},95`, '#2f3b52', 1.8), s('circle', { cx: CX + 9, cy: 96.5, r: 2.4, fill: '#8a94a6' })] : [])); },
    dirndl: () => { wear(accent, [neckline(nw + 6)]); out.append(shaded(d`M${CX - 24},104L${CX - 21},84L${CX - 14},82L${CX - 10},92Q${CX},95 ${CX + 10},92L${CX + 14},82L${CX + 21},84L${CX + 24},104Z`, main, dark(main, 0.2), -8, 0), ...buttons(light(main, 0.6), 97)); },
  }[clothes] ?? (() => wear(main)))();
  if (look.pearls) out.append(...Array.from({ length: 7 }, (_, i) => { const a = lerp(Math.PI * 0.86, Math.PI * 0.14, i / 6); return s('circle', { cx: n(CX + Math.cos(a) * (nw + 2.6)), cy: n(76.5 + Math.sin(a) * 7.6), r: 1.7, fill: '#fbf6ea', stroke: '#cdbf9f', 'stroke-width': 0.4 }); }));
  if (look.badge) out.append(line(d`M${CX - 9},79L${CX - 1},97M${CX + 9},79L${CX + 1},97`, look.badge, 1.8), s('rect', { x: CX - 5, y: 95, width: 10, height: 12, rx: 1.6, fill: '#fff', stroke: look.badge, 'stroke-width': 1 }));
  if (look.shawl) out.append(shaded(d`M${CX - nw - 5},75Q${CX},83 ${CX + nw + 5},75L${CX + nw + 6},83Q${CX},92 ${CX - nw - 6},83Z`, look.shawl, dark(look.shawl), -5, 0), path(d`M${CX - 9},84L${CX - 3},86L${CX - 5},101H${CX - 13}Z`, dark(look.shawl, 0.1)));
  return out;
}

/** Stimmung 0..100 → −1..1; 42 ist neutral, damit der Standardwert 60 schon freundlich wirkt. */
const feeling = (mood) => (mood < 42 ? (mood - 42) / 42 : (mood - 42) / 58);

// ── Gesicht ─────────────────────────────────────────────────────────────────

function face(look, g, skin, mood) {
  const m = feeling(mood), glad = Math.max(0, m), sour = Math.max(0, -m), x = CX + look.turn * 1.7, ink = '#231f2e', dx = look.eyes ?? 7.4;
  const out = s('g', {}), browInk = look.browColor ?? (look.bald ? dark(skin[1], 0.4) : dark(look.hairColor, look.age > 0.7 ? 0.08 : 0.2));
  // Wangen, Nase
  for (const k of [-1, 1]) out.append(s('ellipse', { cx: x + k * (dx + 3.4), cy: EYE + 9, rx: 3.9, ry: 2.6, fill: skin[2], opacity: n(0.26 + glad * 0.36) }));
  if (look.freckles) for (const k of [-1, 1]) for (const [a, b] of [[8, 7], [10.5, 8.5], [6.8, 9.4]]) out.append(s('circle', { cx: x + k * a, cy: EYE + b, r: 0.65, fill: skin[2] }));
  const nx = CX + look.turn * 2.6;
  out.append({
    button: () => path(d`M${nx - 2.8},${EYE + 9.4}C${nx - 2},${EYE + 12} ${nx + 3.4},${EYE + 12} ${nx + 3.6},${EYE + 9}C${nx + 3},${EYE + 7.2} ${nx + 1},${EYE + 6.6} ${nx + 0.6},${EYE + 5}C${nx + 0.2},${EYE + 8} ${nx - 1.6},${EYE + 8} ${nx - 2.8},${EYE + 9.4}Z`, skin[1]),
    long: () => path(d`M${nx - 0.4},${EYE - 1}C${nx + 1},${EYE + 4} ${nx + 4.6},${EYE + 7.6} ${nx + 4.2},${EYE + 10.4}C${nx + 3.6},${EYE + 13} ${nx - 1.6},${EYE + 12.4} ${nx - 2.6},${EYE + 10.8}C${nx - 0.6},${EYE + 10} ${nx + 0.4},${EYE + 5} ${nx - 0.4},${EYE - 1}Z`, skin[1]),
    broad: () => path(d`M${nx - 4},${EYE + 9.6}C${nx - 3},${EYE + 12.8} ${nx + 4},${EYE + 12.8} ${nx + 4.8},${EYE + 9.4}C${nx + 4.2},${EYE + 7} ${nx + 1.4},${EYE + 7} ${nx + 0.6},${EYE + 3}C${nx + 0.4},${EYE + 7.6} ${nx - 2.4},${EYE + 7.6} ${nx - 4},${EYE + 9.6}Z`, skin[1]),
  }[look.nose]());
  // Augen: Ovale mit Glanzpunkt, Lid senkt sich bei Ärger, Unterlid hebt sich beim Lachen
  const ry = 2.75 - sour * 0.55 - glad * 0.35;
  for (const k of [-1, 1]) {
    const ex = x + k * dx;
    out.append(s('ellipse', { cx: ex, cy: EYE + 0.4, rx: 2.15, ry: n(ry), fill: ink }), s('circle', { cx: ex - 0.8, cy: n(EYE - 0.5), r: 0.72, fill: '#fff' }));
    if (glad > 0.35) out.append(path(d`M${ex - 3.4},${EYE + 4.6}Q${ex},${EYE + 3.4 - glad * 1.9} ${ex + 3.4},${EYE + 4.6}Z`, skin[k > 0 ? 1 : 0], { opacity: k > 0 ? 0.55 : 1 }));
    if (look.lashes) out.append(line(d`M${ex - k * 2.2},${EYE - 1.6}Q${ex + k * 0.8},${EYE - 3.6} ${ex + k * 3.7},${EYE - 1.9}`, ink, 1.25));
    if (look.age > 0.62) out.append(line(d`M${ex - 2.6},${EYE + 4.8}Q${ex},${EYE + 6} ${ex + 2.8},${EYE + 4.6}`, skin[1], 1));
    // Brauen
    const by = EYE - 7.1 - glad * 1.1 + sour * 1.1, inner = by + sour * 1.9 - glad * 0.2 + (look.brow ?? 0), outer = by - sour * 0.7 + 0.9;
    out.append(line(d`M${ex - k * 3.6},${inner}Q${ex + k * 0.6},${by - 1.7 - glad * 0.8 + sour * 1.4 - (k > 0 ? look.smirk ?? 0 : 0) * 2} ${ex + k * 4.4},${outer}`, browInk, look.browWidth ?? 1.9));
  }
  if (look.age > 0.62) for (const k of [-1, 1]) out.append(line(d`M${x + k * 5.6},${EYE + 11}Q${x + k * 8.4},${EYE + 13} ${x + k * 8.6},${EYE + 16}`, skin[1], 1.1));
  if (look.age > 0.75) out.append(line(d`M${x - 5},${EYE - 13}Q${x},${EYE - 14.2} ${x + 5},${EYE - 13}`, skin[1], 1.1));
  return out;
}
function mouth(look, skin, mood) {
  const m = feeling(mood), hairy = ['moustache', 'goatee', 'walrus', 'chops'].includes(look.beard) ? 1.7 : 0, x = CX + look.turn * 1.9, y = EYE + 16.4 + hairy - Math.max(0, m) * 0.9 + Math.max(0, -m) * 0.9, w = 5.4 + Math.max(0, m) * 1.7, bend = m * 5 + 0.4, open = Math.max(0, m - 0.42) * 9;
  const lift = (look.smirk ?? 0) * 2.4, lip = look.lips ? look.lips : skin[3];
  const p = d`M${x - w},${y}Q${x},${y + bend} ${x + w},${y - lift}Q${x},${y + bend + open} ${x - w},${y}Z`;
  const g = s('g', {}, path(p, open > 0.6 ? '#7b2a2e' : 'none', { stroke: lip, 'stroke-width': look.lips ? 2.1 : 1.8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  if (open > 1.4) g.append(path(d`M${x - w + 1.5},${y + bend * 0.24}Q${x},${y + bend * 0.98} ${x + w - 1.5},${y + bend * 0.24 - lift}Q${x},${y + bend * 0.98 + open * 0.42} ${x - w + 1.5},${y + bend * 0.24}Z`, '#fff'));
  return g;
}

/** Zeichnet Büste eines fertig bestimmten Aussehens. */
function bust(look, mood) {
  const g = geometry(look), skin = SKIN[look.skin], style = STYLES[look.hat && !['scarf', 'bald', 'bob', 'long', 'waves', 'fringe', 'tufts'].includes(look.hair) ? 'crop' : look.hair](g), hp = headPath(g);
  const hairColor = style.cloth ? look.scarfColor : style.soft ? mix(look.hairColor, skin[0], 0.3) : look.hairColor, hairShade = dark(hairColor, look.age > 0.6 ? 0.14 : 0.3);
  const out = s('g', {});
  if (style.back) out.append(shaded(style.back, dark(hairColor, style.cloth ? 0.1 : 0.16), dark(hairColor, 0.36), -9, 0));
  if (look.clothes === 'hoodie') out.append(path(d`M${CX - 21},86C${CX - 24},66 ${CX - 12},62 ${CX},62C${CX + 12},62 ${CX + 24},66 ${CX + 21},86Z`, dark(look.main, 0.26)));
  out.append(path(d`M${CX - g.neck},60V78Q${CX},90 ${CX + g.neck},78V60Z`, skin[1]), torso(look, g, skin));
  if (style.over) { out.append(shaded(style.over, hairColor, hairShade, -3, 0)); if (style.tie) out.append(s('rect', { x: style.tie[0] - 3.4, y: style.tie[1] - 1.4, width: 6.8, height: 2.8, rx: 1.4, fill: look.accent ?? '#c4573a' })); }
  if (!style.cloth) out.append(s('ellipse', { cx: g.L - 0.6, cy: EYE + 3, rx: 3.4, ry: 4.9, fill: skin[0] }), s('ellipse', { cx: g.R + 0.6, cy: EYE + 3, rx: 3.4, ry: 4.9, fill: skin[1] }));
  if (look.earrings && !style.cloth) for (const e of [g.L - 1.4, g.R + 1.4]) out.append(s('circle', { cx: e, cy: EYE + 9.4, r: 1.7, fill: look.earrings }));
  out.append(shaded(hp, skin[0], skin[1], -4.6, -1.4), face(look, g, skin, mood));
  const b = look.beard && beard(look.beard, g, look.beardColor ?? look.hairColor, skin, look.turn);
  if (b) out.append(b);
  out.append(mouth(look, skin, mood));
  if (['walrus', 'chops', 'moustache'].includes(look.beard)) out.append(beard(look.beard === 'chops' ? 'walrus' : look.beard, g, look.beardColor ?? look.hairColor, skin, look.turn));
  if (look.glasses) out.append(glasses(look.glasses, CX + look.turn * 1.7, look.eyes ?? 7.4, g, look.frame ?? '#2b2f42'));
  if (style.front) out.append(shaded(style.front, hairColor, hairShade, -4, 0));
  if (style.fold) out.append(line(style.fold, dark(hairColor, 0.2), 1.4));
  if (look.hat) out.append(hat(look.hat, g, look.hatColor, look.hatBand ?? '#2b2f42'));
  if (look.feather) out.append(path(d`M${g.R - 5},${g.T + 2}C${g.R},${g.T - 8} ${g.R + 5},${g.T - 15} ${g.R + 11},${g.T - 18}C${g.R + 11},${g.T - 9} ${g.R + 5},${g.T - 1} ${g.R - 2},${g.T + 3}Z`, look.feather), line(d`M${g.R - 3},${g.T + 2}L${g.R + 8},${g.T - 14}`, dark(look.feather, 0.3), 0.8));
  return out;
}

// ── Aussehen aus Zufallszahl und Rolle ──────────────────────────────────────

// Jeder Vorname aus FIRST in tenants.js und jeder Verkäufer aus market.js muss in genau einer Liste stehen, sonst würfelt das Gesicht
const FEMALE = new Set('Anna Sophie Ivana Leyla Katharina Emma Amira Zeynep Magdalena Rosa Nina Maria Hedwig Aleksandra Lena Elif Birgit Theresa Sandra Greta Valentina Renate Nadja Selin Oma Frau Obfrau Eva Lisa Julia Sarah Laura Marie Johanna Barbara Elisabeth Christine Gabriele Ingrid Helga Margarete Brigitte Fatma Ayşe Jelena Milica Petra Claudia Martina Andrea Monika Sabine Fatima Gerlinde Aylin'.split(' '));
const MALE = new Set('Mehmet Lukas Franz Georg Dragan Tobias Helmut David Andrei Felix Marko Ernst Karim Stefan Paul Johann Milan Konrad Viktor Alois Emir Leopold Sepp Otto Jonas Herr KR Hans Josef Karl Peter Michael Thomas Martin Andreas Wolfgang Walter Gerhard Heinz Kurt Max Simon Ali Mustafa Ahmed Luka Nikola Goran Emre Johannes Matthias Rainer Jakob'.split(' '));
function presentation(name) {
  for (const word of String(name ?? '').split(/[\s.,„“"]+/)) { if (FEMALE.has(word)) return true; if (MALE.has(word)) return false; }
  return null;
}
const TRAIT_ROLE = { family: 'family', student: 'student', senior: 'senior', expat: 'firm', handy: 'tenant', party: 'tenant', bakery: 'baker', doctor: 'doctor', startup: 'student', chain: 'firm', betting: 'firm' };
/** Firmen und Ämter im Verkäufernamen bekommen Geschäftskleidung statt Strickweste. */
const roleOf = (name) => (/GmbH|Invest|Immobilien|Deals|Bau\b|Verwertung|Sicherheiten|Donauwohnen/.test(name ?? '') ? 'firm' : /gericht/i.test(name ?? '') ? 'judge' : /^Familie|^Geschwister/.test(name ?? '') ? 'family' : /^WG /.test(name ?? '') ? 'student' : null);

function randomLook(seed, role, name) {
  const r = (salt) => hash01(seed, salt * 7919 + 13), of = (salt, list) => list[Math.floor(r(salt) * list.length)];
  const fem = presentation(name) ?? r(1) < 0.5;
  const age = role === 'senior' ? lerp(0.78, 1, r(2)) : role === 'student' ? lerp(0, 0.18, r(2)) : role === 'judge' || role === 'banker' ? lerp(0.35, 0.85, r(2)) : lerp(0.12, 0.8, r(2));
  const tone = r(3), skin = tone < 0.2 ? 0 : tone < 0.5 ? 1 : tone < 0.72 ? 2 : tone < 0.84 ? 3 : tone < 0.92 ? 4 : tone < 0.97 ? 5 : 6;
  const grey = age > 0.72 ? 1 : age > 0.55 ? 0.45 : 0;
  const hairColor = HAIR[r(4) < grey ? of(5, age > 0.85 ? ['silver', 'white', 'white'] : ['iron', 'silver', 'silver']) : of(5, skin > 3 ? ['black', 'black', 'espresso'] : skin > 1 ? ['black', 'espresso', 'espresso', 'brown', 'chestnut'] : ['espresso', 'brown', 'brown', 'chestnut', 'blond', 'blond', 'flax', 'copper'])];
  const kinky = skin > 4 && r(6) < 0.75;
  const hair = kinky ? of(7, fem ? ['afro', 'bun', 'curly', 'braid'] : ['buzz', 'curly', 'afro', 'bald'])
    : fem ? (age > 0.72 ? of(7, ['perm', 'short', 'bob', 'knot', 'perm']) : skin > 0 && skin < 5 && r(8) < 0.09 ? 'scarf' : of(7, ['bob', 'long', 'waves', 'bun', 'tail', 'short', 'fringe', 'braid', 'knot', 'waves', 'curly']))
    : age > 0.6 ? of(7, ['tufts', 'crop', 'slick', 'part', 'bald', 'tufts']) : of(7, ['crop', 'part', 'quiff', 'mop', 'curly', 'buzz', 'crop', 'slick', 'part', 'bald']);
  const beardKind = fem ? null : age < 0.15 ? of(9, [null, null, null, 'stubble']) : of(9, [null, null, 'stubble', 'short', 'full', 'moustache', 'goatee', null]);
  const main = of(10, CLOTH), look = {
    fem, age, skin, hair, hairColor, bald: hair === 'bald', beard: hair === 'bald' && r(11) < 0.4 ? (fem ? null : 'full') : beardKind,
    head: { w: (fem ? 16.4 : 17.3) + r(12) * 2.2, jaw: fem ? lerp(0.72, 0.86, r(13)) : lerp(0.8, 0.98, r(13)), chin: (fem ? 68.4 : 69.6) + r(14) * 2.6, top: 23 },
    nose: of(15, fem ? ['button', 'button', 'long'] : ['long', 'broad', 'button', 'long']), eyes: 7 + r(16) * 1.1, turn: r(17) < 0.5 ? -1 : 1, lashes: fem && r(18) < 0.7, freckles: skin < 2 && age < 0.5 && r(19) < 0.24,
    browWidth: fem ? 1.5 + r(20) * 0.5 : 1.9 + r(20) * 0.9, glasses: r(21) < (age > 0.6 ? 0.55 : 0.26) ? of(22, age > 0.75 ? ['round', 'half', 'square'] : ['round', 'square', fem ? 'cat' : 'round']) : null,
    frame: of(23, ['#2b2f42', '#2b2f42', '#8d3b2f', '#6b4a2e']), earrings: fem && r(24) < 0.4 ? of(25, ['#f0c24a', '#e9e4d6', '#c4573a']) : null, lips: fem && r(26) < 0.4 ? of(27, ['#b23a45', '#a8455a']) : null,
    main, accent: of(28, ['#f4f1ea', '#f3dfb4', '#dfe7f0', '#f1cdbd']), scarfColor: of(29, ['#3f7f8c', '#a9444f', '#6d5a94', '#d9a24a', '#46618c']), bg: of(30, BACK), clothes: of(31, ['tee', 'sweater', 'shirt', 'stripes', 'turtle', 'cardigan', 'hoodie']),
  };
  if (role === 'seller') look.clothes = of(31, ['cardigan', 'shirt', 'sweater', 'blazer', 'turtle']);
  if (role === 'banker' || role === 'firm') Object.assign(look, { clothes: fem ? 'blazer' : 'suit', main: of(10, ['#2c3f63', '#39424f', '#4a3f52', '#2f5552', '#5a4636']), accent: of(28, ['#f4f1ea', '#dfe7f0', '#f3e3d2']), tie: r(32) < 0.7 ? of(33, ['#a9444f', '#d99a3c', '#3f7f6b', '#5d6f9c']) : null });
  if (role === 'official') Object.assign(look, { clothes: of(31, ['shirt', 'sweater', 'cardigan']), badge: '#1f4fa3', main: of(10, ['#5d7a96', '#7a8a72', '#8c7a6a', '#4f6f8f']) });
  if (role === 'judge') Object.assign(look, { clothes: 'robe', beard: look.beard === 'full' ? 'short' : look.beard });
  if (role === 'student') Object.assign(look, { clothes: of(31, ['hoodie', 'hoodie', 'tee', 'stripes', 'sweater']), hat: r(34) < 0.22 && look.hair !== 'scarf' ? 'haube' : null, hatColor: of(35, CLOTH), hatBand: of(36, CLOTH) });
  if (role === 'senior') Object.assign(look, { clothes: of(31, ['cardigan', 'sweater', 'cardigan', 'turtle']), pearls: fem && r(37) < 0.6, hat: !fem && r(34) < 0.35 ? of(38, ['kappe', 'hut']) : null, hatColor: of(35, ['#6b5a45', '#5b6352', '#4c5566']), hatBand: '#2b2f42' });
  if (role === 'worker') Object.assign(look, { clothes: 'vest', main: of(10, ['#35506b', '#4c5566', '#5e6b52']), hat: look.hair === 'scarf' ? null : 'helm', hatColor: of(35, ['#f2c230', '#f4f4ef', '#4f8fc4']) });
  if (role === 'baker') Object.assign(look, { clothes: 'coat', accent: '#d8e2ee', hat: look.hair === 'scarf' ? null : 'backhaube' });
  if (role === 'doctor') Object.assign(look, { clothes: 'coat', accent: of(28, ['#9cc4d4', '#a9cdb8', '#c9d6ea']), stethoscope: true });
  if (look.hat && look.hair === 'afro') look.hair = 'crop';
  return look;
}
/** Kind für Familienporträts: rundes Gesicht, große Augen, Hautton wie beim Elternteil. */
function childLook(parent, seed) {
  const fem = hash01(seed, 91) < 0.5, tint = parent.age > 0.55 ? HAIR.brown : parent.hairColor;
  return { ...parent, fem: true, age: 0, hat: null, beard: null, glasses: null, lashes: false, pearls: false, badge: null, lips: null, earrings: null, bald: false, hairColor: tint, hair: fem ? (hash01(seed, 92) < 0.5 ? 'tail' : 'fringe') : hash01(seed, 92) < 0.5 ? 'mop' : 'crop', head: { w: 18.4, jaw: 0.94, chin: 68, top: 22 }, eyes: 7.8, nose: 'button', turn: -1, browWidth: 1.4, clothes: 'stripes', main: CLOTH[Math.floor(hash01(seed, 93) * CLOTH.length)], accent: '#f4f1ea' };
}

// ── Feste Besetzung ─────────────────────────────────────────────────────────

const base = { fem: false, age: 0.4, skin: 1, hair: 'crop', hairColor: HAIR.brown, beard: null, head: { w: 18, jaw: 0.88, chin: 71, top: 23 }, nose: 'long', eyes: 7.4, turn: -1, browWidth: 2.2, clothes: 'suit', main: '#2c3f63', accent: '#f4f1ea', bg: BACK[0] };
const woman = { ...base, fem: true, nose: 'button', lashes: true, browWidth: 1.7, clothes: 'blazer', head: { w: 17, jaw: 0.78, chin: 69.5, top: 23 } };
const CAST = {
  Hofstetter: { ...base, age: 0.9, skin: 1, hair: 'slick', hairColor: HAIR.white, beard: 'chops', head: { w: 19.4, jaw: 0.98, chin: 71.5, top: 24 }, nose: 'broad', browWidth: 3, hat: 'hut', hatColor: '#5b6a4a', hatBand: '#3a2f28', feather: '#c9743a', clothes: 'janker', main: '#6f7468', tie: '#8d2f2a', bg: '#e6d3a4', turn: 1 },
  Krall: { ...woman, age: 0.45, skin: 0, hair: 'fringe', hairColor: '#1f1c28', head: { w: 16.8, jaw: 0.72, chin: 71, top: 23 }, nose: 'long', lips: '#b5202f', smirk: 1, browWidth: 2, main: '#a92a2c', accent: '#1f1c28', earrings: '#f0c24a', bg: '#c5ccd6', turn: 1 },
  Moser: { ...woman, age: 0.7, skin: 1, hair: 'short', hairColor: HAIR.silver, head: { w: 18.2, jaw: 0.9, chin: 70, top: 23 }, glasses: 'round', frame: '#2e7d5b', clothes: 'cardigan', main: '#2e7d5b', accent: '#f3dfb4', shawl: '#d99a3c', earrings: '#c4573a', bg: '#c3dccb' },
  Aigner: { ...woman, age: 0.55, skin: 1, hair: 'bob', hairColor: HAIR.chestnut, glasses: 'square', frame: '#2f4a7c', main: '#2f4a7c', accent: '#f4f1ea', pearls: true, bg: '#d9e3ef' },
  Halilović: { ...base, age: 0.3, skin: 2, hair: 'quiff', hairColor: HAIR.black, beard: 'short', head: { w: 17.6, jaw: 0.88, chin: 70.5, top: 23 }, main: '#2f6f8c', tie: '#e0a33a', bg: '#c4dedf' },
  Adler: { ...base, age: 0.95, skin: 0, hair: 'tufts', hairColor: HAIR.white, beard: 'moustache', head: { w: 16.8, jaw: 0.78, chin: 73, top: 22 }, glasses: 'half', frame: '#a07a35', main: '#33303f', accent: '#f4f1ea', tie: '#5b2333', bg: '#d8cdb8', turn: 1, browWidth: 2.6 },
  Petrović: { ...woman, age: 0.4, skin: 1, hair: 'bun', hairColor: HAIR.espresso, clothes: 'shirt', main: '#c97a4a', badge: '#1f4fa3', earrings: '#e9e4d6', bg: '#cfdcc0', turn: 1 },
  Kogler: { ...base, age: 0.35, skin: 1, hair: 'crop', hairColor: HAIR.copper, beard: 'full', head: { w: 19.4, jaw: 0.98, chin: 71, top: 23 }, nose: 'broad', hat: 'helm', hatColor: '#f4f4ef', clothes: 'vest', main: '#35506b', bg: '#b9d2e6' },
  Winter: { ...woman, age: 0.3, skin: 3, hair: 'waves', hairColor: HAIR.black, lips: '#b23a45', main: '#d9a03c', accent: '#f4f1ea', earrings: '#f0c24a', bg: '#d5cde6' },
  Zangerl: { ...base, age: 0.68, skin: 0, hair: 'bald', bald: true, hairColor: HAIR.iron, beard: 'goatee', glasses: 'round', frame: '#2b2f42', head: { w: 17.6, jaw: 0.86, chin: 72, top: 22 }, clothes: 'sweater', main: '#7a4b52', accent: '#dfe7f0', bg: '#dcd5c5' },
  Aydın: { ...woman, age: 0.38, skin: 2, hair: 'knot', hairColor: HAIR.black, browWidth: 2.1, main: '#3a3f5c', accent: '#f4f1ea', earrings: '#e9e4d6', nose: 'long', bg: '#e6cbbd', turn: -1 },
  Riedl: { ...base, age: 0.18, skin: 0, hair: 'mop', hairColor: HAIR.blond, glasses: 'square', frame: '#3a4b78', head: { w: 16.8, jaw: 0.8, chin: 70.5, top: 23 }, nose: 'button', freckles: true, clothes: 'turtle', main: '#4f6f8f', bg: '#e9d3a6', turn: 1 },
  Weisz: { ...woman, age: 0.6, skin: 0, hair: 'bob', hairColor: HAIR.white, glasses: 'round', frame: '#15161c', clothes: 'turtle', main: '#23252f', bg: '#d7dbe0', lips: '#b23a45' },
  Oma: { ...woman, age: 1, skin: 1, hair: 'perm', hairColor: HAIR.white, glasses: 'round', frame: '#a5713a', head: { w: 18, jaw: 0.9, chin: 69, top: 24 }, clothes: 'cardigan', main: '#7a5a8c', accent: '#f1cdbd', pearls: true, bg: '#eac9c5' },
};
const ALIAS = { 'Krall Capital': 'Krall', krall: 'Krall', 'Hofstetter Realitäten': 'Hofstetter', hofstetter: 'Hofstetter', 'Heimbau Genossenschaft': 'Moser', heimbau: 'Moser', 'Geschwister Moser': null, 'Atelier Weisz': 'Weisz' };
/** Vornamen der festen Besetzung: nur sie (oder der alleinige Nachname mit Titel) treffen, nicht jede Frau Moser. */
const CAST_FIRST = { Hofstetter: 'Alois', Krall: 'Valentina', Moser: 'Renate', Aigner: 'Greta', Halilović: 'Emir', Adler: 'Leopold', Petrović: 'Ivana', Kogler: 'Sepp|Baumeister', Winter: 'Nadja', Zangerl: 'Otto', Aydın: 'Selin', Riedl: 'Jonas', Oma: 'Oma' };
function castKey(name) {
  if (name in ALIAS) return ALIAS[name];
  for (const [key, first] of Object.entries(CAST_FIRST)) if (name.includes(key) && new RegExp(first).test(name)) return key;
  return null;
}

/** Blitzi, der Kreditchatbot: ein Bildschirm mit zu viel Zuversicht. */
function robot(mood) {
  const m = feeling(mood);
  return s('g', {}, shaded('M22,104C22,90 34,86 50,86C66,86 78,90 78,104Z', '#5a6a86', '#445069', -9, 0), path('M44,76H56V88H44Z', '#3b465c'),
    line('M50,24V14', '#5a6a86', 3), s('circle', { cx: 50, cy: 12, r: 4.6, fill: '#e2553d' }), s('rect', { x: 15, y: 42, width: 8, height: 18, rx: 4, fill: '#5a6a86' }), s('rect', { x: 77, y: 42, width: 8, height: 18, rx: 4, fill: '#445069' }),
    shaded('M34,22H66Q80,22 80,36V64Q80,78 66,78H34Q20,78 20,64V36Q20,22 34,22Z', '#f3f5f9', '#c3ccdb', -7, -2), s('rect', { x: 27, y: 31, width: 46, height: 37, rx: 9, fill: '#1d2a4d' }),
    [40, 60].map((x) => path(d`M${x + 1.6},38L${x - 4.6},47.6H${x - 0.6}L${x - 2},54.6L${x + 4.8},45H${x + 0.6}Z`, '#ffd34d')), line(d`M41,${60 - m}Q50,${60 + m * 5 + 1} 59,${60 - m}`, '#7fe3ff', 2.6));
}

// ── Öffentliche Funktionen ──────────────────────────────────────────────────

function frame(size, bg, label, ...figures) {
  const id = `zp${++serial}`;
  return s('svg', { width: size, height: size, viewBox: '0 0 100 100', class: 'portrait', role: label ? 'img' : null, 'aria-label': label ?? null, 'aria-hidden': label ? null : 'true', style: 'flex:none;display:block' },
    s('clipPath', { id }, s('rect', { width: 100, height: 100, rx: 17 })), s('g', { 'clip-path': `url(#${id})` }, s('rect', { width: 100, height: 100, fill: bg }), s('rect', { class: 'portrait-frame', x: 4.6, y: 4.6, width: 90.8, height: 90.8, rx: 12.6, fill: 'none', stroke: '#fff', 'stroke-width': 1.8, opacity: 0.85 }), figures));
}
export function portrait(seed, { size = 72, mood = 60, role, name, trait, label } = {}) {
  const kind = role ?? TRAIT_ROLE[trait] ?? roleOf(name) ?? 'tenant', look = randomLook(seed, kind, name);
  if (kind === 'family') return frame(size, look.bg, label, s('g', { transform: 'translate(-9 0)' }, bust(look, mood)), s('g', { transform: 'translate(43 41) scale(.62)' }, bust(childLook(look, seed), clamp(mood + 10, 0, 100))));
  if (trait === 'student' || /^WG /.test(name ?? '')) {
    const mate = { ...randomLook(`${seed}b`, 'student'), turn: -1 };
    return frame(size, look.bg, label, s('g', { transform: 'translate(33 8) scale(.8)' }, bust(mate, mood)), s('g', { transform: 'translate(-13 12) scale(.92)' }, bust({ ...look, turn: 1 }, mood)));
  }
  return frame(size, look.bg, label, single(look, mood));
}
/** Einzelbüste füllt den Rahmen; Hüte und hohe Frisuren brauchen etwas Luft. */
const single = (look, mood) => { const k = look.hat ? 1.03 : ['afro', 'bun', 'quiff'].includes(look.hair) ? 1.07 : 1.14; return s('g', { transform: `translate(${n(50 - 50 * k)} ${n(100 - 101 * k + (k > 1.1 ? 3 : 1))}) scale(${k})` }, bust(look, mood)); };
export function portraitFor(name, opts = {}) {
  const { size = 72, mood = 60, label, seed } = opts, key = castKey(String(name ?? ''));
  if (/Blitz/.test(name ?? '')) return frame(size, '#c9d4ea', label, robot(mood));
  if (key) return frame(size, CAST[key].bg, label, single(CAST[key], mood));
  return portrait(seed ?? Math.floor(hash01(name, 5) * 1e6), { ...opts, name });
}
export const personPortrait = (person, opts = {}) => portrait(person.portrait, { mood: person.mood ?? 60, name: person.name, trait: person.trait, ...opts });

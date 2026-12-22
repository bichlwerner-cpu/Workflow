/** Gezeichneter Verhandlungssaal im Bezirksgericht: Richterin, Hammer, Anzeigetafel, Bieterbänke. Reine Darstellung ohne Spiellogik. */
import { s } from './dom.js';
import { portrait, portraitFor } from './portrait.js';
import { RIVALS } from '../sim/constants.js';
import { hash01 } from '../sim/rng.js';

const W = 1160, H = 400, SEATS = [[925, 1], [225, 1], [1035, 1], [115, 1], [820, 0], [325, 0]];
const WOOD = { back: '#a9744c', panel: '#b98259', edge: '#8d5b38', front: '#7b4b2d', frontLight: '#91603c', dark: '#5b3520' };

const rect = (x, y, width, height, fill, more = {}) => s('rect', { x, y, width, height, fill, ...more });
const path = (d, fill, more = {}) => s('path', { d, fill, ...more });
const text = (x, y, size, fill, str, more = {}) => s('text', { x, y, 'font-size': size, fill, 'text-anchor': 'middle', ...more }, str);

/** Kopf ohne Rahmen und Hintergrund, damit er hinter einer Bank sitzen kann. */
function bust(svg, x, y, size) {
  svg.querySelectorAll(':scope > g > rect').forEach((r) => r.remove());
  svg.querySelector(':scope > g')?.removeAttribute('clip-path');
  for (const [k, v] of Object.entries({ x, y, width: size, height: size })) svg.setAttribute(k, v);
  return svg;
}

/** Erkennungszeichen der Laufkundschaft, in Kopfkoordinaten (100er-Raster). */
const PROPS = {
  'Bieter mit Hut': () => [path('M26 27c8 5 40 5 48 0l1.500 3.500c-10 5.500-41 5.500-51 0z', '#3b3f4d'), path('M33 27.500C32 14 37 9 44 10.500c4 1 8 1 12 0C63 9 68 14 67 27.500c-9 3.200-25 3.200-34 0z', '#4a4f60'), path('M33 24c9 3 25 3 34 0v3.500c-9 3.200-25 3.200-34 0z', '#b98a3a')],
  'Dame in Grün': () => [path('M27 27C25 13 40 6 55 8c14 2 20 9 18 17-12-5-32-4-46 2z', '#2f7a55'), path('M27 27c14-6 34-7 46-2l-.5 3.500c-13-4-31-3.500-44.500 2z', '#245f42'), s('circle', { cx: 58, cy: 7, r: 2.6, fill: '#245f42' })],
  'Anwalt am Telefon': () => [s('g', { transform: 'rotate(8 71 48)' }, rect(67, 36, 7.5, 21, '#20242f', { rx: 2.2 }), rect(68.300, 38, 1.4, 15, '#5d6a86', { rx: 0.7 })), path('M66 62c-1-5 1-8 4-8s7 1 8 5l2 13-10 2z', '#e3b38e')],
};
/** Platz am Namensschild ist knapp: Titel und Beiwerk fallen weg. */
const shortName = (n) => n.replace(/^(KR|Obfrau) /, '').replace('Aktentasche', 'Tasche');
const FACE = { 'Bieter mit Hut': 'Franz', 'Dame in Grün': 'Katharina', 'Anwalt am Telefon': 'Georg', 'Herr mit Aktentasche': 'Helmut', 'Der Schweigsame': 'Dragan' };
function faceOf(b, mood) {
  if (RIVALS[b.id]) return portraitFor(b.name, { size: 104, mood });
  const seed = Math.floor(hash01(b.name, 5) * 1e6);
  return portrait(seed, b.name === 'Junges Paar' ? { size: 104, mood, trait: 'student' } : { size: 104, mood, role: b.name === 'Anwalt am Telefon' ? 'official' : 'tenant', name: FACE[b.name] });
}

function windowPane(x) {
  const sky = s('g', {}, rect(x, 28, 96, 178, '#cfe2ee'), path(`M${x} 176l14-10 8 6v-22l12-9 12 9v14l16-12 18 14v-20h16v60H${x}z`, '#a9bccb'), path(`M${x} 206v-16l22-8 20 10 24-12 30 14v12z`, '#8fa5b6'));
  return s('g', {}, rect(x - 8, 20, 112, 194, '#f8f4e9', { rx: 4 }), sky, [32, 64].map((d) => rect(x + d - 1.5, 28, 3, 178, '#f8f4e9')), rect(x, 86, 96, 3, '#f8f4e9'), rect(x - 14, 210, 124, 9, '#e4dcc6', { rx: 2 }));
}
/** Wappen von Marienbruck: Brücke über dem Fluss. */
const crest = (x, y) => s('g', { transform: `translate(${x} ${y})` }, path('M-26-30h52v32c0 17-13 27-26 32-13-5-26-15-26-32z', '#fff', { stroke: '#1f4fa3', 'stroke-width': 4 }), path('M-22-8c7-14 15-14 22 0 7-14 15-14 22 0v7H-22z', '#b93a2b'), rect(-22, -12, 44, 4, '#8f2718'), path('M-22 4c5-4 9-4 14 0s9 4 14 0 11-4 16 0c-1 11-10 20-22 25C-12 24-21 15-22 4z', '#4f93b8'));

const bench = (x, w) => s('g', {}, rect(x - 8, 318, w + 16, 14, WOOD.frontLight, { rx: 3 }), rect(x, 330, w, 80, WOOD.front), Array.from({ length: 3 }, (_, i) => rect(x + 10 + i * (w - 20) / 3 + 3, 340, (w - 20) / 3 - 6, 66, 'none', { rx: 4, stroke: WOOD.dark, 'stroke-width': 2, opacity: 0.55 })), rect(x - 8, 330, w + 16, 4, WOOD.dark, { opacity: 0.35 }));

const paddle = (color, label, scale = 1) => s('g', { transform: `scale(${scale})` }, rect(-4, 40, 8, 74, '#c89a63', { rx: 3 }), rect(-27, -20, 54, 64, color, { rx: 9 }), rect(-22.5, -15.5, 45, 55, 'none', { rx: 6, stroke: '#fff', 'stroke-width': 2.5 }), text(0, 24, label.length > 1 ? 27 : 36, '#fff', label, { class: 'deal-court-sign' }));

export function createCourt() {
  const seats = new Map(), crowd = s('g'), front = s('g'), tags = s('g');
  const gavel = s('g', { class: 'deal-gavel' }, rect(-3, -4, 62, 8, '#c89a63', { rx: 4 }), rect(44, -19, 25, 38, WOOD.dark, { rx: 6 }), rect(44, -13, 25, 4, '#c89a63'), rect(44, 9, 25, 4, '#c89a63'));
  const bubble = s('g', { class: 'deal-court-say' }), title = text(580, 246, 17, '#4a5876', '', { class: 'deal-court-text' }), amount = text(580, 303, 58, '#163a7b', '', { class: 'deal-court-sign' }), leader = text(580, 332, 18, '#14203a', '', { class: 'deal-court-text' });
  const lamps = [0, 1, 2].map((i) => s('circle', { cx: 552 + i * 28, cy: 351, r: 7, fill: '#d5deec' })), bar = rect(448, 366, 264, 5, '#1f4fa3', { rx: 2.5, class: 'deal-court-bar' });
  const mine = s('g', { class: 'deal-court-mine' }, paddle('#1f4fa3', '7', 1.5)), judge = s('g');
  const setJudge = (mood) => judge.replaceChildren(bust(portrait(41, { size: 150, mood, role: 'judge' }), 505, 58, 150));
  setJudge(56);

  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'xMidYMax slice', class: 'deal-court', 'aria-hidden': 'true' },
    rect(0, 0, W, 170, '#ece4d1'), rect(0, 0, W, 10, '#d9cfb6'), windowPane(60), windowPane(1004), windowPane(250), windowPane(814),
    // Vertäfelung
    rect(0, 222, W, 178, WOOD.back), Array.from({ length: 15 }, (_, i) => rect(i * 80 + 8, 236, 64, 160, WOOD.panel, { rx: 3 })), rect(0, 214, W, 10, WOOD.edge), rect(0, 214, W, 3, '#c9986d'),
    // Richterstuhl und Wappen
    path('M480 230V70c0-34 200-34 200 0v160z', WOOD.edge), path('M490 230V76c0-28 180-28 180 0v154z', '#7a2f33'), s('g', { transform: 'translate(580 50) scale(.86)', class: 'deal-crest' }, crest(0, 0)), judge,
    // Richtertisch mit Tafel
    rect(414, 196, 332, 16, WOOD.frontLight, { rx: 3 }), rect(426, 210, 308, 192, WOOD.front), rect(414, 208, 332, 5, WOOD.dark, { opacity: 0.4 }),
    rect(440, 222, 280, 158, '#fff', { rx: 12 }), rect(445, 227, 270, 148, 'none', { rx: 8, stroke: '#1f4fa3', 'stroke-width': 2.5 }), title, amount, leader, lamps, bar,
    s('g', { transform: 'translate(668 178)' }, s('ellipse', { cx: 57, cy: 19, rx: 23, ry: 5, fill: WOOD.dark }), gavel),
    rect(446, 184, 56, 12, '#f8f4e9', { rx: 1 }), rect(450, 179, 50, 6, '#e4dcc6', { rx: 1 }),
    crowd, bench(48, 330), bench(782, 330), front, tags, mine, bubble);

  return {
    svg,
    /** Setzt Bieter auf ihre Plätze. */
    seat(list) {
      const six = list.length > 4; list.forEach((b, i) => {
        const x = six ? SEATS[i][0] : [[965], [195], [1055 - 200], [305]][i][0], known = RIVALS[b.id];
        const body = s('g', { class: 'deal-court-body' }), pad = s('g', { transform: `translate(${x + 50} 232)` }, s('g', { class: 'deal-court-paddle' }, paddle(known ? b.color : '#5b6680', String([12, 23, 31, 44, 56, 62][i]))));
        const status = text(x, 383, 15, '#f1dcc3', '', { class: 'deal-court-text' });
        crowd.append(pad, body);
        front.append(rect(x - 53, 345, 106, 46, WOOD.dark, { rx: 6, opacity: 0.72 }));
        if (b.name === 'Herr mit Aktentasche') front.append(rect(x - 46, 296, 46, 26, '#3f2a1d', { rx: 4 }), rect(x - 30, 291, 14, 7, 'none', { rx: 3, stroke: '#3f2a1d', 'stroke-width': 3 }), rect(x - 26, 306, 6, 5, '#d9a441'));
        tags.append(text(x, 363, 15.5, '#fff', shortName(b.name), { class: 'deal-court-sign' }), status);
        seats.set(b.id, { x, body, pad: pad.firstChild, status, name: b.name, b, mood: null });
        this.mood(b.id, 55);
      });
    },
    mood(id, mood) {
      const q = seats.get(id); if (!q || q.mood === mood) return; q.mood = mood;
      q.body.replaceChildren(bust(faceOf(q.b, mood), q.x - 58, 216, 116), PROPS[q.name] ? s('g', { transform: `translate(${q.x - 58} 216) scale(1.16)` }, PROPS[q.name]()) : '');
    },
    state(id, word, { up = false, out = false } = {}) { const q = seats.get(id); if (!q) return; q.status.textContent = word; q.pad.classList.toggle('up', up); q.body.classList.toggle('out', out); },
    mine(up) { mine.classList.toggle('up', up); },
    board(label, value, who) { title.textContent = label; amount.textContent = value; amount.setAttribute('font-size', value.length > 11 ? 42 : value.length > 9 ? 49 : 58); leader.textContent = who; },
    lamps(n) { lamps.forEach((l, i) => l.setAttribute('fill', i < n ? '#f4bd38' : '#d5deec')); },
    /** Zeitbalken bis zum nächsten Takt. */
    countdown(ms) { bar.style.transition = 'none'; bar.style.transform = 'scaleX(1)'; void bar.getBoundingClientRect(); if (ms) { bar.style.transition = `transform ${ms}ms linear`; bar.style.transform = 'scaleX(0)'; } else bar.style.transform = 'scaleX(0)'; },
    hammer(times = 1) { gavel.classList.remove('bang'); void gavel.getBoundingClientRect(); gavel.style.animationIterationCount = times; gavel.classList.add('bang'); },
    judge: setJudge,
    say(str) {
      const t = text(0, 0, 19, '#14203a', str, { class: 'deal-court-text' }); t.setAttribute('text-anchor', 'start');
      bubble.replaceChildren(t); const x = 690, room = W - x - 56, long = t.getComputedTextLength() || str.length * 9, w = Math.min(room, long) + 36;
      if (long > room) t.setAttribute('font-size', (19 * room / long).toFixed(1));
      t.setAttribute('x', x + 18); t.setAttribute('y', 112);
      bubble.replaceChildren(path(`M${x} 100l-22 16 24 4z`, '#fff'), rect(x, 86, w, 42, '#fff', { rx: 12 }), t);
      bubble.classList.remove('pop'); void bubble.getBoundingClientRect(); bubble.classList.add('pop');
    },
  };
}

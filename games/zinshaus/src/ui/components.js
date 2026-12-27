/** Gemeinsame Bausteine der Oberfläche. Alle geben DOM-Elemente zurück. */
import { h, s, icon } from './dom.js';
import { eur, eurShort } from '../sim/format.js';

/** Straßenschild aus „Lindengasse 12/Top 4“ → [Lindengasse] [12/4] */
export function sign(address, small = false) {
  const m = /^(.*?)\s+(\d+)(?:\/Top (\d+))?$/.exec(address);
  return h(`span.sign${small ? '.sm' : ''}`, h('b', m ? m[1] : address), m ? h('i', m[3] ? `${m[2]}/${m[3]}` : m[2]) : null);
}
/** Knopf. opts: { kind: 'quiet'|'danger'|'sun', small, wide, icon, disabled, reason, tip } – reason erklärt, warum er gesperrt ist. */
export function button(label, onclick, opts = {}) {
  const blocked = opts.disabled || opts.reason;
  return h(`button.btn${opts.kind ? '.' + opts.kind : ''}${opts.small ? '.small' : ''}${opts.wide ? '.wide' : ''}`, { type: 'button', 'aria-disabled': blocked ? 'true' : null, tip: opts.reason || opts.tip, onclick: (e) => { if (!blocked) onclick?.(e); } }, opts.icon ? icon(opts.icon) : null, label);
}
export const iconButton = (name, label, onclick) => h('button.iconbtn', { type: 'button', 'aria-label': label, tip: label, onclick }, icon(name));
/** rows([['Kaufpreis', '€ 100'], ['Summe', '€ 110', { sum: true, tone: 'bad' }]]) */
export const rows = (list) => h('dl.rows', list.filter(Boolean).map(([k, v, o = {}]) => h(`div${o.sum ? '.sum' : ''}`, { tip: o.tip }, h('dt', k), h(`dd${o.tone ? '.' + o.tone : ''}`, v))));
export const meter = (value, tone = '') => h(`div.meter${tone ? '.' + tone : ''}`, h('i', { style: { width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` } }));
export const tag = (text, tone, iconName) => h(`span.tag${tone ? '.' + tone : ''}`, iconName ? icon(iconName) : null, text);
export const note = (text, tone) => h(`p.note${tone ? '.' + tone : ''}`, text);
/** Umschalter. options: [[wert, beschriftung], …] */
export const segmented = (options, value, onpick, label) => h('div.seg', { role: 'group', 'aria-label': label }, options.map(([v, text]) => h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => onpick(v) }, text)));
/** Schieberegler mit Füllung. oninput bekommt die Zahl. */
export function slider({ min, max, step = 1, value, oninput, label, id }) {
  const el = h('input', { type: 'range', id, 'aria-label': label });
  Object.assign(el, { min, max, step, value });
  const paint = () => el.style.setProperty('--fill', `${((el.value - min) / Math.max(1e-9, max - min)) * 100}%`);
  el.addEventListener('input', () => { paint(); oninput?.(Number(el.value)); });
  el.setValue = (v) => { el.value = v; paint(); };
  paint();
  return el;
}
export const signed = (x) => h(`span.${x >= 0 ? 'good' : 'bad'}`, (x > 0 ? '+' : '') + eur(x));

/** Breite der längsten Beschriftung, gemessen in der Schrift des Diagramms. */
const textWidth = (list, box) => { const probe = h('span', { style: { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre', fontSize: '13px' } }, list.join('\n')); box.append(probe); const w = probe.getBoundingClientRect().width; probe.remove(); return w; };
/**
 * Liniendiagramm. series: [{ name, color, values: number[], width? }], labels: string[] (gleich lang) für die Zeitachse.
 * format: Zahl → Text. Zeigt Fadenkreuz mit Werten beim Überfahren.
 */
export function lineChart({ series, labels = [], height = 180, format = eurShort, zero = false, area = true }) {
  const box = h('div.chart', { style: { position: 'relative', height: `${height}px` } });
  const draw = () => {
    const n = Math.max(...series.map((x) => x.values.length)); if (n < 2) { box.replaceChildren(h('p.empty', 'Noch zu wenig Daten. Lass ein paar Monate vergehen.')); return; }
    const all = series.flatMap((x) => x.values), lo0 = Math.min(...all, zero ? 0 : Infinity), hi0 = Math.max(...all, zero ? 0 : -Infinity), span = hi0 - lo0 || Math.abs(hi0) || 1, lo = lo0 - span * 0.06, hi = hi0 + span * 0.1;
    // Die Achsenzahlen stehen links neben der Fläche, damit keine Kurve durch sie läuft
    const ticks = [0, 1, 2, 3].map((k) => lo0 + (span * k) / 3), w = box.clientWidth || 360, pad = { l: Math.min(w * 0.4, Math.ceil(textWidth(ticks.map(format), box)) + 11), r: 8, t: 12, b: 22 };
    const X = (i) => pad.l + (i / (n - 1)) * (w - pad.l - pad.r), Y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b);
    const svg = s('svg', { width: w, height, viewBox: `0 0 ${w} ${height}`, style: 'display:block' });
    for (const v of ticks) svg.append(s('line', { x1: pad.l, x2: w - pad.r, y1: Y(v), y2: Y(v), stroke: '#dfe6f1' }), s('text', { x: pad.l - 7, 'text-anchor': 'end', y: Y(v) + 4.5, fill: '#4a5876', 'font-size': 13 }, format(v)));
    for (const x of series) {
      const off = n - x.values.length, pts = x.values.map((v, i) => `${X(i + off).toFixed(1)},${Y(v).toFixed(1)}`);
      if (area && series.length === 1) svg.append(s('path', { d: `M${pts.join('L')}L${X(n - 1)},${Y(lo)}L${X(off)},${Y(lo)}Z`, fill: x.color, opacity: 0.12 }));
      svg.append(s('path', { d: `M${pts.join('L')}`, fill: 'none', stroke: x.color, 'stroke-width': x.width ?? 2.5, 'stroke-linejoin': 'round' }));
    }
    if (labels.length) for (const [i, a] of [[0, 'start'], [n - 1, 'end']]) svg.append(s('text', { x: X(i), y: height - 5, 'text-anchor': a, fill: '#4a5876', 'font-size': 13 }, labels[i] ?? ''));
    const line = s('line', { y1: pad.t, y2: height - pad.b, stroke: '#14203a', 'stroke-width': 1, opacity: 0 }); svg.append(line);
    const tip = h('div', { style: { position: 'absolute', top: '4px', background: '#14203a', color: '#fff', borderRadius: '8px', padding: '6px 10px', fontSize: '13px', pointerEvents: 'none', opacity: 0, whiteSpace: 'nowrap' } });
    svg.addEventListener('pointermove', (e) => {
      const i = Math.round(((e.offsetX - pad.l) / (w - pad.l - pad.r)) * (n - 1)); if (i < 0 || i >= n) return;
      line.setAttribute('x1', X(i)); line.setAttribute('x2', X(i)); line.setAttribute('opacity', 0.4);
      tip.replaceChildren(h('b', labels[i] ?? ''), ...series.map((x) => { const v = x.values[i - (n - x.values.length)]; return v == null ? '' : h('div', series.length > 1 ? `${x.name}: ` : '', format(v)); }));
      tip.style.opacity = 1; tip.style.left = `${Math.min(w - 170, Math.max(0, X(i) + 10))}px`;
    });
    svg.addEventListener('pointerleave', () => { line.setAttribute('opacity', 0); tip.style.opacity = 0; });
    box.replaceChildren(svg, tip);
  };
  requestAnimationFrame(draw);
  return box;
}
/** Kleine Verlaufslinie für die Kopfzeile. */
export function sparkline(values, { width = 72, height = 24, color = '#1f4fa3' } = {}) {
  const v = values.slice(-24), lo = Math.min(...v), hi = Math.max(...v), svg = s('svg', { width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' });
  if (v.length > 1) svg.append(s('path', { d: 'M' + v.map((x, i) => `${((i / (v.length - 1)) * (width - 4) + 2).toFixed(1)},${(height - 3 - ((x - lo) / (hi - lo || 1)) * (height - 6)).toFixed(1)}`).join('L'), fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  return svg;
}

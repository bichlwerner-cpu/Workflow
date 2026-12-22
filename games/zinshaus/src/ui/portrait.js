/** Platzhalter; wird durch gezeichnete Köpfe ersetzt. portrait(seed, { size, mood: 0..100, role }) → SVGElement */
import { s } from './dom.js';
export function portrait(seed, { size = 72 } = {}) { return s('svg', { width: size, height: size, viewBox: '0 0 72 72' }, s('circle', { cx: 36, cy: 36, r: 34, fill: `hsl(${seed % 360} 40% 70%)` })); }

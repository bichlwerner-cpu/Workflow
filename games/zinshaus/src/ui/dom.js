/** Kleine DOM-Helfer. h('button.btn', { onclick, title }, 'Text', kind, [kinder]) */
export function h(tag, props, ...children) {
  if (props instanceof Node || typeof props === 'string' || typeof props === 'number' || Array.isArray(props)) { children.unshift(props); props = null; }
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) a.startsWith('--') ? el.style.setProperty(a, b) : (el.style[a] = b);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'tip') el.dataset.tip = v;
    else if (k in el && !['list', 'form', 'type'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  append(el, children);
  return el;
}
function append(el, kids) { for (const c of kids) { if (c == null || c === false) continue; if (Array.isArray(c)) append(el, c); else el.append(c instanceof Node ? c : String(c)); } }
/** SVG-Element: s('path', { d: '…' }) */
export function s(tag, props = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) if (v != null) el.setAttribute(k, v);
  append(el, children);
  return el;
}
export const clear = (el) => { el.replaceChildren(); return el; };

/** Symbole, 24er-Raster, nur Linien. Weitere mit addIcons({ name: 'pfad' }) ergänzen. */
const ICONS = {
  market: 'M4 10l1.5-5h13L20 10M4 10v10h16V10M4 10c0 3 4 3 4 0c0 3 4 3 4 0c0 3 4 3 4 0c0 3 4 3 4 0M10 20v-5h4v5',
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6', bank: 'M3 9l9-5 9 5zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18M4 17h16',
  team: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM2.5 20c0-4 3-6 6.500-6s6.500 2 6.500 6M16 4.500a3.500 3.500 0 010 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500',
  gavel: 'M13 4l7 7M10.500 6.500l7 7M11 13l-7 7M14.500 2.500l-5.500 5.500 7 7 5.500-5.500zM12 21h9', news: 'M4 5h13v14H6a2 2 0 01-2-2zM17 9h3v8a2 2 0 01-2 2M7 9h7M7 12h7M7 15h4',
  rivals: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1 5 3.500 5M17 6h3c0 3-1 5-3.500 5', chart: 'M4 4v16h16M7 15l4-5 3 3 5-7', goals: 'M5 21V4M5 4h12l-2.500 4L17 12H5',
  pause: 'M8 5v14M16 5v14', play: 'M7 4.500l12 7.500-12 7.500z', fast: 'M4 5l8 7-8 7zM12 5l8 7-8 7z', faster: 'M2 6l6 6-6 6zM9 6l6 6-6 6zM16 6l6 6-6 6z',
  settings: 'M12 15.500a3.500 3.500 0 100-7 3.500 3.500 0 000 7zM12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M18.700 5.300l-2.100 2.100M7.400 16.600l-2.100 2.100',
  close: 'M6 6l12 12M18 6L6 18', check: 'M5 12.500l4.500 4.500L19 7', warn: 'M12 3.500l9.500 17h-19zM12 10v5M12 17.800v.1', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v6M12 7.500v.1', lock: 'M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 017 0v3',
  eye: 'M2 12s3.500-6.500 10-6.500S22 12 22 12s-3.500 6.500-10 6.500S2 12 2 12zM12 14.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z', doc: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 15.500h6', star: 'M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300l1.200-6.300L3 9.600l6.300-.8z', key: 'M8 14a4 4 0 100-8 4 4 0 000 8zM11 12.500l9 9M17 18.500l2-2M14.500 16l2-2',
  coin: 'M12 21a9 9 0 100-18 9 9 0 000 18zM15.500 8.500A4.500 4.500 0 008.800 12a4.500 4.500 0 006.700 3.500M6.800 11h6M6.800 13.200h5', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  hammer: 'M14 6l4 4M4 20l9-9M11 5l3-2 7 7-2 3-3-1-4-4z', brush: 'M14 4l6 6-8 6-4-4zM8 12c-3 0-4 3-4 8 5 0 8-1 8-4', bath: 'M3 12h18v2a5 5 0 01-5 5H8a5 5 0 01-5-5zM6 12V6a2.500 2.500 0 015 0M7 19l-1 2M17 19l1 2', wrench: 'M20 7a5 5 0 01-6.500 5.500L6 20l-2.500-2.500L11 10A5 5 0 0117 4l-3 3 2.500 2.500z',
  facade: 'M5 21V4h14v17M3 21h18M9 8h1.500M13.500 8H15M9 12h1.500M13.500 12H15M10 21v-5h4v5', insulation: 'M4 4h5v16H4zM12 4c3 2-1 4 2 6s-1 4 2 6-1 3 0 4M18 4v16', heat: 'M7 20V6M12 20V6M17 20V6M5 9h14M5 17h14', sun: 'M12 16a4 4 0 100-8 4 4 0 000 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400', moon: 'M20 14A8.500 8.500 0 119.500 4 7 7 0 0020 14z',
  lift: 'M5 3h14v18H5zM12 3v18M8 10l1-1.500L10 10M14 14l1 1.500 1-1.500', attic: 'M3 13l9-8 9 8M6 11v9h12v-9M10 14h4v3h-4z', camera: 'M4 8h4l1.500-2.500h5L16 8h4v11H4zM12 16.500a3 3 0 100-6 3 3 0 000 6z', sound: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM15.500 9a4 4 0 010 6M18 6.500a8 8 0 010 11', mute: 'M4 9.500h3.500L12 5.500v13l-4.500-4H4zM16 9.500l5 5M21 9.500l-5 5',
  layers: 'M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5', people: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4.500 3.500-7 8-7s8 2.500 8 7', crane: 'M7 21V4M4 21h6M7 4l13 3H7M7 7L4 8M17 7v5M15.500 12h3v2.500h-3zM7 4l-3 4', save: 'M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6', calendar: 'M4 6h16v14H4zM4 10h16M8 3.500V7M16 3.500V7', phone: 'M6 3h4l1.500 5L9 9.500a12 12 0 005.500 5.500L16 12.500l5 1.500v4a3 3 0 01-3 3A15 15 0 013 6a3 3 0 013-3z', heart: 'M12 20S4 15 4 9.500A4 4 0 0112 8a4 4 0 018 1.500C20 15 12 20 12 20z',
};
export const addIcons = (more) => Object.assign(ICONS, more);
export const icon = (name) => { const el = s('svg', { viewBox: '0 0 24 24', class: 'icon', 'aria-hidden': 'true' }); el.append(s('path', { d: ICONS[name] ?? ICONS.info })); return el; };

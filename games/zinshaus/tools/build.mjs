/** Baut dist/zinshaus.html: eine einzige Datei, läuft per Doppelklick ohne Internet. Three.js wird minifiziert eingebettet, der Spielcode bleibt lesbar. */
import { build } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url)), at = (p) => root + p;
const out = await build({
  entryPoints: [at('src/main.js')], bundle: true, write: false, format: 'iife', target: 'es2022', charset: 'utf8', legalComments: 'inline', supported: { 'dynamic-import': true },
  alias: { three: at('node_modules/three/build/three.module.min.js'), 'three/addons': at('node_modules/three/examples/jsm') },
});
const font = async (family, file) => { const b = await readFile(at(`node_modules/@fontsource-variable/${file}`)); return `@font-face{font-family:"${family}";font-style:normal;font-weight:1 1000;font-display:swap;src:url(data:font/woff2;base64,${b.toString('base64')}) format("woff2");unicode-range:${file.includes('latin-ext') ? 'U+0100-02BA,U+1E00-1E9F,U+1EF2-1EFF,U+2C60-2C7F' : 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'};}`; };
const fonts = (await Promise.all([
  font('Sofia Sans Variable', 'sofia-sans/files/sofia-sans-latin-wght-normal.woff2'), font('Sofia Sans Variable', 'sofia-sans/files/sofia-sans-latin-ext-wght-normal.woff2'),
  font('Sofia Sans Condensed Variable', 'sofia-sans-condensed/files/sofia-sans-condensed-latin-wght-normal.woff2'), font('Sofia Sans Condensed Variable', 'sofia-sans-condensed/files/sofia-sans-condensed-latin-ext-wght-normal.woff2'),
])).join('\n');
let html = (await readFile(at('index.html'), 'utf8')).replace('<link rel="stylesheet" href="styles/fonts-dev.css">\n', '');
const css = (await Promise.all([...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => readFile(at(m[1]), 'utf8')))).join('\n');
let first = true;
html = html.replace(/<link rel="stylesheet" href="[^"]+">\n?/g, () => (first ? ((first = false), `<style>\n${fonts}\n${css}</style>\n`) : ''));
html = html.replace(/<script type="importmap">.*?<\/script>\n?/s, '').replace(/<script type="module" src="src\/main\.js"><\/script>/, () => `<script>\n${out.outputFiles[0].text}</script>`);
await mkdir(at('dist'), { recursive: true });
await writeFile(at('dist/zinshaus.html'), html);
console.log(`dist/zinshaus.html  ${(html.length / 1024 / 1024).toFixed(2)} MB`);

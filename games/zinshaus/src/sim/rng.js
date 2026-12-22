/** Deterministischer Zufall (mulberry32). Der Zustand liegt als Zahl im Spielstand, damit Laden/Speichern reproduzierbar bleibt. */

/** Eigenständiger Generator für Stadtplan und Optik (unabhängig vom Spielstand). */
export function makeRng(seed) {
  const box = { rng: seed >>> 0 };
  const r = () => rand(box);
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => Math.floor(r.range(a, b + 1));
  r.pick = (list) => list[Math.floor(r() * list.length)];
  r.chance = (p) => r() < p;
  return r;
}

/** Zieht 0..1 und schreibt den neuen Zustand in state.rng. */
export function rand(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const range = (s, a, b) => a + (b - a) * rand(s);
export const int = (s, a, b) => Math.floor(range(s, a, b + 1));
export const pick = (s, list) => list[Math.floor(rand(s) * list.length)];
export const chance = (s, p) => rand(s) < p;
export const gauss = (s) => (rand(s) + rand(s) + rand(s) + rand(s) - 2) * 1.0;
/** items: [[wert, gewicht], …] */
export function weighted(s, items) {
  const total = items.reduce((a, [, w]) => a + w, 0);
  let x = rand(s) * total;
  for (const [v, w] of items) if ((x -= w) <= 0) return v;
  return items[items.length - 1][0];
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Stabiler Hash 0..1 aus Zahl/String (für Optik, ohne Zustand). */
export function hash01(x, salt = 0) {
  let h = 2166136261 ^ salt;
  const s = String(x);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

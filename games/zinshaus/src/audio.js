/**
 * Klang des Spiels, vollständig mit WebAudio erzeugt: Geräusche, eine kleine Kaffeehauskapelle und die Stadt dahinter.
 *
 * createAudio(settings) → { play(name), setMusic(0..1), setVolume(0..1), setMood(mood), setAmbience({ night, snow }) }
 *   Stimmungen: 'calm' | 'boom' | 'crisis' | 'menu' | 'auction'
 *
 * Aufbau: Klänge (einmal berechnete Samples) → Mischpult (createRig) → Geräusche (playEffect), Kapelle (Band), Stadt (City).
 * Alles ab dem Mischpult läuft in jedem BaseAudioContext, also auch offline zum Nachmessen.
 */
import { makeRng, clamp, lerp } from './sim/rng.js';

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
const ratio = (semitones) => 2 ** (semitones / 12);
const mod = (a, n) => ((a % n) + n) % n;
const sum = (list) => list.reduce((a, x) => a + x, 0);

// ───────────────────────────── Klangerzeugung ─────────────────────────────

/**
 * Berechnet einen Klang und bringt ihn auf Spitzenpegel 1. Braucht keinen AudioContext, darf also vor dem ersten Klick entstehen.
 * fade: Anteil am Ende, der ausgeblendet wird (0 bei Schleifen).
 */
function sample(seconds, channels, paint, rate = 32000, fade = 0.25) {
  const length = Math.ceil(seconds * rate), data = Array.from({ length: channels }, () => new Float32Array(length));
  paint(data, rate);
  let peak = 1e-9;
  for (const d of data) for (let i = 0; i < length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const tail = Math.round(length * fade), buffer = new AudioBuffer({ length, numberOfChannels: channels, sampleRate: rate });
  data.forEach((d, c) => {
    for (let i = 0; i < length; i++) d[i] /= peak;
    for (let i = 0; i < tail; i++) d[length - 1 - i] *= Math.sin((Math.PI / 2) * (i / tail));
    buffer.copyToChannel(d, c);
  });
  return buffer;
}

/** Addiert eine ausklingende Schwingung; als Rekursion nur zwei Multiplikationen je Abtastwert. */
function ring(out, rate, f, amp, tau, at = 0, phase = 0) {
  if (f > rate * 0.45) return;
  const w = (2 * Math.PI * f) / rate, r = Math.exp(-1 / (tau * rate)), a = 2 * r * Math.cos(w), b = r * r;
  const start = Math.floor(at * rate), end = Math.min(out.length, start + Math.ceil(tau * 9 * rate));
  let y1 = (amp / r) * Math.sin(phase - w), y2 = (amp / b) * Math.sin(phase - 2 * w);
  for (let i = start; i < end; i++) { const y = a * y1 - b * y2; y2 = y1; y1 = y; out[i] += y; }
}

const fall = (k) => (x) => Math.exp(-k * x) * (1 - x);
const swell = (power = 1) => (x) => Math.sin(Math.PI * x) ** power;
const puff = (attack, k) => (x) => Math.min(1, x / attack) * Math.exp(-k * x) * (1 - x);

/** Addiert gefiltertes Rauschen; die Filterfrequenz gleitet auf Wunsch von f nach to. */
function hiss(out, rate, rng, { at = 0, dur, f, to = f, q = 0.8, kind = 'band', amp = 1, shape = fall(5) }) {
  const start = Math.floor(at * rate), n = Math.min(out.length - start, Math.floor(dur * rate)), k = 1 / q;
  let s1 = 0, s2 = 0, g = 0, norm = 0;
  for (let i = 0; i < n; i++) {
    const x = i / n;
    if (!(i & 31)) { g = Math.tan(Math.PI * Math.min(0.45, (f * (to / f) ** x) / rate)); norm = 1 / (1 + g * (g + k)); }
    const high = (rng() * 2 - 1 - (g + k) * s1 - s2) * norm, band = g * high + s1, low = g * band + s2;
    s1 = g * high + band; s2 = g * band + low;
    out[start + i] += amp * shape(x) * (kind === 'low' ? low : kind === 'high' ? high : band * k);
  }
}

/** Weicher Anschlag: die ersten Millisekunden steigen an, statt zu knacken. */
const soften = (out, rate, seconds) => { for (let i = 0, n = seconds * rate * 6; i < n && i < out.length; i++) out[i] *= 1 - Math.exp(-i / (seconds * rate)); };

/** Körper aus Eigenschwingungen [Hz, Stärke, Abklingzeit, Beginn?] plus Aufschlaggeräusche. */
const struck = (seconds, modes, noises = [], rate = 32000) => sample(seconds, 1, ([out], sr) => {
  const rng = makeRng(Math.round(modes[0]?.[0] ?? 1) + 17);
  for (const [f, amp, tau, at = 0] of modes) ring(out, sr, f, amp, tau, at, 0.3);
  for (const n of noises) hiss(out, sr, rng, n);
}, rate);

/** Filzklavier: leicht verstimmte Saiten mit zweistufigem Ausklang, weicher Hammer, Holz des Gehäuses. */
function feltPiano(midi) {
  const f0 = hz(midi), rng = makeRng(midi * 7919), tau = 3.3 * 2 ** (-(midi - 36) / 18), stiff = 0.00016 * 2 ** ((midi - 40) / 11);
  return sample(clamp(tau * 4.2, 1.3, 6), 2, (channels, rate) => {
    const cents = [rng.range(-1.1, -0.3), rng.range(-0.2, 0.3), rng.range(0.4, 1.2)];
    for (let n = 1; n <= 15; n++) {
      const f = n * f0 * Math.sqrt(1 + stiff * n * n);
      if (f > 7200) break;
      const amp = (f / (f + 55)) * Math.abs(Math.sin((Math.PI * n) / 8.3)) ** 0.4 / n ** 0.72 / (1 + (f / 1150) ** 2), slow = tau / (1 + 0.3 * (n - 1));
      channels.forEach((out, c) => {
        ring(out, rate, f * ratio(cents[c] / 100), amp * 0.76, slow * 0.42, 0, rng() * 0.6);
        ring(out, rate, f * ratio(cents[c + 1] / 100), amp * 0.27, slow * 1.5, 0, rng() * 0.6);
      });
    }
    channels.forEach((out) => {
      soften(out, rate, 0.0022 + 0.002 * clamp((72 - midi) / 36, 0, 1));
      hiss(out, rate, rng, { dur: 0.07, f: 420 + midi * 9, q: 0.7, kind: 'low', amp: 0.16, shape: puff(0.05, 6) });
      ring(out, rate, 118, 0.07, 0.022); ring(out, rate, 236, 0.045, 0.016);
    });
  }, midi < 60 ? 24000 : 32000);
}

/** Gezupfte Saite für Kontrabass und Gitarre. body: Resonanzen des Korpus. */
function pluckedString(midi, { seconds, tau, spot, slope, damp, body, finger, bloom = 0, rate = 24000 }) {
  const f0 = hz(midi), rng = makeRng(midi * 104729);
  return sample(seconds, 1, ([out], sr) => {
    for (let n = 1; n <= 22; n++) {
      const f = n * f0 * Math.sqrt(1 + 0.00006 * n * n), amp = (Math.abs(Math.sin(Math.PI * n * spot)) / n ** slope) * (f / (f + 60)), t = tau / (1 + damp * (n - 1));
      ring(out, sr, f, amp, t, 0, 0.2);
      if (bloom && n > 1) ring(out, sr, f, -amp * bloom, 0.035, 0, 0.2);
    }
    for (const [f, amp, t] of body) ring(out, sr, f, amp, t);
    soften(out, sr, 0.0012);
    hiss(out, sr, rng, { dur: 0.03, ...finger });
  }, rate);
}
const uprightBass = (midi) => pluckedString(midi, { seconds: 2.4, tau: 0.95 * 2 ** (-(midi - 28) / 34), spot: 0.21, slope: 0.95, damp: 0.24, bloom: 0.55, body: [[98, 0.16, 0.07], [172, 0.12, 0.045]], finger: { f: 700, q: 0.6, kind: 'low', amp: 0.3, dur: 0.035 } });
const nylonGuitar = (midi) => pluckedString(midi, { seconds: 2, tau: 0.75 * 2 ** (-(midi - 50) / 26), spot: 0.17, slope: 1.25, damp: 0.42, body: [[104, 0.14, 0.05], [212, 0.12, 0.035], [396, 0.05, 0.02]], finger: { f: 2100, q: 0.7, amp: 0.12, dur: 0.014 }, rate: 32000 });

/** Vibraphon: Grundton, Doppeloktave und ein Hauch Metall. */
const vibraphone = (midi) => sample(3.4, 1, ([out], rate) => {
  const f = hz(midi), tau = 1.25 * 2 ** (-(midi - 65) / 30);
  ring(out, rate, f, 1, tau); ring(out, rate, f * 1.0009, 0.22, tau * 1.3); ring(out, rate, f * 3.98, 0.16, tau * 0.16); ring(out, rate, f * 9.6, 0.035, 0.03);
  soften(out, rate, 0.0015);
  hiss(out, rate, makeRng(midi), { dur: 0.02, f: 900, kind: 'low', amp: 0.12 });
});
/** Klangstab für Türglocke und Glockenspiel. */
const chimeBar = (midi) => struck(2.2, [[1, 1, 0.6], [1.002, 0.35, 0.8], [2.76, 0.3, 0.2], [5.4, 0.12, 0.07]].map(([r, a, t]) => [r * hz(midi), a, t * 2 ** (-(midi - 72) / 24)]), [{ dur: 0.008, f: 3000, amp: 0.12 }]);

/** Kurzer Ruf eines Bieters: Grundton mit Formanten eines Vokals. */
const shout = (f0, formants, rise) => sample(0.17, 1, ([out], rate) => {
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length, f = f0 * (1 + rise * Math.sin(x * 2.2)); phase += (2 * Math.PI * f) / rate;
    let v = 0;
    for (let h = 1; h * f < 3400; h++) v += Math.sin(h * phase) * (0.05 / h + sum(formants.map(([ff, a]) => a / (1 + ((h * f - ff) / (55 + ff * 0.05)) ** 2)))) / h ** 0.25;
    out[i] = v * Math.min(1, x / 0.12) * (1 - x) ** 1.3;
  }
}, 16000);

/** Vogelruf aus kurzen Pfeifbögen. */
const birdSong = (seed) => sample(1.5, 1, ([out], rate) => {
  const rng = makeRng(seed), base = rng.range(2100, 3300), notes = rng.int(3, 6);
  let at = 0;
  for (let n = 0; n < notes; n++) {
    const dur = rng.range(0.06, 0.2), f = base * rng.range(0.82, 1.35), bend = rng.range(-0.3, 0.3), trill = rng.chance(0.3) ? rng.range(18, 32) : 0, amp = rng.range(0.5, 1), start = Math.floor(at * rate), len = Math.floor(dur * rate);
    let phase = 0;
    for (let i = 0; i < len && start + i < out.length; i++) {
      const x = i / len; phase += (2 * Math.PI * f * (1 + bend * x + (trill ? 0.05 * Math.sin(2 * Math.PI * trill * x * dur) : 0))) / rate;
      out[start + i] += amp * (Math.sin(phase) + 0.12 * Math.sin(2 * phase)) * Math.sin(Math.PI * x) ** 1.5;
    }
    at += dur + rng.range(0.02, 0.12);
  }
});

/** Fernes Rauschen der Stadt als nahtlose Schleife. */
const cityHum = () => sample(9, 2, (channels, rate) => channels.forEach((out, c) => {
  const rng = makeRng(311 + c), fade = rate * 2, long = new Float32Array(out.length + fade);
  hiss(long, rate, rng, { dur: long.length / rate, f: 150, q: 0.6, kind: 'low', amp: 1, shape: () => 1 });
  hiss(long, rate, rng, { dur: long.length / rate, f: 620, q: 0.5, amp: 0.05, shape: () => 1 });
  for (let i = 0; i < out.length; i++) { const x = i < fade ? i / fade : 1; out[i] = long[i] * Math.sqrt(x) + (x < 1 ? long[out.length + i] * Math.sqrt(1 - x) : 0); }
}), 16000, 0);

const noiseBand = (seconds, bands, rate = 32000) => sample(seconds, 2, (channels, sr) => channels.forEach((out, c) => { const rng = makeRng(97 + c * 13 + Math.round(seconds * 1000)); for (const b of bands) hiss(out, sr, rng, b); }), rate);
const crackle = (seconds, count, seed) => struck(seconds, [], Array.from({ length: count }, (_, i) => { const r = makeRng(seed + i * 31); return { at: r() ** 1.3 * seconds * 0.8, dur: r.range(0.006, 0.045), f: r.range(1500, 6200), q: 1.2, amp: r() ** 2 + 0.08, shape: fall(6) }; }).concat({ dur: seconds, f: 2600, to: 4200, q: 0.5, amp: 0.07, shape: swell(1.5) }));

/** Alle Klänge ohne feste Tonhöhe. */
const SOUNDS = {
  // Oberfläche
  tock: () => struck(0.16, [[590, 1, 0.024], [1180, 0.35, 0.013], [2240, 0.2, 0.007]], [{ dur: 0.006, f: 3200, amp: 0.25 }]),
  click: () => struck(0.06, [[1720, 1, 0.006], [3150, 0.5, 0.004]], [{ dur: 0.004, f: 4200, amp: 0.4 }]),
  slideUp: () => noiseBand(0.17, [{ dur: 0.17, f: 700, to: 2600, q: 0.9, shape: swell(1.4) }]),
  slideDown: () => noiseBand(0.16, [{ dur: 0.16, f: 2300, to: 600, q: 0.9, shape: puff(0.2, 2) }]),
  mallet: () => struck(0.5, [[220, 1, 0.07], [876, 0.25, 0.022], [2050, 0.06, 0.01]], [{ dur: 0.02, f: 500, kind: 'low', amp: 0.2 }]),
  tick: () => struck(0.08, [[2480, 1, 0.0055], [3900, 0.5, 0.004], [1130, 0.5, 0.011]], [{ dur: 0.003, f: 5000, amp: 0.4 }]),
  // Geld und Geschäft
  coin: () => struck(0.7, [[4180, 1, 0.1], [6230, 0.8, 0.08], [7890, 0.45, 0.06], [9650, 0.3, 0.045], [5210, 0.45, 0.13], [2790, 0.15, 0.05]], [{ dur: 0.003, f: 7000, amp: 0.4 }], 44100),
  key: () => struck(0.4, [[3350, 0.7, 0.04], [5120, 1, 0.06], [6890, 0.6, 0.045], [8800, 0.3, 0.025], [1980, 0.2, 0.02]], [{ dur: 0.004, f: 6000, amp: 0.5 }], 44100),
  stamp: () => struck(0.4, [[72, 1, 0.055], [126, 0.8, 0.04], [214, 0.4, 0.028], [430, 0.16, 0.012]], [{ dur: 0.045, f: 1500, q: 0.6, amp: 0.5 }, { at: 0.01, dur: 0.1, f: 3600, amp: 0.1 }]),
  clunk: () => struck(0.25, [[164, 1, 0.03], [512, 0.6, 0.018], [1340, 0.4, 0.011]], [{ dur: 0.02, f: 2400, amp: 0.4 }]),
  till: () => struck(1.8, [[2093, 1, 0.42], [2101, 0.45, 0.5], [4310, 0.22, 0.2], [5650, 0.35, 0.16], [8300, 0.1, 0.06]], [{ dur: 0.004, f: 5000, amp: 0.3 }]),
  drawer: () => noiseBand(0.34, [{ dur: 0.32, f: 420, to: 900, q: 0.7, shape: swell(0.8) }, { dur: 0.3, f: 2600, q: 0.6, amp: 0.25, shape: swell(1.2) }]),
  paper: () => crackle(0.42, 26, 5),
  flap: () => struck(0.3, [[330, 0.7, 0.028], [905, 0.6, 0.022], [1870, 0.4, 0.014], [2960, 0.15, 0.01]], [{ dur: 0.012, f: 2200, amp: 0.4 }]),
  // Haus und Baustelle
  plate: () => struck(1.3, [[286, 0.8, 0.08], [472, 0.6, 0.12], [795, 1, 0.19], [1183, 0.6, 0.17], [1710, 0.45, 0.14], [2480, 0.3, 0.1], [3560, 0.18, 0.07], [5200, 0.08, 0.04]], [{ dur: 0.01, f: 2600, amp: 0.4 }]),
  nail: () => struck(0.3, [[232, 1, 0.022], [470, 0.5, 0.016], [1480, 0.4, 0.018], [2630, 0.7, 0.03], [3900, 0.32, 0.022], [5300, 0.18, 0.014]], [{ dur: 0.008, f: 3000, amp: 0.7 }]),
  thud: () => struck(0.9, [[47, 0.9, 0.15], [71, 1, 0.1], [117, 0.5, 0.055]], [{ dur: 0.09, f: 240, q: 0.6, kind: 'low', amp: 0.5 }]),
  // Gericht
  gavel: () => struck(0.5, [[94, 0.75, 0.075], [178, 1, 0.07], [391, 0.8, 0.046], [655, 0.6, 0.032], [1080, 0.42, 0.02], [1760, 0.28, 0.012], [2900, 0.14, 0.007]], [{ dur: 0.012, f: 2000, amp: 0.8 }]),
  paddle: () => struck(0.2, [[410, 1, 0.017], [842, 0.6, 0.012], [1620, 0.3, 0.007]], [{ dur: 0.007, f: 2800, amp: 0.4 }]),
  shout0: () => shout(142, [[540, 1], [1650, 0.45], [2450, 0.2]], 0.1), shout1: () => shout(188, [[720, 1], [1220, 0.6], [2550, 0.18]], 0.14), shout2: () => shout(118, [[430, 1], [820, 0.6], [2300, 0.14]], 0.08), shout3: () => shout(224, [[610, 1], [1880, 0.45], [2700, 0.2]], 0.12),
  // Schlagzeug mit Besen
  swirl: () => noiseBand(1.9, [{ dur: 1.9, f: 2600, to: 3600, q: 0.5, shape: (x) => Math.sin(Math.PI * x ** 0.7) ** 1.4 * (0.75 + 0.25 * Math.sin(x * 21)) }]),
  tap0: () => noiseBand(0.2, [{ dur: 0.2, f: 3100, q: 0.45, shape: puff(0.03, 8) }, { dur: 0.05, f: 320, kind: 'low', amp: 0.7 }]),
  tap1: () => noiseBand(0.24, [{ dur: 0.24, f: 2700, q: 0.45, shape: puff(0.05, 8) }, { dur: 0.05, f: 290, kind: 'low', amp: 0.7 }]),
  chick: () => noiseBand(0.09, [{ dur: 0.09, f: 7200, q: 0.8, kind: 'high', shape: puff(0.03, 8) }], 44100),
  kick: () => struck(0.35, [[52, 1, 0.07], [66, 0.6, 0.035]], [{ dur: 0.02, f: 300, kind: 'low', amp: 0.2 }]),
  ride: () => struck(1.3, [[2130, 0.2, 0.3], [3170, 0.3, 0.4], [3890, 0.4, 0.34], [4710, 0.4, 0.38], [5420, 0.45, 0.3], [6350, 0.4, 0.33], [7280, 0.35, 0.25], [8410, 0.3, 0.2], [9870, 0.2, 0.15]], [{ dur: 0.25, f: 8000, kind: 'high', amp: 0.25 }], 44100),
  // Stadt
  hum: cityHum,
  church: () => struck(7, [[98, 0.5, 2.6], [196, 0.8, 1.9], [196.7, 0.5, 2.2], [233.6, 0.75, 1.6], [294.5, 0.3, 1.1], [392, 1, 1.2], [393.4, 0.5, 1.3], [493, 0.22, 0.6], [589, 0.35, 0.6], [786, 0.3, 0.4], [1068, 0.12, 0.2]], [{ dur: 0.03, f: 900, amp: 0.15 }], 16000),
  tram: () => struck(1.2, [0, 0.19].flatMap((at) => [[1180, 1, 0.16, at], [2390, 0.5, 0.12, at], [3510, 0.35, 0.08, at], [4980, 0.15, 0.05, at]])),
  car: () => sample(6, 2, (channels, rate) => channels.forEach((out, c) => { const rng = makeRng(71 + c); hiss(out, rate, rng, { at: c * 0.5, dur: 5.4, f: 420, to: 330, q: 0.5, kind: 'low', shape: swell(3) }); hiss(out, rate, rng, { at: 0.2 + c * 0.5, dur: 5, f: 1300, q: 0.5, amp: 0.1, shape: swell(6) }); }), 16000),
  bird0: () => birdSong(3), bird1: () => birdSong(14), bird2: () => birdSong(15), bird3: () => birdSong(92),
};
/** Gestimmte Klänge: tiefster und höchster Ton des Vorrats, Abstand der Samples, Rechenvorschrift. */
const TONES = { piano: [33, 96, 3, feltPiano], bass: [28, 52, 4, uprightBass], guitar: [43, 79, 4, nylonGuitar], vibes: [53, 89, 4, vibraphone], chime: [64, 92, 7, chimeBar] };

const bank = new Map();
const cached = (key, build) => { let b = bank.get(key); if (!b) bank.set(key, (b = build())); return b; };
const sound = (name) => cached(name, SOUNDS[name]);
/** Nächstliegendes Sample und die Abspielgeschwindigkeit für die gewünschte Tonhöhe. */
function pitched(name, midi) {
  const [low, high, gap, build] = TONES[name], root = clamp(low + Math.round((midi - low) / gap) * gap, low, low + Math.floor((high - low) / gap) * gap);
  return [cached(name + root, () => build(root)), ratio(midi - root)];
}
/** Alles, was vorab gerechnet werden kann, als Liste kleiner Arbeitsschritte. */
const preparations = () => [
  ...Object.keys(SOUNDS).map((name) => () => sound(name)),
  ...Object.entries(TONES).flatMap(([name, [low, high, gap]]) => Array.from({ length: Math.floor((high - low) / gap) + 1 }, (_, i) => () => pitched(name, low + i * gap))),
];

// ───────────────────────────── Mischpult ─────────────────────────────

/** Nachhall als Rauschen, dessen Höhen schneller verklingen, mit ein paar frühen Wänden. */
function impulse(ctx, seconds, bright, seed) {
  const rate = ctx.sampleRate, length = Math.ceil(seconds * rate), buffer = new AudioBuffer({ length, numberOfChannels: 2, sampleRate: rate });
  for (let c = 0; c < 2; c++) {
    const rng = makeRng(seed + c), out = buffer.getChannelData(c);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const x = i / length, open = bright * (1 - x) ** 2 + 0.03;
      low += open * (rng() * 2 - 1 - low);
      out[i] = low * Math.exp(-6.5 * x) * Math.min(1, i / (0.012 * rate)) / Math.sqrt(open);
    }
    for (let e = 0; e < 7; e++) out[Math.floor(rng.range(0.006, 0.05) * rate)] += rng.range(-1, 1) * 1.6;
  }
  return buffer;
}

/** Baut alle festen Wege: Instrumente → Musik bzw. Geräusche → Begrenzer → Ausgang. */
export function createRig(ctx, destination = ctx.destination) {
  const gain = (value, to) => { const g = new GainNode(ctx, { gain: value }); if (to) g.connect(to); return g; };
  // Der Kompressor hebt von sich aus um rund 5 dB an, post nimmt das wieder weg; die Kennlinie hält die Spitzen sicher unter −1 dBFS.
  const curve = new Float32Array(2049).map((_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return Math.sign(x) * (a < 0.6 ? a : 0.6 + 0.27 * Math.tanh((a - 0.6) / 0.27)); });
  const shaper = new WaveShaperNode(ctx, { curve }), post = gain(0.565, shaper), limiter = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.003, release: 0.2 });
  shaper.connect(destination); limiter.connect(post);
  const room = (seconds, bright, seed, to) => { const c = new ConvolverNode(ctx, { buffer: impulse(ctx, seconds, bright, seed) }); c.connect(to); return c; };
  // Musik: Mischung → Klangfarbe → Blende → Absenkung bei Fanfaren → Lautstärke
  const musicVolume = gain(0, limiter), duck = gain(1, musicVolume), fade = gain(1, duck), colour = new BiquadFilterNode(ctx, { type: 'highshelf', frequency: 1800, gain: 0 }), musicRoom = room(1.7, 0.42, 7, colour);
  colour.connect(fade);
  const soundVolume = gain(0, limiter), street = room(2.8, 0.3, 23, soundVolume), city = gain(0.4, soundVolume), cityWet = gain(1, street);
  /** Kanalzug: Eingang mit Pegel, Position im Raum und Anteil am Hall. */
  const strip = (level, pan, send, dry, wet) => { const input = gain(level), place = new StereoPannerNode(ctx, { pan }); input.connect(place).connect(dry); input.connect(gain(send, wet)); return input; };
  const vibesLevel = strip(0.6, 0.34, 0.4, colour, musicRoom), tremolo = gain(0.86, vibesLevel), motor = new OscillatorNode(ctx, { frequency: 4.6 });
  motor.connect(gain(0.14, tremolo.gain)); motor.start();
  return {
    ctx, musicVolume, soundVolume, duck, fade, colour, city, cityWet,
    strips: {
      piano: strip(0.62, -0.08, 0.2, colour, musicRoom), bass: strip(0.62, 0.05, 0.06, colour, musicRoom), guitar: strip(0.75, 0.26, 0.2, colour, musicRoom), vibes: tremolo,
      accordion: strip(0.75, -0.32, 0.3, colour, musicRoom), drums: strip(0.75, 0.12, 0.14, colour, musicRoom),
      near: strip(1, 0, 0.05, soundVolume, street), hall: strip(1, 0, 0.3, soundVolume, street), stage: strip(0.42, 0, 0.32, soundVolume, street),
    },
    reed: ctx.createPeriodicWave(new Float32Array(14), new Float32Array([0, 1, 0.62, 0.5, 0.36, 0.3, 0.2, 0.15, 0.1, 0.075, 0.05, 0.035, 0.025, 0.015])),
  };
}

/** Spielt ein Sample. hold: Sekunden bis zum Loslassen. */
function voice(rig, buffer, out, t, { gain = 1, rate = 1, cutoff = 0, pan = 0, hold = Infinity, release = 0.1, glide = 0, loop = false } = {}) {
  const { ctx } = rig, source = new AudioBufferSourceNode(ctx, { buffer, playbackRate: rate, loop }), amp = new GainNode(ctx, { gain });
  let node = source;
  if (cutoff) { const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: Math.min(cutoff, 15000), Q: 0.3 }); node.connect(f); node = f; }
  node.connect(amp);
  if (pan) { const p = new StereoPannerNode(ctx, { pan: clamp(pan, -1, 1) }); amp.connect(p).connect(out); } else amp.connect(out);
  if (glide) { source.playbackRate.setValueAtTime(rate * ratio(glide), t); source.playbackRate.setTargetAtTime(rate, t, 0.025); }
  source.start(t);
  if (hold < buffer.duration / rate) { amp.gain.setValueAtTime(gain, t + hold); amp.gain.setTargetAtTime(0, t + hold, release / 3); source.stop(t + hold + release * 2.6); }
  return track(rig, source);
}
/** Die Kapelle merkt sich ihre klingenden Quellen, damit ein Stück sauber abgebrochen werden kann. */
function track({ voices }, source) { if (voices) { voices.add(source); source.onended = () => voices.delete(source); } return source; }

/** Gehaltener Ton aus Oszillatoren: Akkordeon und Blech. */
function sustained(rig, out, t, { waves, gain, hold, attack, release, filter }) {
  const { ctx } = rig, amp = new GainNode(ctx, { gain: 0 }), tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: filter[0], Q: 0.6 });
  const end = t + Math.max(hold, attack);
  amp.gain.setValueAtTime(0, t); amp.gain.linearRampToValueAtTime(gain * 0.86, t + attack); amp.gain.linearRampToValueAtTime(gain, lerp(t + attack, end, 0.6)); amp.gain.linearRampToValueAtTime(gain * 0.8, end); amp.gain.setTargetAtTime(0, end, release / 3);
  tone.frequency.setValueAtTime(filter[0], t); tone.frequency.linearRampToValueAtTime(filter[1], t + attack * 1.6); tone.frequency.setTargetAtTime(filter[2], t + attack * 1.6, 0.25);
  tone.connect(amp).connect(out);
  for (const { frequency, detune, level = 1, wave, type } of waves) {
    const o = new OscillatorNode(ctx, { frequency, detune }), g = new GainNode(ctx, { gain: level });
    if (wave) o.setPeriodicWave(wave); else o.type = type;
    o.connect(g).connect(tone); o.start(t); o.stop(end + release * 2.6); track(rig, o);
  }
}

/** Spielweise je Instrument: (rig, Ziel, Zeit, Tonhöhe bzw. Name, Stärke 0..1, Dauer in Sekunden) */
const PLAYERS = {
  piano(rig, out, t, midi, vel, dur) { const [b, rate] = pitched('piano', midi); voice(rig, b, out, t, { rate, gain: vel ** 1.5, cutoff: 420 + 3600 * vel ** 1.25 + hz(midi) * 1.2, hold: dur, release: midi > 87 ? 0.9 : 0.26, pan: (midi - 64) / 120 }); },
  bass(rig, out, t, midi, vel, dur) { const [b, rate] = pitched('bass', midi); voice(rig, b, out, t, { rate, gain: vel ** 1.3, cutoff: 700 + 1700 * vel, hold: dur, release: 0.14, glide: 0.22 }); },
  guitar(rig, out, t, midi, vel, dur) { const [b, rate] = pitched('guitar', midi); voice(rig, b, out, t, { rate, gain: vel ** 1.4, cutoff: 900 + 4200 * vel, hold: dur, release: 0.16 }); },
  vibes(rig, out, t, midi, vel, dur) { const [b, rate] = pitched('vibes', midi); voice(rig, b, out, t, { rate, gain: vel ** 1.4, cutoff: 900 + 6000 * vel, hold: dur + 0.25, release: 0.5 }); },
  accordion(rig, out, t, midi, vel, dur) {
    const f = hz(midi), wave = rig.reed;
    sustained(rig, out, t, { waves: [{ frequency: f, detune: -5, wave }, { frequency: f, detune: 6, wave, level: 0.8 }, { frequency: f / 2, detune: 1, wave, level: 0.28 }], gain: 0.55 * vel ** 1.3, hold: dur, attack: 0.055, release: 0.12, filter: [700, 1300 + 1900 * vel, 1100 + 1500 * vel] });
  },
  brass(rig, out, t, midi, vel, dur) {
    const f = hz(midi);
    sustained(rig, out, t, { waves: [{ frequency: f, detune: -4, type: 'sawtooth' }, { frequency: f, detune: 5, type: 'sawtooth', level: 0.8 }, { frequency: f, detune: 0, type: 'sine', level: 0.7 }], gain: 0.3 * vel ** 1.2, hold: dur, attack: 0.045, release: 0.16, filter: [320 + f * 0.6, 700 + f * 2 + 900 * vel, 420 + f * 1.5 + 400 * vel] });
  },
  chime(rig, out, t, midi, vel) { const [b, rate] = pitched('chime', midi); voice(rig, b, out, t, { rate, gain: vel }); },
  drums(rig, out, t, name, vel, dur) { voice(rig, sound(name), out, t, name === 'swirl' ? { gain: vel, rate: 1.9 / dur } : { gain: vel, rate: name === 'ride' ? 1 : 0.94 + vel * 0.12 }); },
};
const playNote = (rig, instrument, t, midi, vel, dur, out = rig.strips[instrument]) => PLAYERS[instrument](rig, out, t, midi, vel, dur);

// ───────────────────────────── Geräusche ─────────────────────────────

/**
 * Name → [Mindestabstand in Sekunden, Rezept]. Das Rezept bekommt k:
 *   k.hit(Klang, ab, Pegel, { rate, pan, hall })   k.note(Instrument, ab, Tonhöhe, Stärke, Dauer)
 *   k.duck(Sekunden) senkt die Musik ab   k.key = Grundton des laufenden Stücks (nahe c'')   k.vary(x) = 1 ± x   k.count = Zähler je Name
 */
const EFFECTS = {
  select: [0.05, (k) => k.hit('tock', 0, 0.27, { rate: k.vary(0.04) })],
  click: [0.04, (k) => k.hit('click', 0, 0.3, { rate: k.vary(0.06) })],
  open: [0.09, (k) => { k.hit('slideUp', 0, 0.15, { rate: k.vary(0.05) }); k.hit('tock', 0.085, 0.16, { rate: 1.18 }); }],
  close: [0.09, (k) => { k.hit('slideDown', 0, 0.17, { rate: k.vary(0.05) }); k.hit('tock', 0.07, 0.14, { rate: 0.84 }); }],
  error: [0.25, (k) => { k.hit('mallet', 0, 0.25); k.hit('mallet', 0.13, 0.27, { rate: ratio(-3) }); }],
  tick: [0.12, (k) => k.hit('tick', 0, 0.62, { rate: k.count % 2 ? 0.86 : 1, hall: true })],
  month: [0.7, (k) => { k.hit('tick', 0, 0.035, { rate: 0.7 }); k.hit('paper', 0.01, 0.022, { rate: 1.5 }); }],

  coin: [0.16, (k) => { const r = k.vary(0.05); k.hit('coin', 0, 0.16, { rate: r, pan: -0.1 }); k.hit('coin', k.rng.range(0.055, 0.085), 0.21, { rate: r * 1.12, pan: 0.1 }); }],
  buy: [0.4, (k) => {
    for (let i = 0; i < 5; i++) k.hit('key', i * 0.045 + k.rng() * 0.02, k.rng.range(0.07, 0.15), { rate: k.vary(0.14), pan: k.rng.range(-0.25, 0.25) });
    k.hit('stamp', 0.36, 0.66); k.hit('paper', 0.37, 0.12);
    [[0, 0.52], [7, 0.6], [12, 0.68]].forEach(([s, at]) => k.note('piano', at, k.key - 12 + s, 0.52, 1.6));
  }],
  sell: [0.4, (k) => {
    k.hit('clunk', 0, 0.34); k.hit('clunk', 0.055, 0.24, { rate: 1.3 }); k.hit('till', 0.1, 0.17, { rate: k.vary(0.015), hall: true }); k.hit('drawer', 0.12, 0.1); k.hit('clunk', 0.4, 0.4, { rate: 0.8 });
    for (let i = 0; i < 4; i++) k.hit('coin', 0.43 + i * 0.05 + k.rng() * 0.03, k.rng.range(0.045, 0.1), { rate: k.vary(0.12), pan: k.rng.range(-0.3, 0.3) });
  }],
  letter: [0.4, (k) => { k.hit('flap', 0, 0.4, { rate: k.vary(0.05) }); k.hit('paper', 0.06, 0.4); k.hit('flap', 0.3, 0.26, { rate: 1.12 }); k.hit('tock', 0.46, 0.2, { rate: 0.6 }); }],
  tenant: [0.8, (k) => { k.note('chime', 0, k.key + 4, 0.5); k.note('chime', 0.42, k.key, 0.54); }],
  bad: [0.5, (k) => { k.hit('thud', 0, 0.5); k.note('piano', 0.03, k.key - 24, 0.6, 0.9); k.note('piano', 0.05, k.key - 18, 0.4, 0.7); }],

  sign: [0.4, (k) => { k.hit('nail', 0, 0.2, { rate: 1.15 }); k.hit('nail', 0.15, 0.22, { rate: 1.22 }); k.hit('plate', 0.36, 0.3, { rate: k.vary(0.03), hall: true }); k.hit('plate', 0.45, 0.1, { rate: 1.02 }); }],
  works: [0.6, (k) => { const r = k.vary(0.06); [0, 0.21, 0.41].forEach((at, i) => k.hit('nail', at + k.rng() * 0.012, 0.42 + i * 0.06, { rate: r * (1 + i * 0.05), pan: 0.08 })); }],
  done: [0.8, (k) => {
    k.duck(1.3);
    [[0, -5], [0.13, 0], [0.26, 4]].forEach(([at, s]) => { k.note('brass', at, k.key - 12 + s, 0.72, 0.12); k.note('chime', at, k.key + 12 + s, 0.16); });
    [-5, 0, 4, 7].forEach((s) => k.note('brass', 0.39, k.key - 12 + s, 0.66, 0.6)); k.note('chime', 0.39, k.key + 19, 0.2);
  }],
  level: [2, (k) => {
    k.duck(3);
    [0, 0.15, 0.3].forEach((at) => { k.note('brass', at, k.key - 5, 0.62, 0.1); k.note('brass', at, k.key - 12, 0.5, 0.1); });
    const base = k.key > 74 ? k.key - 12 : k.key, chords = [[0.45, 0.5, [-12, -5, 0, 4]], [0.98, 0.3, [-7, 0, 5, 9]], [1.32, 0.3, [-5, 2, 5, 11]], [1.66, 1.35, [-12, -5, 4, 7, 12]]];
    for (const [at, dur, tones] of chords) { tones.forEach((s, i) => k.note('brass', at + i * 0.006, base + s, i === tones.length - 1 ? 0.78 : 0.6, dur)); k.hit('thud', at, 0.3, { rate: 1.25, hall: true }); }
    [0, 4, 7, 12, 16].forEach((s, i) => k.note('chime', 1.7 + i * 0.075, k.key + s, 0.24));
  }],

  bid: [0.12, (k) => { k.hit('paddle', 0, 0.75, { rate: k.vary(0.08), pan: k.side, hall: true }); k.hit(`shout${k.rng.int(0, 3)}`, 0.045, 0.34, { rate: k.vary(0.06), pan: k.side, hall: true }); }],
  hammer: [0.25, (k) => { k.hit('gavel', 0, 1.25, { rate: k.vary(0.015), hall: true }); k.hit('gavel', 0.17, 0.45, { rate: 1.03, hall: true }); }],
  win: [0.8, (k) => {
    k.duck(1.9);
    [0, 4, 7, 11, 14].forEach((s, i) => k.note('vibes', i * 0.085, k.key + s, 0.44 + i * 0.03, 1.6));
    [-12, -5, 4, 9].forEach((s) => k.note('piano', 0.42, k.key + s, 0.48, 1.7)); [-5, 0, 4, 7].forEach((s) => k.note('brass', 0.43, k.key - 12 + s, 0.34, 0.75));
  }],
  lose: [0.8, (k) => {
    k.duck(2);
    [[0, 3], [0.26, 2], [0.52, 0]].forEach(([at, s]) => k.note('piano', at, k.key + s, 0.55, 0.5));
    [-17, -12, -9, -4].forEach((s, i) => k.note('piano', 0.78 + i * 0.02, k.key + s, 0.55, 1.7)); k.hit('thud', 0.78, 0.2);
  }],
};
/** Namen, die von der Oberfläche ebenfalls gerufen werden. */
const SAME_AS = { cash: 'sell', build: 'works', move: 'tenant' };

/** Spielt ein Geräusch zur Zeit t. Wiederholungen werden erst leiser, dann ausgelassen, damit schnelles Spieltempo nie lärmt. */
export function playEffect(rig, name, t, { rng = Math.random, tonic = 0 } = {}) {
  const key = SAME_AS[name] ?? name, effect = EFFECTS[key];
  if (!effect) return false;
  const log = (rig.effects ??= { last: {}, recent: [] }), last = (log.last[key] ??= { at: -99, heat: 0, count: 0 }), [gap, recipe] = effect;
  log.recent = log.recent.filter((x) => t - x < 0.5);
  if (t - last.at < gap || log.recent.length >= 7) return false;
  last.heat = Math.max(0, last.heat - (t - last.at) / (gap * 4 + 0.6)) + 1; last.at = t; last.count++; log.recent.push(t);
  const level = 1 / Math.sqrt(Math.min(last.heat, 5)) / Math.sqrt(1 + log.recent.length * 0.12), chance = Object.assign(() => rng(), { range: (a, b) => a + (b - a) * rng(), int: (a, b) => Math.floor(a + (b - a + 1) * rng()) });
  const { near, hall, stage } = rig.strips, start = t + 0.004;
  recipe({
    rng: chance, count: last.count, key: tonic > 6 ? 60 + tonic : 72 + tonic, side: chance.range(-0.55, 0.55), vary: (x) => 1 + (rng() * 2 - 1) * x,
    hit: (what, at, gain, { rate = 1, pan = 0, hall: far = false } = {}) => voice(rig, sound(what), far ? hall : near, start + at, { gain: gain * level, rate, pan }),
    note: (instrument, at, midi, vel, dur) => playNote(rig, instrument, start + at, midi, vel * level, dur, stage),
    duck: (seconds) => { const g = rig.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.22, t, 0.06); g.setTargetAtTime(1, t + seconds, 0.6); },
  });
  return true;
}

// ───────────────────────────── Notentext ─────────────────────────────

const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
/** Akkordtypen: tones = Akkordtöne der Melodie, voicing = Griff ohne Grundton nach Wichtigkeit. */
const QUALITY = {
  6: { tones: [0, 4, 7, 9], voicing: [4, 9, 2, 7] }, maj7: { tones: [0, 4, 7, 11], voicing: [4, 11, 2, 7] },
  7: { tones: [0, 4, 7, 10], voicing: [4, 10, 2, 9] }, '7b9': { tones: [0, 4, 7, 10, 1], voicing: [4, 10, 1, 7] },
  m7: { tones: [0, 3, 7, 10], voicing: [3, 10, 2, 7] }, m6: { tones: [0, 3, 7, 9], voicing: [3, 9, 2, 7] }, m: { tones: [0, 3, 7], voicing: [3, 7, 0, 2] }, mM7: { tones: [0, 3, 7, 11], voicing: [3, 11, 7, 2] },
  m7b5: { tones: [0, 3, 6, 10], voicing: [3, 10, 6, 0] }, dim7: { tones: [0, 3, 6, 9], voicing: [3, 9, 6, 0] },
};

/** 'Dm7 G7 | C6' → [{ at, beats, root, quality }] in Schlägen; zwei Akkorde teilen den Takt (im Dreiertakt 2 + 1). */
function readChords(text, meter) {
  return text.split('|').flatMap((bar, b) => {
    const names = bar.trim().split(/\s+/), split = names.length === 1 ? [meter] : meter === 3 ? [2, 1] : [2, 2];
    return names.map((name, i) => { const [, letter, sign, quality] = name.match(/^([A-G])([b#]?)(.*)$/); return { at: b * meter + (i ? split[0] : 0), beats: split[i], root: mod(LETTERS[letter] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0), 12), ...QUALITY[quality] }; });
  });
}
/** 'e5:2 r:1 | …' → [{ at, dur, midi }]; '^g4:1' ist ein Auftakt vor dem ersten Takt. */
function readMelody(text) {
  const notes = []; let at = 0;
  for (const token of text.replaceAll('|', ' ').trim().split(/\s+/)) {
    const [, up, letter, sign, octave, beats] = token.match(/^(\^?)([a-gr])([b#]?)(\d?):([\d.]+)$/), dur = Number(beats);
    if (letter !== 'r') notes.push({ at: up ? -dur : at, dur, midi: 12 + octave * 12 + LETTERS[letter.toUpperCase()] + (sign === '#' ? 1 : sign === 'b' ? -1 : 0) });
    if (!up) at += dur;
  }
  return notes;
}
const readPart = (meter, chords, melody) => { const c = readChords(chords, meter); return { chords: c, melody: melody ? readMelody(melody) : [], bars: (c.at(-1).at + c.at(-1).beats) / meter }; };

/** Eigene Themen des Spiels, notiert in C-Dur bzw. a-Moll. A = erster Schluss, Z = Ganzschluss, B = Mittelteil. */
const THEMES = [
  { // Marienbrucker Walzer, die Titelmelodie
    name: 'walzer', meter: 3, minor: false, pace: 1,
    A: ['Cmaj7 | C6 | Dm7 | G7 | Dm7 | G7 | C6 | A7b9', '^g4:1 e5:2 d#5:.5 e5:.5 | g5:2 e5:1 | d5:2 c#5:.5 d5:.5 | f5:2 d5:1 | b4:2 c5:.5 d5:.5 | f5:1.5 e5:.5 d5:1 | e5:3 | c#5:1 e5:1 g5:1'],
    Z: ['Dm7 | Fm6 | C6 | A7b9 | D7 | G7 | C6 | C6', 'a5:2 g#5:.5 a5:.5 | c6:1 ab5:1 f5:1 | g5:2 e5:1 | g5:1 e5:1 c#5:1 | f#5:1 e5:1 d5:1 | f5:1 d5:1 b4:1 | c5:3 | r:3'],
    B: ['Fmaj7 | Fmaj7 | Em7 | A7b9 | Dm7 | G7 | Cmaj7 | C7 | Fmaj7 | Fm6 | Em7 | A7b9 | D7 | D7 | Dm7 | G7', 'r:1 a4:1 c5:1 | e5:2 c5:1 | r:1 g4:1 b4:1 | c#5:2 bb4:1 | r:1 f4:1 a4:1 | b4:2 a4:1 | g4:3 | r:1 g4:1 bb4:1 | a4:1 c5:1 e5:1 | f5:2 d5:1 | g5:2 e5:1 | bb5:1 g5:1 e5:1 | a5:2 f#5:1 | e5:2 d5:1 | f5:1 e5:1 d5:1 | b4:2 g4:1'],
    form: ['A', 'Z', 'B', 'A', 'Z'],
  },
  { // Melange am Ring, mittlerer Swing
    name: 'melange', meter: 4, minor: false, pace: 1.06,
    A: ['C6 A7 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | Gm7 C7 | Fmaj7 Fm6 | Em7 A7b9 | Dm7 G7', 'r:1 g4:.5 a4:.5 c5:.5 e5:1.5 | f5:1 d5:.5 b4:1.5 r:1 | r:1 b4:.5 c5:.5 d5:.5 g5:1.5 | f5:1 e5:.5 d5:2 r:.5 | r:.5 d5:.5 f5:.5 d5:.5 bb4:1 c5:.5 e5:.5 | a5:1.5 g5:.5 ab5:1.5 f5:.5 | g5:1 e5:.5 c#5:1 bb4:.5 a4:1 | d5:1.5 b4:.5 r:2'],
    Z: ['C6 A7 | Dm7 G7 | Em7 A7b9 | Dm7 G7 | Gm7 C7 | Fmaj7 Fm6 | Dm7 G7 | C6', 'r:1 g4:.5 a4:.5 c5:.5 e5:1.5 | f5:1 d5:.5 b4:1.5 r:1 | r:1 b4:.5 c5:.5 d5:.5 g5:1.5 | f5:1 e5:.5 d5:2 r:.5 | r:.5 d5:.5 f5:.5 d5:.5 bb4:1 c5:.5 e5:.5 | a5:1.5 g5:.5 ab5:1.5 f5:.5 | f5:1 e5:.5 d5:1 b4:.5 g4:1 | c5:2.5 r:1.5'],
    B: ['Fmaj7 | Bb7 | Em7 | A7b9 | Dm7 | G7 | Em7 A7b9 | Dm7 G7', 'c5:1 e5:1 a5:1.5 g5:.5 | f5:1 d5:1 ab4:1.5 r:.5 | b4:1 d5:1 g5:1.5 f#5:.5 | e5:1.5 c#5:.5 a4:2 | a4:1 c5:1 f5:1.5 e5:.5 | d5:1.5 b4:.5 g4:2 | r:.5 g4:.5 b4:.5 d5:.5 c#5:1 e5:1 | f5:1 d5:1 b4:1 r:1'],
    form: ['A', 'Z', 'B', 'Z'],
  },
  { // Stiegenhaus bei Nacht, langsamer Mollwalzer
    name: 'stiegenhaus', meter: 3, minor: true, pace: 0.94,
    A: ['Am | AmM7 | Am7 | Am6 | Dm7 | Bm7b5 | E7b9 | E7b9', 'a4:1 c5:1 e5:1 | g#5:2 e5:1 | g5:2 e5:1 | f#5:3 | f5:2 d5:1 | a4:1 d5:1 f5:1 | e5:2 d5:.5 c5:.5 | b4:2 r:1'],
    Z: ['Am | AmM7 | Am7 | Am6 | Dm7 | Bm7b5 | E7b9 | Am6', 'a4:1 c5:1 e5:1 | g#5:2 e5:1 | g5:2 e5:1 | f#5:3 | f5:2 d5:1 | a4:1 d5:1 f5:1 | e5:1 d5:1 g#4:1 | a4:3'],
    B: ['Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am7 | E7b9', 'r:1 d5:1 f5:1 | b5:1.5 a5:.5 g5:1 | e5:3 | r:1 c5:1 e5:1 | a5:2 f5:1 | e5:1 f5:.5 e5:.5 d5:1 | c5:3 | b4:2 r:1'],
    form: ['A', 'Z', 'B', 'Z'],
  },
];

/** Harmonische Bausteine für komponierte Stücke, sechs Takte plus Halb- oder Ganzschluss, dazu achttaktige Mittelteile. */
const HARMONY = {
  major: {
    A: ['C6 | Am7 | Dm7 | G7 | Em7 | A7b9', 'Cmaj7 | C#dim7 | Dm7 | G7 | Em7 | A7b9', 'Cmaj7 | E7 | Am7 | C7 | Fmaj7 | Fm6', 'C6 | Gm7 C7 | Fmaj7 | Fm6 | Em7 | A7b9', 'Cmaj7 | Bm7b5 E7b9 | Am7 | D7 | Fmaj7 | Fm6', 'Cmaj7 | Am7 | D7 | D7 | Dm7 | Fm6', 'C6 | Ebdim7 | Dm7 | G7 | Em7 | Am7', 'Fmaj7 | Fm6 | Em7 | A7b9 | Dm7 | G7'],
    half: ['Dm7 | G7', 'Em7 A7b9 | Dm7 G7', 'Am7 D7 | Dm7 G7'], full: ['Dm7 G7 | C6', 'Fm6 G7 | C6', 'Dm7 Db7 | Cmaj7'],
    B: ['Fmaj7 | Fm6 | Em7 | A7b9 | Dm7 | D7 | Dm7 | G7', 'Gm7 | C7 | Fmaj7 | Fmaj7 | Am7 | D7 | Dm7 | G7', 'Am7 | E7b9 | Am7 | D7 | Gmaj7 | Em7 | Am7 D7 | G7', 'Abmaj7 | Bbm7 Eb7 | Abmaj7 | Fm7 | Dm7b5 | G7b9 | Cmaj7 | G7', 'E7 | E7 | A7 | A7 | D7 | D7 | Dm7 | G7'],
    intro: ['C6 Am7 | Dm7 G7', 'Cmaj7 | Fm6 G7', 'Dm7 | G7'], outro: 'C6 Fm6 | C6',
  },
  minor: {
    A: ['Am6 | Am6 | Bm7b5 | E7b9 | Am7 | Dm7', 'Am7 | Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5', 'Am | AmM7 | Am7 | Am6 | Fmaj7 | Bm7b5', 'Am6 | Dm6 | Am6 | E7b9 | Am7 | F7'],
    half: ['Bm7b5 | E7b9', 'F7 | E7b9'], full: ['E7b9 | Am6', 'Bm7b5 E7b9 | Am6'],
    B: ['Dm7 | G7 | Cmaj7 | Fmaj7 | Bm7b5 | E7b9 | Am7 | E7b9', 'Cmaj7 | G7 | Cmaj7 | E7b9 | Am7 | D7 | Bm7b5 | E7b9', 'Fmaj7 | G7 | Em7 | Am7 | Dm7 | Bm7b5 | E7b9 | E7b9'],
    intro: ['Am6 | Bm7b5 E7b9', 'Am | F7 E7b9'], outro: 'Am6 Dm6 | Am6',
  },
};
/** Rhythmen über zwei Takte als Notenlängen, negative Werte sind Pausen. */
const RHYTHMS = {
  3: [[2, 1, 2, -1], [-1, 1, 1, 3], [1.5, 0.5, 1, 2, -1], [2, 0.5, 0.5, 2, 1], [1, 2, 2, -1], [-0.5, 0.5, 0.5, 0.5, 1, 2, -1], [1, 0.5, 0.5, 1, 2, 1], [-1, 2, 2, 1]],
  4: [[1.5, 0.5, 2, 3, -1], [-0.5, 0.5, 1, 0.5, 1.5, 3, -1], [-1, 0.5, 0.5, 0.5, 1.5, 2, -2], [1, 0.5, 0.5, 1, 1, 2.5, -1.5], [2, 1.5, 0.5, 3, -1], [-0.5, 0.5, 0.5, 0.5, 0.5, 1.5, 2.5, -1.5], [1.5, 1, 1.5, 2.5, -1.5], [0.5, 0.5, 1, 0.5, 1.5, 2, -2]],
};
const CADENCES = { 3: [[1, 1, 1, 2.5, -0.5], [1.5, 0.5, 1, 2.5, -0.5], [2, 1, 2.5, -0.5]], 4: [[1.5, 0.5, 1, 1, 2.5, -1.5], [1, 0.5, 0.5, 2, 2.5, -1.5], [0.5, 0.5, 1, 2, 2.5, -1.5]] };

// ───────────────────────────── Komposition ─────────────────────────────

const chordAt = (chords, beat) => chords.findLast((c) => c.at <= beat + 1e-6) ?? chords[0];
/** Tonleiter über einem Akkord: die Tonart, in der fremde Akkordtöne ihre Nachbarn ersetzen. */
function scaleOver(chord) {
  const tones = chord.tones.map((t) => mod(chord.root + t, 12)), own = tones.filter((t) => !MAJOR_SCALE.includes(t));
  return { tones, scale: [...MAJOR_SCALE.filter((s) => tones.includes(s) || !own.some((t) => mod(t - s, 12) === 1 || mod(s - t, 12) === 1)), ...own] };
}

/**
 * Findet Tonhöhen zu Rhythmus und gewünschter Linie: kleinste Gesamtstrafe über alle Wege (Akkordtöne auf schweren
 * Zeiten, überwiegend Schritte, kaum Tonwiederholungen). notes: [{ at, dur, aim }], hold: wie eng die Linie bindet.
 */
function findPitches(rng, notes, chords, { before = null, hold = 0.35, low = 64, high = 84, final = null }) {
  const size = high - low + 1, leap = [1.5, 0, 0, 0.35, 0.5, 0.9, 4, 1.4, 2, 2, 5, 9, 2.6];
  const jump = (a, b) => leap[Math.abs(a - b)] ?? 30;
  let cost = null; const paths = [];
  notes.forEach((n, index) => {
    const late = n.at % 1 !== 0 && n.dur >= 1 ? 0.5 : 0, { tones, scale } = scaleOver(chordAt(chords, n.at + late)), strong = n.dur >= 1.5 || late || n.at % 1 === 0 && n.dur >= 1, root = tones[0];
    const next = new Float64Array(size), from = new Int16Array(size);
    for (let p = 0; p < size; p++) {
      const midi = low + p, pc = mod(midi, 12), chordal = tones.includes(pc);
      let local = chordal ? (pc === root && strong ? 0.5 : 0) : !scale.includes(pc) ? 12 : strong ? (mod(pc - root, 12) === 2 ? 0.9 : 3.4) : 0.35;
      local += hold * Math.abs(midi - n.aim) + rng() * 0.7;
      if (final && index === notes.length - 1) local += final.includes(pc) ? 0 : 14;
      if (index === 0) { next[p] = local + (before ? jump(before, midi) : 0); continue; }
      let best = Infinity;
      for (let q = 0; q < size; q++) { const c = cost[q] + jump(low + q, midi); if (c < best) { best = c; from[p] = q; } }
      next[p] = best + local;
    }
    cost = next; paths.push(from);
  });
  let p = cost.indexOf(Math.min(...cost));
  for (let i = notes.length - 1; i >= 0; i--) { notes[i].midi = low + p; p = paths[i][p]; }
  return notes;
}
const layRhythm = (lengths, start) => { let at = start; const notes = []; for (const d of lengths) { if (d > 0) notes.push({ at, dur: d }); at += Math.abs(d); } return notes; };

/** Achttaktige Melodie: Motiv, Sequenz, Steigerung, Schluss. Beide Schlüsse teilen die ersten sechs Takte. */
function composeMelody(rng, meter, chordSets, { centre, finals }) {
  const two = meter * 2, motifRhythm = rng.pick(RHYTHMS[meter]), other = rng.pick(RHYTHMS[meter].filter((r) => r !== motifRhythm)), span = rng.range(6, 10);
  const curve = rng.pick([(x) => Math.sin(Math.PI * x), (x) => x, (x) => 1 - x, (x) => 1 - Math.sin(Math.PI * x) * 0.9, (x) => (x < 0.5 ? x : 1 - x) * 1.6]);
  const chords = chordSets[0], range = { low: centre - 9, high: centre + 11 };
  const motif = findPitches(rng, layRhythm(motifRhythm, 0).map((n) => ({ ...n, aim: centre - 3 + span * curve(n.at / two) })), chords, { ...range });
  const again = (start, shift, before) => findPitches(rng, motif.map((n) => ({ at: n.at + start, dur: n.dur, aim: n.midi + shift })), chords, { ...range, hold: 1, before });
  const answer = again(two, rng.pick([-4, -2, -2, 2, 3]), motif.at(-1).midi);
  const rise = rng.chance(0.55) ? again(two * 2, rng.pick([3, 4, 5]), answer.at(-1).midi) : findPitches(rng, layRhythm(other, two * 2).map((n) => ({ ...n, aim: centre + 5 - 4 * Math.abs(n.at / two - 2.4) })), chords, { ...range, before: answer.at(-1).midi });
  const body = [...motif, ...answer, ...rise], close = rng.pick(CADENCES[meter]);
  return chordSets.map((set, i) => [...body, ...findPitches(rng, layRhythm(close, two * 3).map((n) => ({ ...n, aim: centre + 2 - 6 * ((n.at - two * 3) / two) })), set, { ...range, before: rise.at(-1).midi, final: finals[i] })]);
}

/** Ein neues Stück aus den harmonischen Bausteinen. */
function composeTune(rng, meter, minor) {
  const book = HARMONY[minor ? 'minor' : 'major'], start = rng.pick(book.A), home = minor ? [9, 0, 4] : [0, 4, 7], away = minor ? [4, 8, 11] : [2, 7, 11];
  const A = readPart(meter, `${start} | ${rng.pick(book.half)}`), Z = readPart(meter, `${start} | ${rng.pick(book.full)}`), B = readPart(meter, rng.pick(book.B));
  [A.melody, Z.melody] = composeMelody(rng, meter, [A.chords, Z.chords], { centre: 73, finals: [away, home.slice(0, 2)] });
  [B.melody] = composeMelody(rng, meter, [B.chords], { centre: 76, finals: [away] });
  return { name: 'neu', meter, minor, pace: 1, A, Z, B, form: ['A', 'Z', 'B', 'Z'] };
}

/** Freie Variation über die Akkorde eines Teils, wie ein kurzes Solo. */
function improvise(rng, meter, part, centre) {
  const cells = meter === 3 ? [[0.5, 0.5, 0.5, 0.5, 1], [1, 0.5, 0.5, 1], [-0.5, 0.5, 1, 1], [1.5, 0.5, 1], [2, -1], [3], [-1, 1, 1]] : [[-0.5, 0.5, 0.5, 0.5, 1, 1], [0.5, 0.5, 0.5, 0.5, 1.5, 0.5], [1.5, 0.5, 1, 1], [-1, 0.5, 0.5, 0.5, 1.5], [1, 1.5, 1.5], [3, -1], [2, -2]];
  const notes = [], wave = rng() * 6;
  for (let b = 0; b < part.bars; b++) notes.push(...layRhythm(b % 4 === 3 ? cells.at(-1 - rng.int(0, 1)) : rng.pick(cells), b * meter));
  for (const n of notes) n.aim = centre + 6 * Math.sin(wave + (n.at / meter) * 0.9);
  return { ...part, melody: findPitches(rng, notes, part.chords, { hold: 0.3, low: centre - 10, high: centre + 12 }) };
}

/** Legt einen Akkordgriff so, dass sich die Stimmen möglichst wenig bewegen. */
function voiceChord(chord, before, { size = 3, low = 52, high = 70 } = {}) {
  const pcs = chord.voicing.slice(0, size).map((v) => mod(chord.root + v, 12)), centre = (low + high) / 2;
  let best = null, least = Infinity;
  for (let bottom = low; bottom < low + 12; bottom++) {
    if (!pcs.includes(mod(bottom, 12))) continue;
    const close = pcs.map((pc) => bottom + mod(pc - bottom, 12)).sort((a, b) => a - b), open = [close[0], ...close.slice(2), close[1] + 12];
    for (const v of [close, open]) {
      if (v.at(-1) > high + 2) continue;
      const tight = v.slice(1).filter((n, i) => n - v[i] === 1).length * 2 + (v[1] - v[0] < 3 && v[0] < 55 ? 3 : 0);
      const cost = tight + Math.abs(sum(v) / size - centre) * 0.5 + (before?.length === size ? sum(v.map((n, i) => Math.abs(n - before[i]))) : 0);
      if (cost < least) { least = cost; best = v; }
    }
  }
  return best;
}
/** Ton der Klasse pc im Bereich, möglichst nahe an around. */
const nearest = (pc, around, low, high) => { let best = low + mod(pc - low, 12); for (let m = best; m <= high; m += 12) if (Math.abs(m - around) < Math.abs(best - around)) best = m; return best; };

// ───────────────────────────── Kapelle ─────────────────────────────

/** Stimmungen: Tempo je Taktart, Lebhaftigkeit 0..1, Anteil Moll, Besetzungen, Klangfarbe (dB), Tonarten als Versatz zu C, Pause zwischen den Stücken. */
const MOODS = {
  calm: { bpm: { 3: [92, 106], 4: [72, 86] }, pace: 1, energy: 0.42, minor: 0.25, bands: ['trio', 'vibes', 'schrammel', 'quartet', 'solo', 'trio'], colour: 0, keys: [-5, 4], pause: [20, 38] },
  boom: { bpm: { 3: [122, 138], 4: [98, 114] }, pace: 1.07, energy: 0.82, minor: 0, bands: ['trio', 'vibes', 'schrammel', 'quartet'], colour: 1.5, keys: [-3, 6], pause: [12, 22] },
  crisis: { bpm: { 3: [76, 86], 4: [56, 66] }, pace: 0.93, energy: 0.18, minor: 1, bands: ['solo', 'vibes', 'solo'], colour: -5, keys: [-9, -1], pause: [22, 40] },
  menu: { bpm: { 3: [88, 94], 4: [66, 74] }, pace: 0.97, energy: 0.34, minor: 0.15, bands: ['quartet', 'solo', 'trio'], colour: -1, keys: [-5, 4], pause: [12, 20] },
  auction: { pace: 1, energy: 0.5, colour: -2 },
};
/** Besetzungen: Melodie in den Rahmenteilen und im Mittelteil, Begleitung, Bass, Besen, Einwürfe, Liegetöne. */
const BANDS = {
  solo: { lead: ['piano', 'piano'], comp: 'piano' },
  trio: { lead: ['piano', 'piano'], comp: 'piano', bass: true, drums: 1 },
  vibes: { lead: ['vibes', 'piano'], comp: 'piano', bass: true, drums: 0.8, fill: 'vibes' },
  schrammel: { lead: ['accordion', 'guitar'], comp: 'guitar', bass: true, fill: 'guitar' },
  quartet: { lead: ['piano', 'accordion'], comp: 'guitar', bass: true, drums: 0.75, fill: 'vibes', pad: 'accordion' },
};
/** Gebrochene Akkorde: Einsätze je Akkordlänge in Schlägen. */
const BROKEN = { 4: [1, 1.5, 2.5, 3], 3: [1, 1.5, 2], 2: [0.5, 1, 1.5], 1: [0, 0.5] };
/** Zeitgefühl je Instrument: [Streuung, Versatz] in Sekunden. Die Melodie lehnt sich leicht zurück. */
const FEEL = { piano: [0.007, 0.006], bass: [0.005, 0], guitar: [0.007, 0.002], vibes: [0.007, 0.01], accordion: [0.009, -0.012], drums: [0.004, 0.001] };

export class Band {
  constructor(rig, { seed = Date.now(), mood = 'menu' } = {}) {
    this.rig = rig; this.stage = { ...rig, voices: new Set() }; this.rng = makeRng(seed); this.mood = mood; this.cursor = 0; this.spb = 0.6; this.energy = MOODS[mood].energy;
    this.shift = this.tonic = 0; this.recent = []; this.voicing = null; this.bassNote = 36; this.program = this.perform(); this.playing = false;
  }
  gauss() { const r = this.rng; return (r() + r() + r() + r() - 2) * 1.2; }

  /** Plant alle Takte, die vor until beginnen. now verhindert Einsätze in der Vergangenheit. */
  fill(now, until) {
    if (this.cursor < now + 0.05) this.cursor = now + 0.2;
    while (this.cursor < until) {
      const bar = this.program.next().value;
      if (bar.rest) { this.setPlaying(false); this.cursor += bar.rest; continue; }
      this.setPlaying(true); this.playBar(bar); this.cursor += bar.beats * this.spb;
    }
  }
  playBar({ notes, swing, beats }) {
    const start = this.cursor, clock = (at) => { const b = Math.floor(at), x = at - b; return (b + (x < 0.5 ? x * 2 * swing : swing + (x - 0.5) * 2 * (1 - swing))) * this.spb; };
    this.bar = { start, beats, spb: this.spb, swing };
    for (const [instrument, at, midi, vel, dur, loose = 0] of notes) {
      const [spread, lag] = FEEL[instrument], t = start + clock(at) + lag + loose + this.gauss() * spread;
      this.play(instrument, Math.max(t, this.rig.ctx.currentTime), midi, clamp(vel * (1 + this.gauss() * 0.05), 0.04, 1), Math.max(0.06, clock(at + dur) - clock(at)));
    }
  }
  play(instrument, ...note) { playNote(this.stage, instrument, ...note); }
  setPlaying(on) { if (on === this.playing) return; this.playing = on; this.rig.city.gain.setTargetAtTime(on ? 0.4 : 1, this.cursor, 2.5); this.rig.cityWet.gain.setTargetAtTime(on ? 0.4 : 1, this.cursor, 2.5); }

  /** Weiche Wechsel übernimmt das laufende Stück bis zum nächsten Abschnitt; ins Menü und in den Gerichtssaal wird übergeblendet. */
  setMood(mood) {
    if (mood === this.mood || !MOODS[mood]) return;
    const hard = [mood, this.mood].some((m) => m === 'menu' || m === 'auction');
    this.mood = mood;
    if (hard) this.cut();
  }
  cut() {
    const now = this.rig.ctx.currentTime, g = this.rig.fade.gain, end = now + 1.5;
    g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, end); g.setValueAtTime(1, end + 0.12);
    for (const v of this.stage.voices) v.stop(end + 0.05);
    this.stage.voices.clear();
    this.cursor = end + 0.2; this.program = this.perform();
  }

  *perform() {
    for (;;) {
      const mood = this.mood;
      if (mood === 'auction') { yield* this.tension(); continue; }
      yield* this.piece(mood);
      for (let left = this.rng.range(...MOODS[mood].pause); left > 0 && (this.mood === mood || left > 4); left -= 2) yield { rest: 2 };
    }
  }

  /** Tempo, Lebhaftigkeit und Klangfarbe nähern sich Takt für Takt der Stimmung. */
  follow(bpm, mood, stretch = 1) {
    const m = MOODS[this.mood], target = (60 / (bpm * (m.pace / MOODS[mood].pace))) * stretch;
    this.spb = this.spb && stretch === 1 && Math.abs(this.spb / target - 1) < 0.25 ? lerp(this.spb, target, 0.35) : target;
    this.energy = lerp(this.energy, m.energy, 0.2);
    this.rig.colour.gain.setTargetAtTime(m.colour, this.cursor, 2);
  }

  chooseTune(mood) {
    const { rng } = this, m = MOODS[mood], minor = rng.chance(m.minor);
    const themes = THEMES.filter((t) => t.minor === minor && !this.recent.slice(-3).includes(t.name));
    const theme = mood === 'menu' && !this.recent.length ? THEMES[0] : themes.length && rng.chance(0.4) ? rng.pick(themes) : null;
    const tune = theme ? { ...theme, ...Object.fromEntries(['A', 'Z', 'B'].map((k) => [k, readPart(theme.meter, ...theme[k])])) } : composeTune(rng, rng.chance(0.55) ? 3 : 4, minor);
    this.recent.push(tune.name);
    return tune;
  }

  *piece(mood) {
    const { rng } = this, m = MOODS[mood], opening = mood === 'menu' && !this.recent.length, tune = this.chooseTune(mood), { meter } = tune;
    // Neue Tonart: verwandt mit der letzten, damit der Wechsel frisch, aber nie fremd klingt
    const [lowest, highest] = m.keys, fit = (s) => lowest + mod(s - lowest, 12);
    this.shift = opening ? 0 : rng.pick([5, -5, 2, -2, 3, -3].map((s) => fit(this.shift + s)).filter((s) => s <= highest)) ?? fit(this.shift + 1);
    this.tonic = mod(this.shift + (tune.minor ? 9 : 0), 12);
    const bpm = rng.range(...m.bpm[meter]) * tune.pace, bandName = opening ? 'quartet' : rng.pick(m.bands), band = BANDS[bandName], book = HARMONY[tune.minor ? 'minor' : 'major'];
    const swing = meter === 4 ? lerp(0.66, 0.6, clamp((bpm - 60) / 50, 0, 1)) : bandName === 'schrammel' ? 0.5 : 0.53, waltz = meter === 3;
    this.spb = 60 / bpm; this.voicing = null; this.bassNote = 36;
    // Ablauf: Vorspiel, Thema, je nach Länge ein Solo über die Akkorde, Nachspiel
    const bars = (names) => sum(names.map((n) => tune[n].bars)), seconds = (names) => bars(names) * meter * this.spb;
    const plan = tune.form.map((name, i, all) => ({ part: tune[name], name, first: i === 0, last: i === all.length - 1, solo: false }));
    for (let round = 0; seconds(plan.map((p) => p.name)) < rng.range(95, 125) && round < 2; round++) plan.push(...['A', 'Z'].map((name) => ({ part: improvise(rng, meter, tune[name], tune.minor ? 72 : 75), name, solo: true })), { part: tune.B, name: 'B' }, { part: tune.Z, name: 'Z', last: true });
    const papa = band.comp === 'guitar' || this.lively() || m.energy > 0.3 && rng.chance(0.4), base = { bpm, mood, swing, meter, minor: tune.minor }, outro = readPart(meter, book.outro);
    // Das allererste Thema gehört dem Klavier allein, die anderen kommen erst danach dazu
    const seats = (alone) => (alone ? BANDS.solo : band);
    /** Begleitfigur: Besetzung, Taktart und Abschnitt entscheiden. */
    const figure = (players, middle, early) => (!players.bass ? 'broken' : waltz ? (papa ? 'papa' : middle ? 'sway' : 'broken') : players.comp === 'guitar' ? 'four' : early ? 'hold' : 'charleston');
    const intro = seats(opening);
    yield* this.section(readPart(meter, rng.pick(book.intro)), { ...base, band: intro, comp: waltz || !intro.bass ? figure(intro, false, true) : 'hold', bass: intro.bass && 'root', next: tune.A.chords[0] });
    for (const [i, s] of plan.entries()) {
      const middle = s.name === 'B', early = s.first && !this.lively(), players = seats(opening && early), lead = players.lead[middle || s.solo ? 1 : 0];
      yield* this.section(s.part, {
        ...base, band: players, lead, solo: s.solo, repeat: i > 0 && (i >= tune.form.length || s.name === plan[i - 1].name),
        comp: figure(players, middle, early), bass: players.bass && (waltz ? 'root' : (middle || s.solo) && this.lively() ? 'walk' : 'two'), drums: early || this.energy < 0.25 ? 0 : (players.drums ?? 0) * (middle ? 0.85 : 1),
        fill: early ? null : players.fill === lead ? 'piano' : players.fill, pad: players.pad !== lead && (middle || s.last) ? players.pad : null, next: (plan[i + 1]?.part ?? outro).chords[0],
      });
      if (this.mood !== mood) break;
    }
    yield* this.ending(outro, { ...base, band });
  }
  lively() { return this.energy > 0.6; }

  /** Spielt einen Abschnitt Takt für Takt. */
  *section(part, how) {
    const { meter } = how;
    for (let b = 0; b < part.bars; b++) {
      const x = b / part.bars, notes = [], bar = { index: b, from: b * meter, notes, x, chords: part.chords.filter((c) => c.at >= b * meter && c.at < (b + 1) * meter).map((c) => ({ ...c, at: c.at - b * meter })), next: part.chords.find((c) => c.at >= (b + 1) * meter) ?? how.next, last: b === part.bars - 1 };
      // Atmen: zur Mitte der Phrase eine Spur vorwärts, am Ende zurück
      this.follow(how.bpm, how.mood); this.spb *= 1 - (how.band.bass ? 0.006 : 0.018) * Math.sin(Math.PI * 2 * x) + (bar.last && !how.band.bass ? 0.03 : 0);
      this.phrase = 0.9 + 0.16 * Math.sin(Math.PI * Math.min(1, x * 1.15)) + this.energy * 0.08;
      if (how.bass) this.layBass(bar, how); else this.layLeftHand(bar, how);
      this.layChords(bar, how);
      if (how.drums) this.layDrums(bar, how);
      if (how.pad) this.layPad(bar);
      if (how.lead) this.layLead(bar, part, how);
      yield { beats: meter, swing: how.swing, notes };
    }
  }

  /** Bass: Grundton und Quinte, im Vierertakt auf Wunsch durchlaufend, vor Akkordwechseln ein Leitton. */
  layBass({ chords, next, notes, index }, { meter, bass }) {
    const { rng } = this, low = (pc, around = lerp(this.bassNote, 36, 0.4)) => nearest(mod(pc + this.shift, 12), around, 28, 47);
    const put = (at, midi, vel, dur) => { notes.push(['bass', at, midi, vel * this.phrase, dur]); this.bassNote = midi; };
    const approach = (goal) => goal + rng.pick([-1, 1, -2, 2, -1]);
    chords.forEach((c, i) => {
      const after = chords[i + 1] ?? next, root = low(c.root), goal = low(after.root, root), fifth = low(c.root + (c.tones[2] ?? 7), root + 3), moving = after.root !== c.root;
      if (bass === 'walk') {
        put(c.at, root, 0.66, 0.92);
        for (let k = 1; k < c.beats; k++) {
          if (k === c.beats - 1 && moving) { put(c.at + k, approach(goal), 0.58, 0.9); continue; }
          const aim = lerp(root, goal, k / c.beats) + rng.range(-3, 3), options = c.tones.map((t) => low(c.root + t, aim)).filter((n) => n !== this.bassNote);
          put(c.at + k, options.sort((a, b) => Math.abs(a - aim) + Math.abs(a - this.bassNote) * 0.4 - Math.abs(b - aim) - Math.abs(b - this.bassNote) * 0.4)[0], 0.58, 0.9);
        }
        return;
      }
      const lead = moving && c.beats > 1 && rng.chance(0.16 + this.energy * 0.35) && i === chords.length - 1;
      if (meter === 3) { put(c.at, index % 2 && !moving ? fifth : root, 0.66, lead ? 1.85 : c.beats * 0.86); if (lead && c.beats > 2) put(c.at + 2, approach(goal), 0.5, 0.8); return; }
      put(c.at, root, 0.66, c.beats > 2 ? 1.7 : c.beats * 0.86);
      if (c.beats > 2) put(c.at + 2, fifth, 0.58, lead ? 0.9 : 1.6);
      if (lead) put(c.at + c.beats - (rng.chance(0.4) ? 0.5 : 1), approach(goal), 0.5, 0.5);
    });
  }
  /** Ohne Bass übernimmt die linke Hand am Klavier den Grundton. */
  layLeftHand({ chords, notes }, { lead, meter }) {
    for (const c of chords) { const n = nearest(mod(c.root + this.shift, 12), 43, 36, 52); notes.push(['piano', c.at, n, (lead ? 0.5 : 0.46) * this.phrase, c.beats * 0.98]); if (c.beats >= 4 && meter === 4) notes.push(['piano', c.at + 2, n + 7 > 54 ? n - 5 : n + 7, 0.36 * this.phrase, 1.9]); }
  }

  /** Akkordbegleitung. Im Walzer kommt die Zwei nach Wiener Art eine Spur zu früh. */
  layChords(bar, { comp, band, meter, lead, next }) {
    const { rng, energy } = this, { chords, notes, index } = bar, instrument = band.comp, soft = (instrument === 'guitar' ? 0.34 : lead === 'piano' ? 0.36 : 0.42) * this.phrase;
    const grip = (at) => {
      const ahead = at % 1 === 0.5 && at + 0.5 >= meter ? bar.next ?? next : null, c = ahead ?? chordAt(chords, at % 1 === 0.5 ? at + 0.5 : at);
      if (c !== this.lastChord) { this.voicing = voiceChord({ ...c, root: c.root + this.shift }, this.voicing, { size: instrument === 'guitar' || energy > 0.6 ? 4 : 3, low: instrument === 'guitar' ? 51 : 52, high: 69 }); this.lastChord = c; }
      return this.voicing;
    };
    const strum = (at, dur, vel, roll = 0.007, shift = 0) => grip(at).forEach((m, i) => notes.push([instrument, at, m, vel * (0.92 + i * 0.05), dur, shift + i * roll * rng.range(0.7, 1.4)]));
    if (comp === 'papa') {
      const mind = chords.length > 1 ? 0 : rng() - energy * 0.3; // meist beide Nachschläge, manchmal nur einer, selten keiner
      if (mind < 0.8) strum(1, mind < 0.5 ? 0.55 : 1.4, soft, 0.007, -(0.08 - 0.03 * energy) * this.spb);
      if (mind < 0.5) strum(2, 0.5, soft * 0.86);
    } else if (comp === 'sway') strum(1, 1.9, soft, 0.012);
    else if (comp === 'hold') chords.forEach((c) => strum(c.at, c.beats * 0.95, soft, 0.022));
    else if (comp === 'four') for (let k = 0; k < meter; k++) strum(k, 0.62, soft * (k % 2 ? 1 : 0.78));
    else if (comp === 'broken') for (const c of chords) BROKEN[c.beats].forEach((offset, i) => notes.push([instrument, c.at + offset, grip(c.at)[[0, 1, 2, 1][i]], soft * (1 - i * 0.05), c.beats - offset]));
    else {
      const patterns = [[[0, 1.2], [1.5, 0.5]], [[1.5, 0.5], [3, 0.8]], [[0, 3.4]], [[1, 0.5], [2.5, 1.3]], [[2.5, 1.2]], [[0, 0.6], [2.5, 1.2]]];
      for (const [at, dur] of rng.pick(index % 4 === 3 ? patterns.slice(2) : patterns)) strum(at, dur, soft * (at % 1 ? 1.05 : 0.95), 0.007);
      if (chords.length > 1 && !notes.some((n) => n[0] === instrument && n[1] >= 1.5 && n[1] <= 2.5)) strum(2, 1.2, soft * 0.9);
    }
  }

  layDrums({ notes, index, last }, { meter, drums }) {
    const { rng, energy } = this, level = drums * (0.55 + energy * 0.5), hit = (name, at, vel) => notes.push(['drums', at, name, vel * level, 1]);
    notes.push(['drums', 0, 'swirl', 0.3 * level, meter]);
    if (meter === 3) {
      hit('tap0', 1, 0.42); hit('chick', 1, 0.16); if (rng.chance(0.75)) hit('tap1', 2, 0.34);
      if (rng.chance(energy * 0.5)) hit('tap0', 2.5, 0.2); if (energy > 0.6) { hit('kick', 0, 0.34); hit('ride', 0, 0.09); }
    } else {
      hit('tap0', 1, 0.42); hit('tap1', 3, 0.44); hit('chick', 1, 0.2); hit('chick', 3, 0.2); hit('kick', 0, 0.24); hit('kick', 2, 0.18);
      if (rng.chance(0.3 + energy * 0.6)) hit('tap0', 1.5, 0.22); if (rng.chance(0.3 + energy * 0.6)) hit('tap0', 3.5, 0.24);
      if (energy > 0.6) for (const at of [0, 1, 1.5, 2, 3, 3.5]) hit('ride', at, at % 1 ? 0.05 : 0.085);
    }
    if (last && rng.chance(0.4)) [0.5, 1].forEach((back, i) => hit('tap1', meter - back, 0.26 + i * 0.06));
    if (index === 0 && energy > 0.3) hit('ride', 0, 0.13);
  }

  /** Leise Liegetöne des Akkordeons. */
  layPad({ chords, notes }) {
    for (const c of chords) voiceChord({ ...c, root: c.root + this.shift }, null, { size: 2, low: 59, high: 73 }).forEach((m) => notes.push(['accordion', c.at, m, 0.17 * this.phrase, c.beats * 0.97]));
  }

  /** Melodie mit Bogen, gelegentlichen Vorschlägen, Terzen oder Sexten und kleinen Antworten in den Atempausen. */
  layLead({ from, notes, index, last, chords, x }, part, { lead, meter, repeat, solo, fill }) {
    const { rng } = this, move = this.shift - (lead === 'guitar' ? 12 : 0), line = part.melody.filter((n) => n.at >= (index ? from : -9) && n.at < from + meter);
    const loud = { piano: 0.72, vibes: 0.7, accordion: 0.56, guitar: 0.8 }[lead] * this.phrase;
    line.forEach((n, i) => {
      const at = n.at - from, midi = n.midi + move, after = line[i + 1], height = clamp((n.midi - 72) / 60, -0.12, 0.16), accent = n.at % meter === 0 ? 0.04 : n.at % 1 ? -0.03 : 0;
      const vel = loud * (1 + height + accent), dur = n.dur * (lead === 'accordion' ? 0.93 : 1.02) + (after || lead === 'accordion' ? 0 : 0.15);
      notes.push([lead, at, midi, vel, dur]);
      const c = chordAt(chords, at), scale = scaleOver(c);
      if ((repeat || solo) && n.dur >= 1 && at >= 0 && rng.chance(0.14)) notes.push([lead, at, midi - (scale.scale.includes(mod(n.midi - 1, 12)) || rng.chance(0.5) ? 1 : 2), vel * 0.62, 0.12, -0.075]);
      if (!solo && n.dur >= 1 && (lead === 'accordion' || lead === 'vibes' || repeat && lead === 'piano') && rng.chance(lead === 'accordion' ? 0.7 : 0.4)) { const under = [3, 4, 8, 9, 5].map((d) => n.midi - d).find((m) => scale.tones.includes(mod(m, 12))); if (under) notes.push([lead, at, under + move, vel * 0.72, dur * 0.97]); }
    });
    const end = line.at(-1), room = end ? from + meter - end.at - Math.min(end.dur, 1) : meter;
    if (fill && x > 0.4 && (last || room >= 2) && rng.chance(0.42)) {
      const c = chords.at(-1), top = c.tones.map((t) => nearest(mod(c.root + t + this.shift, 12), 79, 72, 86)).sort((a, b) => a - b).slice(0, 3), at = meter - 2;
      (rng.chance(0.5) ? top : top.reverse()).forEach((m, i) => { if (at + i * 0.5 < meter) notes.push([fill, at + i * 0.5, m - (fill === 'guitar' ? 12 : 0), 0.44 * this.phrase, 1.4]); });
    }
  }

  /** Nachspiel: langsamer werdend, der letzte Akkord wird gebrochen und darf ausklingen. */
  *ending(part, how) {
    const { meter, band, bpm, mood, minor } = how, melody = band.lead[0], { rng } = this;
    this.phrase = 0.86;
    for (let b = 0; b < part.bars; b++) {
      const chords = part.chords.filter((c) => c.at >= b * meter && c.at < (b + 1) * meter).map((c) => ({ ...c, at: c.at - b * meter })), final = b === part.bars - 1, notes = [], bar = { chords, notes, index: b, next: part.chords.at(-1) };
      this.follow(bpm, mood, 1.12 + b * 0.16);
      if (!final) { if (band.bass) this.layBass(bar, { ...how, bass: meter === 3 ? 'root' : 'two' }); else this.layLeftHand(bar, how); this.layChords(bar, { ...how, comp: 'hold' }); yield { beats: meter, swing: 0.5, notes }; continue; }
      const root = chords[0].root + this.shift, low = nearest(mod(root, 12), 36, 28, 47);
      if (band.bass) notes.push(['bass', 0, low, 0.6, meter * 1.4]);
      if (how.band.drums) notes.push(['drums', 0, 'ride', 0.14, 1], ['drums', 0, 'swirl', 0.16, meter]);
      const roll = [low + 12, low + 19, ...voiceChord({ ...chords[0], root }, this.voicing, { size: 4, low: 55, high: 72 }), nearest(mod(root + (minor ? 7 : 4), 12), 80, 74, 88)];
      roll.forEach((m, i) => notes.push(['piano', 0, m, 0.5 - i * 0.015, meter * 2, i * 0.075 + rng() * 0.02]));
      if (melody !== 'piano') notes.push([melody, 0, nearest(mod(root, 12), 74, 67, 81), 0.42, meter * 1.2, 0.12]);
      yield { beats: meter, swing: 0.5, notes }; yield { rest: meter * this.spb };
    }
  }

  /** Versteigerung: gezupftes Bassmotiv, tickende Besen, dünne Töne darüber. Wird mit der Zeit dichter, löst sich aber nie auf. */
  *tension() {
    const { rng } = this; this.shift = rng.int(0, 3); this.tonic = mod(this.shift + 9, 12); this.voicing = null;
    for (let b = 0; ; b++) {
      // Je zwei Takte: Tonika, Tonika, Subdominante, Dominante
      const step = [0, 0, 5, 7][(b >> 1) % 4], dominant = step === 7, heat = Math.min(1, b / 24), base = 33 + this.shift + (dominant ? -5 : step), notes = [];
      this.follow(92 + heat * 8, 'auction');
      const figure = b % 2 ? [[0, 0], [1.5, dominant ? 4 : 3], [2.5, 7]] : [[0, 0], [1.5, 0], [2, 7], [3, 8], [3.5, 7]];
      for (const [at, s] of figure) notes.push(['bass', at, base + s, at ? 0.6 : 0.76, at % 1 || at === 3 ? 0.4 : 0.9]);
      for (const at of [0, 1, 2, 3]) notes.push(['drums', at, 'chick', at % 2 ? 0.2 : 0.11, 1]);
      if (heat > 0.25) for (const at of [0.5, 1.5, 2.5, 3.5]) if (rng.chance(heat * 0.8)) notes.push(['drums', at, 'tap0', 0.12, 1]);
      notes.push(['drums', 0, 'swirl', 0.1, 4]);
      const chord = { root: 9 + step, ...QUALITY[dominant ? '7b9' : 'm6'] };
      if (b > 1 && b % 2 === 0) { const at = rng.pick([0, 1.5, 2.5]); voiceChord({ ...chord, root: chord.root + this.shift }, null, { size: 3, low: 50, high: 66 }).forEach((m, i) => notes.push(['piano', at, m, 0.46 + heat * 0.08, 0.35, i * 0.005])); }
      if (b > 3 && rng.chance(0.55)) { const t = rng.pick(chord.tones); notes.push(['vibes', rng.pick([1, 2, 2.5]), nearest(mod(chord.root + this.shift + t, 12), 78, 70, 86), 0.5, 2.6]); }
      yield { beats: 4, swing: 0.5, notes };
    }
  }
}

// ───────────────────────────── Stadt ─────────────────────────────

/** Leise Stadtkulisse: Rauschen, Autos, Straßenbahn, Vögel bei Tag, in Musikpausen die Glocken des Doms. */
export class City {
  constructor(rig, { seed = Date.now() } = {}) { this.rig = rig; this.rng = makeRng(seed ^ 0x5bd1); this.night = 0; this.snow = 0; this.next = { bird: 1.5, car: 6, tram: 22, bell: 0 }; }
  fill(now, until, { pause, tonic }) {
    const { rig, rng, next } = this;
    if (!this.hum) this.hum = voice(rig, sound('hum'), rig.city, now, { gain: 0.05, loop: true });
    const far = (name, t, gain, { rate = 1, pan = 0, wet = 0.5 } = {}) => { voice(rig, sound(name), rig.city, t, { gain, rate, pan }); voice(rig, sound(name), rig.cityWet, t, { gain: gain * wet, rate, pan }); };
    const due = (key, low, high, play) => { if (next[key] < now) next[key] = now + rng.range(0, low); if (next[key] < until) { play(next[key]); next[key] += rng.range(low, high); } };
    const day = (1 - this.night) * (1 - this.snow);
    due('bird', 3, 11, (t) => { if (day < 0.4) return; const pan = rng.range(-0.8, 0.8), name = `bird${rng.int(0, 3)}`, rate = rng.range(0.85, 1.2), calls = rng.int(1, 3); for (let i = 0; i < calls; i++) far(name, t + i * rng.range(1.5, 2.2), rng.range(0.012, 0.03) * day, { rate, pan }); });
    due('car', 9, 26, (t) => far('car', t, rng.range(0.03, 0.06) * (1 - this.night * 0.5), { rate: rng.range(0.85, 1.15), pan: rng.range(-0.4, 0.4), wet: 0.2 }));
    due('tram', 45, 110, (t) => far('tram', t, 0.012, { rate: rng.range(0.94, 1.02), pan: rng.range(-0.7, 0.7), wet: 1.6 }));
    if (!pause) next.bell = 0;
    else if (!next.bell) {
      // Zwei Viertelschläge hoch, dann drei bis fünf Stundenschläge tief, gestimmt auf die Quint des letzten Stücks
      const rate = ratio(mod(tonic + 6, 12) - 6), start = now + rng.range(4, 6); next.bell = Infinity;
      if (rng.chance(0.7)) { for (let i = 0; i < 2; i++) far('church', start + i * 1.5, 0.028, { rate: rate * ratio(5), pan: 0.3, wet: 1.4 }); for (let i = rng.int(2, 4); i >= 0; i--) far('church', start + 4 + i * 2.4, 0.045, { rate, pan: 0.3, wet: 1.4 }); }
    }
  }
}

// ───────────────────────────── Schnittstelle zum Spiel ─────────────────────────────

const AHEAD = 1.5, TICK = 200; // Vorausplanung in Sekunden, Takt des Planers in Millisekunden
const loudness = (v) => clamp(Number(v) || 0, 0, 1) ** 1.7;

export function createAudio(settings = {}) {
  let rig = null, band = null, city = null, broken = typeof AudioContext === 'undefined', ready = false, mood = 'menu';
  const level = { music: loudness(settings.music ?? 0.5), sound: loudness(settings.sound ?? 0.7) }, ambience = { night: 0, snow: 0 };

  const todo = broken ? [] : preparations(), prepare = () => { try { todo.shift()?.(); } catch { broken = true; return; } if (todo.length) setTimeout(prepare, 24); else ready = true; };
  setTimeout(prepare, 400);

  function open() {
    const ctx = new AudioContext({ latencyHint: 'balanced' });
    rig = createRig(ctx);
    band = new Band(rig, { mood }); city = new City(rig); Object.assign(city, ambience);
    applyLevels(0.4); setInterval(plan, TICK);
  }
  function plan() {
    if (rig.ctx.state !== 'running' || !ready) return;
    const now = rig.ctx.currentTime;
    if (level.music) band.fill(now, now + AHEAD);
    if (level.sound) city.fill(now, now + AHEAD, { pause: !band.playing || !level.music, tonic: band.tonic });
  }
  const applyLevels = (glide = 0.08) => { rig.musicVolume.gain.setTargetAtTime(level.music, rig.ctx.currentTime, glide); rig.soundVolume.gain.setTargetAtTime(level.sound, rig.ctx.currentTime, glide); };
  /** Browser erlauben Ton erst nach einer Eingabe; jede weitere weckt einen angehaltenen Kontext wieder auf. */
  const wake = () => {
    if (broken) return;
    try { if (!rig) open(); if (rig.ctx.state !== 'running' && !document.hidden) rig.ctx.resume().catch(() => {}); } catch { broken = true; }
  };
  addEventListener('pointerdown', wake, true); addEventListener('keydown', wake, true);
  document.addEventListener('visibilitychange', () => { if (rig) (document.hidden ? rig.ctx.suspend() : rig.ctx.resume()).catch(() => {}); });

  return {
    play(name) { if (rig && !broken && level.sound && rig.ctx.state !== 'closed' && !document.hidden) { try { playEffect(rig, name, rig.ctx.currentTime, { tonic: band.tonic }); } catch (e) { console.warn('Klang übersprungen', name, e); } } },
    setMusic(v) { level.music = loudness(v); if (rig) applyLevels(); },
    setVolume(v) { level.sound = loudness(v); if (rig) applyLevels(); },
    setMood(name) { if (!MOODS[name]) return; mood = name; band?.setMood(name); },
    /** Tageszeit und Schnee (je 0..1) bestimmen, ob Vögel singen und wie dicht der Verkehr ist. */
    setAmbience({ night = 0, snow = 0 }) { Object.assign(ambience, { night, snow }); if (city) Object.assign(city, ambience); },
  };
}

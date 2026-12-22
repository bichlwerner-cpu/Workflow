/** Inhalte der Ereignisse. Aufbau siehe events.js. Texte: Deutsch (Österreich), knapp, konkret, trocken-humorvoll. */
import { rand, range, int, pick, chance, clamp } from './rng.js';
import { book, playerProperties } from './bank.js';
import { valueOf, monthlyRent } from './property.js';
import { moveOut } from './tenants.js';
import { eur } from './format.js';
import { DISTRICTS } from './constants.js';

// ── Helfer ──
const props = (s, f = () => true) => playerProperties(s).filter((p) => p.type !== 'plot' && !p.construction && f(p));
const one = (s, f) => { const l = props(s, f); return l.length ? pick(s, l) : null; };
const P = (s, c) => s.properties[c.propertyId];
const pay = (s, amount, id) => book(s, 'event', -Math.round(amount), id);
const gain = (s, amount, id) => book(s, 'event', Math.round(amount), id);
const rep = (s, d) => { s.player.reputation = clamp(s.player.reputation + d, 0, 100); };
const credit = (s, d) => { s.player.credit = clamp(s.player.credit + d, 0, 100); };
const mood = (p, d) => { p.mood = clamp(p.mood + d, 0, 100); };
const cond = (p, d) => { p.condition = clamp(p.condition + d, 5, 100); };
const canPay = (key) => (s, c) => (s.player.cash < c[key] ? 'Dafür fehlt dir das Geld' : null);

export const EVENTS = [
  {
    id: 'burst-pipe', title: 'Rohrbruch', category: 'house', weight: 3, cooldown: 14,
    when(s) { const p = one(s, (x) => x.occupied && x.condition < 75); return p && { propertyId: p.id, cost: Math.round((900 + Math.min(p.area, 900) * 9) * s.market.cpi / 100) * 100 }; },
    text: (s, c) => `In ${P(s, c).address} steht das Wasser im Stiegenhaus. Der Installateur wäre in einer Stunde da, der Cousin vom Nachbarn sofort.`,
    choices: [
      { label: 'Installateur rufen', detail: (s, c) => `${eur(c.cost)}`, run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 6); return 'Sauber repariert. Die Mieter sind erleichtert.'; } },
      { label: 'Cousin machen lassen', detail: (s, c) => `${eur(c.cost * 0.25)}, vielleicht hält es`, run(s, c) { pay(s, c.cost * 0.25, c.propertyId); if (chance(s, 0.5)) { P(s, c).defects.push({ id: 'damp', cost: Math.round(c.cost * 1.8), known: false }); mood(P(s, c), -8); return 'Es tropft nicht mehr. Zumindest sieht man nichts.'; } return 'Der Cousin kann mehr, als man ihm zutraut.'; } },
    ],
  },
  {
    id: 'subway-tip', title: 'Ein Tipp aus dem Rathaus', category: 'city', weight: 1.6, cooldown: 30, minLevel: 2,
    when(s) { const x = s.market.projects.filter((p) => p.stage === 'idle' && p.start - s.month < 16 && p.start > s.month); return x.length ? { project: pick(s, x).id, cost: 2500 } : null; },
    text: () => 'Beim Heurigen setzt sich ein Beamter an deinen Tisch. Er weiß, was bald im Gemeinderat landet, und sein Glas ist leer.',
    choices: [
      { label: 'Eine Runde zahlen', detail: () => 'kostet € 180', run(s, c) { pay(s, 180); const names = { sbahn: 'bahnhof', promenade: 'donaulaende', stadtpark: 'suedfeld', campus: 'gewerbepark', traffic: 'altstadt', incinerator: 'gewerbepark', weinberg: 'neustift' }; return `„Schau dir ${DISTRICTS[names[c.project]].name} genauer an. ${c.project === 'incinerator' ? 'Aber kauf dort nichts.' : 'Mehr sag ich nicht.'}“`; } },
      { label: 'Freundlich zuprosten und gehen', run() { return 'Manche Dinge will man gar nicht wissen.'; } },
    ],
  },
  {
    id: 'tenant-union', title: 'Post von der Mietervereinigung', category: 'tenant', weight: 2, cooldown: 20,
    when(s) { const p = one(s, (x) => x.regulated && x.occupied && x.rent > 0); return p && { propertyId: p.id, back: Math.round(monthlyRent(s, p) * 3 / 100) * 100 + 400 }; },
    text: (s, c) => `Für ${P(s, c).address} wird die Miete überprüft. Angeblich fehlt ein Abschlag. Es geht um eine Rückzahlung von ${eur(c.back)}.`,
    choices: [
      { label: 'Vergleich anbieten', detail: (s, c) => `${eur(c.back * 0.55)}`, run(s, c) { pay(s, c.back * 0.55, c.propertyId); mood(P(s, c), 6); return 'Handschlag am Gang. Die Sache ist vom Tisch.'; } },
      { label: 'Zur Schlichtungsstelle', detail: (s) => (s.player.team.lawyer ? 'Deine Rechtsabteilung ist zuversichtlich' : 'Ausgang offen'), run(s, c) { if (chance(s, s.player.team.lawyer ? 0.78 : 0.45)) { mood(P(s, c), -8); return 'Du bekommst recht. Im Stiegenhaus grüßt dich trotzdem niemand.'; } pay(s, c.back * 1.35, c.propertyId); rep(s, -3); return 'Verloren. Rückzahlung samt Zinsen.'; } },
    ],
  },
  {
    id: 'storm', title: 'Sturm über Marienbruck', category: 'season', weight: 1.6, cooldown: 22,
    when(s) { const p = one(s, (x) => x.floors > 1); return p && { propertyId: p.id, cost: Math.round((700 + p.footprint * 14) / 100) * 100 }; },
    text: (s, c) => `Der Wind hat bei ${P(s, c).address} Dachziegel gelöst. Einer steckt in einem Autodach. Der Besitzer wartet unten.`,
    choices: [
      { label: 'Dach ordentlich decken', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); cond(P(s, c), 3); return 'Dach dicht, Autobesitzer versöhnt.'; } },
      { label: 'Der Versicherung melden', detail: () => 'dauert, Selbstbehalt € 900', run(s, c) { pay(s, 900, c.propertyId); if (chance(s, 0.65)) { return 'Die Versicherung zahlt nach drei Formularen.'; } cond(P(s, c), -5); P(s, c).defects.push({ id: 'roof', cost: c.cost, known: true }); return 'Abgelehnt: „Vorschaden“. Das Dach ist jetzt offiziell dein Problem.'; } },
    ],
  },
  {
    id: 'rival-offer', title: (s, c) => `${s.rivals.find((r) => r.id === c.rival).person} will kaufen`, category: 'rival', weight: 1.8, cooldown: 16, minLevel: 2,
    when(s) { const p = one(s, (x) => !x.works && !x.sale); const r = s.rivals.filter((x) => !x.bankrupt && x.cash > 500_000); if (!p || !r.length) return null; const v = valueOf(s, p); return { propertyId: p.id, rival: pick(s, r).id, price: Math.round((v * range(s, 1.02, 1.17)) / 1000) * 1000 }; },
    text: (s, c) => `Ein Anruf ohne Umschweife: ${eur(c.price)} für ${P(s, c).address}. Dein letzter Schätzwert liegt bei ${eur(valueOf(s, P(s, c)))}.`,
    choices: [
      { label: 'Verkaufen', detail: () => 'ohne Makler, Kredit wird abgelöst', need: (s, c) => (P(s, c).owner !== 'player' ? 'Gehört dir nicht mehr' : null), run(s, c) { const r = s.sellHook(s, P(s, c), c.price, c.rival); return r.ok ? `Verkauft. Gewinn vor Steuer: ${eur(r.gain)}.` : r.error; } },
      { label: 'Ablehnen', run() { return '„Sie melden sich schon wieder“, sagt die Stimme und legt auf.'; } },
    ],
  },
  {
    id: 'hotline', title: 'Heizung fällt aus', category: 'season', weight: 2.4, cooldown: 12,
    when(s) { const m = s.month % 12; if (m > 2 && m < 10) return null; const p = one(s, (x) => x.occupied && x.energy >= 4); return p && { propertyId: p.id, cost: Math.round((600 + Math.min(p.area, 1500) * 5) / 100) * 100 }; },
    text: (s, c) => `Minus sieben Grad, und in ${P(s, c).address} bleiben die Heizkörper kalt. Das Telefon läutet durch.`,
    choices: [
      { label: 'Notdienst, sofort', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); rep(s, 1); return 'Um 23 Uhr ist es warm. Das merken sich Mieter.'; } },
      { label: 'Elektroöfen verteilen', detail: () => '€ 400', run(s, c) { pay(s, 400, c.propertyId); mood(P(s, c), -14); if (chance(s, 0.3)) { const p = P(s, c); if (p.tenant) moveOut(s, p, `${p.tenant.name} hat genug`); else p.occupied = Math.max(0, p.occupied - 2); return 'Jemand hat gekündigt. Schriftlich, mit Handschuhen.'; } return 'Es reicht gerade so bis Montag.'; } },
    ],
  },
];
export const _unused = { rand, int, credit, canPay };

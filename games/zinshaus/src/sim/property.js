/** Immobilien: Anlage, Bewertung, Mieten, Kosten. Reine Funktionen auf dem Spielstand. */
import { TYPES, DISTRICTS, DEFECTS, ENERGY, STYLE_NAMES, WORKS, BUILDINGS } from './constants.js';
import { rand, range, int, pick, chance, weighted, clamp, hash01 } from './rng.js';

const OLD_STYLES = ['baroque', 'gruenderzeit', 'jugendstil'];

/** Erzeugt aus einem Haus des Stadtplans das Wirtschaftsobjekt. */
export function createProperty(state, house) {
  const { style, district } = house;
  const type = style === 'plot' ? 'plot'
    : style === 'villa' || style === 'modernvilla' ? 'house'
    : style === 'hall' ? 'hall'
    : style === 'office' ? 'office'
    : OLD_STYLES.includes(style) ? weighted(state, [['tenement', 5], ['condo', 3.6], ['shop', 1.4]])
    : style === 'postwar' ? weighted(state, [['condo', 5], ['apartments', 4], ['shop', 1]])
    : style === 'loft' ? weighted(state, [['condo', 1], ['office', 1]])
    : style === 'slab' ? weighted(state, [['condo', 5.5], ['apartments', 4.5]])
    : weighted(state, [['condo', 5], ['apartments', 5]]);
  const gross = house.footprint * Math.max(1, house.floors);
  const area = Math.round(
    type === 'plot' ? house.footprint
    : type === 'condo' ? pick(state, [34, 41, 48, 55, 62, 68, 74, 82, 91, 108, 126]) + int(state, -2, 3)
    : type === 'shop' ? int(state, 55, 170)
    : type === 'house' ? house.footprint * 0.82
    : type === 'hall' ? house.footprint * (house.floors > 1 ? 1.3 : 0.92)
    : gross * (type === 'office' ? 0.8 : type === 'tenement' ? 0.72 : 0.77));
  const unitSize = type === 'tenement' ? 68 : type === 'apartments' ? 64 : type === 'office' ? 210 : area;
  const units = TYPES[type].single ? 1 : Math.max(3, Math.round(area / unitSize));
  const old = house.year > 0 && house.year < 1945;
  const wear = district === 'bahnhof' ? -16 : district === 'suedfeld' ? -10 : district === 'altstadt' ? 6 : 0;
  const condition = type === 'plot' ? 0 : clamp(range(state, 26, 88) + wear + (house.year > 1995 ? 16 : 0), 14, 96);
  const energy = type === 'plot' ? 3 : clamp(Math.round((house.year > 2010 ? 1 : house.year > 1995 ? 2 : house.year > 1970 ? 4 : 5) + range(state, -1.2, 1)), 0, 6);
  const defects = [];
  if (type !== 'plot') for (const [id, d] of Object.entries(DEFECTS)) {
    if (d.old && !old) continue;
    if (id === 'asbestos' && (house.year < 1955 || house.year > 1988)) continue;
    const p = 0.05 + 0.26 * (1 - condition / 100);
    if (chance(state, p)) defects.push({ id, cost: Math.round((d.cost * area * range(state, 0.7, 1.35)) / 100) * 100, known: false });
  }
  const p = {
    id: house.id, type, district, address: type === 'condo' ? `${house.address}/Top ${int(state, 2, Math.max(4, house.floors * 4))}` : house.address,
    style, year: house.year, floors: house.floors, footprint: house.footprint, area, units,
    condition, energy, protected: style === 'baroque' || (style === 'jugendstil' && hash01(house.seed) < 0.55),
    regulated: old && (type === 'tenement' || type === 'condo'),
    features: { lift: house.year > 1965 && house.floors > 3, attic: false, solar: false },
    atticArea: 0, floor: type === 'condo' ? int(state, 0, Math.max(0, house.floors - 1)) : null,
    defects, owner: 'private', purchase: null, basis: 0,
    rentLevel: 1, upkeep: 'normal', occupied: 0, rent: 0, mood: 65, tenant: null, applicants: [], advertised: false, dontRenew: false,
    works: null, lastWorks: {}, construction: null, sale: null, inspected: 0, approachedAt: -99, soldAt: -99, depreciated: 0, total: 0, visualFresh: hash01(house.seed, 7) < 0.3 ? 1 : 0,
  };
  if (type !== 'plot') {
    const occ = p.type === 'condo' ? (chance(state, 0.45) ? 1 : 0) : Math.round(units * range(state, 0.74, 1));
    p.occupied = Math.min(units, occ);
    p.rent = +(rentCeiling(state, p) * range(state, 0.78, 0.98)).toFixed(2);
  }
  return p;
}

export const isOwnedByPlayer = (p) => p.owner === 'player';
/** Selbst Gebautes behält den Namen vom Bauplan (label). Türme aus älteren Spielständen haben noch keinen. */
export const typeName = (p) => p.label ?? (p.style === 'tower' && p.type !== 'plot' ? 'Wohnturm' : TYPES[p.type].name);
export const styleName = (p) => (p.style === 'tower' ? 'Wohnturm' : STYLE_NAMES[p.style] ?? 'Neubau');
export const energyLabel = (p) => ENERGY[clamp(Math.round(p.energy), 0, 6)];
export const totalArea = (p) => p.area + p.atticArea;
export const vacancy = (p) => (p.type === 'plot' ? 0 : 1 - p.occupied / p.units);
export const conditionWord = (c) => (c >= 85 ? 'neuwertig' : c >= 70 ? 'gepflegt' : c >= 52 ? 'solide' : c >= 35 ? 'abgewohnt' : 'desolat');

const condPrice = (c) => 0.42 + 0.72 * (c / 100);
const condRent = (c) => 0.62 + 0.47 * (c / 100);

/** Marktmiete €/m² für dieses Objekt in seinem Zustand, ohne gesetzliche Grenze. */
export function marketRent(state, p) {
  const d = DISTRICTS[p.district], t = TYPES[p.type], m = state.market.districts[p.district];
  const lift = p.features.lift || p.floors < 3 || t.single ? 1 : 0.95;
  const size = p.type === 'condo' ? clamp(Math.pow(68 / p.area, 0.12), 0.9, 1.12) : 1;
  return d.rent * t.rentMul * m.rent * condRent(p.condition) * (1.035 - 0.012 * p.energy) * lift * size;
}
/** Gesetzliche Obergrenze €/m² (nur Altbau), sonst Infinity. */
export function rentCap(state, p) {
  if (!p.regulated) return Infinity;
  const cat = p.condition >= 60 ? 1 : p.condition >= 40 ? 0.84 : 0.66; // Kategorie A / B / C
  return DISTRICTS[p.district].regCap * state.market.capIndex * cat;
}
/** Übliche Miete: Markt, im Altbau gedeckelt. */
export const rentCeiling = (state, p) => Math.min(marketRent(state, p), rentCap(state, p));
/** Miete, die bei neuer Vermietung mit dem gewählten Niveau verlangt wird. */
export const askingRent = (state, p) => Math.min(marketRent(state, p) * p.rentLevel, rentCap(state, p));

/** Mieteinnahmen pro Monat, Ist-Stand. */
export function monthlyRent(state, p) {
  if (p.type === 'plot' || p.construction) return 0;
  const base = p.rent * p.area * (p.occupied / p.units);
  // Dachgeschoß: freie Miete, folgt der Auslastung des Hauses
  const attic = p.atticArea ? p.atticArea * marketRent(state, p) * 1.12 * (p.regulated ? 1.08 : 1) * (p.occupied / p.units) : 0;
  return base + attic;
}
/** Mieteinnahmen bei Vollvermietung zur üblichen Miete. */
export function potentialRent(state, p) {
  if (p.type === 'plot') return 0;
  return rentCeiling(state, p) * p.area + p.atticArea * marketRent(state, p) * 1.12;
}
/** Laufende Eigentümerkosten pro Monat (positiv). */
export function monthlyCosts(state, p) {
  const t = TYPES[p.type], cpi = state.market.cpi;
  if (p.type === 'plot') return p.area * t.cost * cpi;
  if (p.construction) return 0;
  const age = p.condition < 45 ? 1.3 : p.condition < 65 ? 1.1 : 0.92;
  const upkeep = { low: 0.6, normal: 1, high: 1.5 }[p.upkeep];
  const own = totalArea(p) * t.cost * cpi * age * upkeep * (p.features.solar ? 0.9 : 1);
  const empty = p.area * vacancy(p) * 2.5 * cpi; // Betriebskosten für Leerstand trägt der Eigentümer
  return own + empty;
}
export const netRent = (state, p) => monthlyRent(state, p) - monthlyCosts(state, p);

/** Ausstattungsstandard: In teuren Lagen wird auch teurer saniert und gebaut (1 = durchschnittliche Lage). */
export function fitOut(state, district) {
  const m = state.market.districts, all = Object.entries(m).reduce((a, [k, d]) => a + DISTRICTS[k].price * d.index, 0) / Object.keys(m).length;
  return 0.45 + 0.55 * (DISTRICTS[district].price * m[district].index / all) * 1.25;
}
/** Bebaubare Nutzfläche eines Grundstücks. */
export const buildableArea = (p, floors) => p.footprint * floors * 0.78;
/** Geschosse, mit denen ein Gutachter bei Baugrund üblicherweise rechnet. */
const USUAL_FLOORS = { altstadt: 4, josefigrund: 5, bahnhof: 6, neustift: 2, donaulaende: 7, suedfeld: 9, gewerbepark: 6 };
/** Residualwert: was vom Verkaufserlös eines Neubaus nach Baukosten übrig bleibt, geteilt zwischen Grundbesitz und Bauträger. */
function plotValue(state, p) {
  const price = DISTRICTS[p.district].price * state.market.districts[p.district].index;
  const surplus = price * 0.95 - BUILDINGS.housing.cost * fitOut(state, p.district) * state.market.buildCost;
  return buildableArea(p, USUAL_FLOORS[p.district]) * (price * 0.08 + Math.max(0, surplus) * 0.26);
}

/** Was auf einer Baustelle schon steckt: bezahltes Geld oder Baufortschritt, je nachdem, was weiter ist. */
export const siteValue = (c) => Math.max(c.paid ?? 0, c.cost * (c.monthsDone / c.monthsTotal));
/** Ganze Häuser ohne Denkmalschutz darf man abreißen. */
const razeable = (p) => !p.protected && !['plot', 'condo', 'shop'].includes(p.type);

/**
 * Verkehrswert. known=false: unbekannte Mängel bleiben außen vor (das glauben Markt, Bank und Spieler),
 * known=true: wahrer Wert mit allen Mängeln. Anzeigen für den Spieler rechnen immer mit known=false.
 */
export function valueOf(state, p, { known = true } = {}) {
  const d = DISTRICTS[p.district], m = state.market.districts[p.district];
  if (p.type === 'plot') {
    const base = plotValue(state, p);
    if (!p.construction) return base;
    return base + siteValue(p.construction);
  }
  const t = TYPES[p.type];
  const lift = p.features.lift || p.floors < 3 || t.single ? 1 : 0.94;
  const size = p.type === 'condo' ? clamp(Math.pow(70 / p.area, 0.1), 0.92, 1.1) : 1;
  const reg = p.regulated ? (p.type === 'condo' ? 0.93 : 0.86) : 1;
  let v = p.area * d.price * t.priceMul * m.index * condPrice(p.condition) * (1.055 - 0.024 * p.energy) * lift * size * reg;
  v += p.atticArea * d.price * m.index * condPrice(p.condition) * 0.98;
  if (p.type === 'condo') v *= p.occupied ? 0.985 : 1.015; // leer verkauft es sich etwas leichter
  else {
    const potential = potentialRent(state, p);
    const actual = monthlyRent(state, p) + potential * vacancy(p) * 0.82;
    v *= 0.62 + 0.38 * clamp(actual / Math.max(1, potential), 0.35, 1.25);
  }
  if (p.type === 'office' || p.type === 'hotel' || p.type === 'hall') v *= 0.7 + 0.3 * state.market.commercial;
  if (p.style === 'tower') v *= 1.12; // Aussicht zahlt sich aus
  const defects = p.defects.filter((x) => known || x.known).reduce((a, x) => a + x.cost, 0) * 1.15 * state.market.buildCost;
  v = Math.max(v * 0.3, v - defects);
  // Ein Haus ist mindestens so viel wert wie sein Grund nach dem Abriss. Der Bagger allein macht daher niemanden reich
  return razeable(p) ? Math.max(v, plotValue(state, p) - razeCost(state, p)) : v;
}
export const razeCost = (state, p) => Math.round(p.area * 78 * state.market.buildCost);

/** Was der Spieler über den Wert weiß: Spanne je nach Besichtigungsstand. Unentdeckte Mängel sind nie eingerechnet. */
export function estimate(state, p) {
  const known = p.owner === 'player' || p.inspected === 2;
  const v = valueOf(state, p, { known: false });
  const spread = known ? 0.025 : p.inspected === 1 ? 0.07 : 0.13;
  const bias = known ? 0 : (hash01(p.id, state.seed) - 0.5) * spread;
  return { low: v * (1 + bias - spread), mid: v * (1 + bias), high: v * (1 + bias + spread), exact: known };
}

export const grossYield = (state, p, price) => (potentialRent(state, p) * 12) / Math.max(1, price);

/** Monatlicher Verfall und Entdeckung verborgener Mängel. */
export function ageProperty(state, p) {
  if (p.type === 'plot' || p.works || p.construction) return null;
  const rate = { low: 0.3, normal: 0.13, high: 0.03 }[p.upkeep] * (p.condition > 80 ? 1.25 : 1) * (p.tenant?.wear ?? 1);
  p.condition = clamp(p.condition - rate, 8, 100);
  if (p.owner !== 'player') {
    // Auch fremde Mieten ziehen jedes Jahr ein Stück Richtung Markt. Sonst wäre Entmieten nach zwanzig Jahren ein Geldautomat
    if (state.month % 12 === 3) p.rent = +(p.rent + (rentCeiling(state, p) * 0.88 - p.rent) * 0.3).toFixed(2);
    // Auch andere sanieren: Je abgewohnter ein Haus, desto eher erbarmt sich jemand
    if (p.owner === 'private' && chance(state, 0.0004 + Math.max(0, 62 - p.condition) * 0.00016)) {
      p.condition = clamp(p.condition + range(state, 22, 55), 8, 95); p.energy = clamp(p.energy - int(state, 0, 2), 0, 6); p.visualFresh = 1;
      p.defects = p.defects.filter(() => chance(state, 0.4)).map((d) => ({ ...d, known: false }));
      p.inspected = 0;
    }
    return null;
  }
  const hidden = p.defects.filter((d) => !d.known);
  if (hidden.length && chance(state, 0.035 * hidden.length)) {
    const d = pick(state, hidden);
    d.known = true; d.cost = Math.round(d.cost * 1.25);
    p.mood = clamp(p.mood - 12, 0, 100);
    return d;
  }
  // Bekannte, nicht behobene Mängel drücken Zustand und Stimmung
  const open = p.defects.filter((d) => d.known).length;
  if (open) { p.condition = clamp(p.condition - 0.18 * open, 8, 100); p.mood = clamp(p.mood - 0.5 * open, 0, 100); }
  return null;
}

/** Besichtigung (gratis) oder Gutachten (kostet). Liefert Hinweise in Klartext. */
export function inspectionCost(state, p) { return Math.round(Math.min(14_000, 750 + p.area * 1.5) * state.market.cpi / 10) * 10; }
export function clues(p) {
  // Bei der Besichtigung fallen rund zwei Drittel der Mängel als Hinweis auf (stabil pro Objekt)
  return p.defects.filter((d) => !d.known && hash01(p.id + d.id) < 0.66).map((d) => DEFECTS[d.id].hint);
}
export const defectName = (d) => DEFECTS[d.id].name;
/** Name der Arbeiten. Ein Lokal hat keine Badewanne, daher je Objektart (names). */
export const worksName = (k, p) => WORKS[k]?.names?.[p?.type] ?? WORKS[k]?.name ?? k;

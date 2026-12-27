/** Vermietung: Bewerber, Verträge, Fluktuation, Stimmung. */
import { TYPES, WORKS, RENT_BRAKE } from './constants.js';
import { rand, range, int, pick, chance, weighted, clamp } from './rng.js';
import { askingRent, marketRent, rentCap, rentCeiling, monthlyRent, monthlyCosts } from './property.js';
import { book, playerProperties } from './bank.js';
import { notify } from './news.js';

/** Eigenschaften mit echter Wirkung. pay: Zahlt monatlich zuverlässig (Wahrscheinlichkeit), wear: Abnutzung, stay: Verweildauer, offer: Mietgebot relativ zur Forderung */
export const TRAITS = {
  quiet:   { name: 'Ruhig', pay: 0.99, wear: 0.9, stay: 1.3, offer: [0.95, 1], text: 'Man merkt kaum, dass jemand da wohnt.' },
  handy:   { name: 'Handwerklich begabt', pay: 0.97, wear: 0.35, stay: 1.2, offer: [0.92, 0.99], text: 'Repariert Kleinigkeiten selbst.' },
  party:   { name: 'Partyfreudig', pay: 0.94, wear: 2.1, stay: 0.7, offer: [1, 1.07], text: 'Zahlt gut, feiert laut.' },
  late:    { name: 'Zahlt gern später', pay: 0.8, wear: 1, stay: 1, offer: [1, 1.06], text: 'Die letzte Vermieterin klang am Telefon erleichtert.' },
  student: { name: 'WG mit drei Studierenden', pay: 0.95, wear: 1.6, stay: 0.8, offer: [0.99, 1.05], text: 'Jung, freundlich, viele Fahrräder.' },
  family:  { name: 'Familie mit zwei Kindern', pay: 0.985, wear: 1.3, stay: 1.7, offer: [0.94, 1], text: 'Suchen etwas für lange.' },
  expat:   { name: 'Firmenmieter', pay: 1, wear: 0.9, stay: 0.55, offer: [1.02, 1.09], text: 'Die Firma zahlt. In zwei Jahren geht es weiter.' },
  senior:  { name: 'In Pension', pay: 1, wear: 0.7, stay: 2, offer: [0.88, 0.96], text: 'Zahlt immer am Ersten, ruft aber oft an.' },
};
const COMMERCIAL = {
  bakery:  { name: 'Bäckerei', pay: 0.97, wear: 1.2, stay: 1.5, offer: [0.94, 1], text: 'Lockt Kundschaft in die ganze Gasse.' },
  startup: { name: 'Start-up', pay: 0.88, wear: 1, stay: 0.7, offer: [1.03, 1.12], text: 'Große Pläne, dünnes Konto.' },
  chain:   { name: 'Handelskette', pay: 1, wear: 0.9, stay: 1.4, offer: [0.9, 0.98], text: 'Zahlt sicher, verhandelt hart.' },
  betting: { name: 'Wettlokal', pay: 0.99, wear: 1.5, stay: 1, offer: [1.1, 1.2], text: 'Zahlt am meisten. Dein Ruf leidet.', rep: -6 },
  doctor:  { name: 'Ordination', pay: 1, wear: 0.8, stay: 1.8, offer: [0.96, 1.02], text: 'Bleibt meist bis zur Pension.' },
};
const FIRST = { f: ['Anna', 'Sophie', 'Ivana', 'Leyla', 'Katharina', 'Emma', 'Amira', 'Zeynep', 'Magdalena', 'Rosa', 'Nina', 'Petra', 'Selin'], m: ['Mehmet', 'Lukas', 'Franz', 'Georg', 'Dragan', 'Tobias', 'Helmut', 'David', 'Andrei', 'Felix', 'Marko', 'Karim', 'Paul'] };
const LAST = ['Hofer', 'Yılmaz', 'Bauer', 'Kovač', 'Leitner', 'Schmid', 'Popescu', 'Eder', 'Fuchs', 'Demir', 'Wimmer', 'Nagy', 'Brunner', 'Petrović', 'Auer', 'Reiter', 'Haider', 'Kern', 'Lechner', 'Toth'];
/** Beruf je Geschlecht: [weiblich, männlich] */
const JOBS = [['Volksschullehrerin', 'Volksschullehrer'], ['Krankenpflegerin', 'Krankenpfleger'], ['Softwareentwicklerin', 'Softwareentwickler'], ['Straßenbahnfahrerin', 'Straßenbahnfahrer'], ['Köchin', 'Koch'], ['Buchhalterin', 'Buchhalter'], ['Geigerin', 'Geiger'], ['Elektrikerin', 'Elektriker'], ['Apothekerin', 'Apotheker'], ['Tischlerin', 'Tischler'], ['Grafikerin', 'Grafiker'], ['Zahnärztin', 'Zahnarzt'], ['Kellnerin', 'Kellner'], ['Beamtin', 'Beamter']];

export const traitInfo = (key) => TRAITS[key] ?? COMMERCIAL[key] ?? TRAITS.quiet;
export const isCommercial = (p) => ['shop', 'hall', 'office', 'hotel'].includes(p.type);

/** Zieht Art und Namen einer Mietpartei, passend zur Größe. */
function drawParty(state, p) {
  const com = isCommercial(p);
  const key = com
    ? weighted(state, p.type === 'shop' ? [['bakery', 3], ['startup', 2], ['chain', 2.5], ['betting', 1.6], ['doctor', 2]] : [['startup', 2], ['chain', 5]])
    : weighted(state, p.area > 75 ? [['family', 5], ['expat', 2], ['student', 3], ['quiet', 3], ['party', 1.5], ['late', 1.6], ['handy', 1.6]] : [['quiet', 3], ['student', 1.2], ['senior', 2.2], ['party', 2], ['late', 2], ['handy', 1.8], ['expat', 1.6]]);
  const last = pick(state, LAST), who = chance(state, 0.5) ? 'f' : 'm';
  return {
    trait: key, name: com ? `${{ bakery: 'Bäckerei', startup: 'Start-up', chain: 'Filiale', betting: 'Wettbüro', doctor: 'Ordination Dr.' }[key]} ${last}` : key === 'family' ? `Familie ${last}` : key === 'student' ? `WG ${last}` : `${pick(state, FIRST[who])} ${last}`,
    job: com ? 'gewerblich' : key === 'student' ? 'Studium' : key === 'senior' ? 'in Pension' : pick(state, JOBS)[who === 'f' ? 0 : 1], portrait: Math.floor(rand(state) * 1e6),
  };
}
/** Mietpartei, die beim Kauf schon im Haus wohnt. */
export function sittingTenant(state, p) {
  const who = drawParty(state, p), t = traitInfo(who.trait);
  return { ...who, reliability: t.pay, mood: Math.round(p.mood), since: state.month - int(state, 14, 90), until: state.month + int(state, 8, 40), wear: t.wear, stay: t.stay };
}

function createApplicant(state, p) {
  const who = drawParty(state, p), t = traitInfo(who.trait);
  const rent = Math.min(askingRent(state, p) * range(state, ...t.offer), rentCap(state, p));
  return {
    id: `T${++state.serial}`, ...who, rent: +rent.toFixed(2),
    // Selbstauskunft: nicht immer ehrlich; der Eindruck beim Gespräch ist nur ein Hinweis
    reliability: t.pay, impression: clamp(Math.round((t.pay * 100 - 78) * 4 + range(state, -14, 14)), 5, 99), years: who.trait === 'expat' ? 2 : pick(state, [3, 5, 5, 5]), until: state.month + 2,
  };
}

export function advertise(state, p, on = true) {
  if (p.owner !== 'player') return { ok: false, error: 'Gehört dir nicht.' };
  if (p.type === 'plot' || p.construction) return { ok: false, error: 'Hier gibt es noch nichts zu vermieten.' };
  if (p.works && TYPES[p.type].single) return { ok: false, error: 'Zuerst müssen die Handwerker fertig sein.' };
  if (!TYPES[p.type].single) return { ok: false, error: 'Freie Einheiten werden in diesem Haus laufend vergeben.' };
  if (p.occupied) return { ok: false, error: 'Ist schon vermietet.' };
  p.advertised = on;
  // Die ersten Interessenten melden sich sofort, aber nur einmal im Monat
  if (on && !p.applicants.length && p.advertisedAt !== state.month) {
    p.advertisedAt = state.month;
    for (let i = applicantCount(state, p); i > 0; i--) p.applicants.push(createApplicant(state, p));
  }
  return { ok: true, text: on ? (p.applicants.length ? `${p.applicants.length} Bewerbung${p.applicants.length > 1 ? 'en' : ''} für ${p.address}` : 'Inserat ist online. Noch meldet sich niemand.') : 'Inserat entfernt.' };
}

/** Nachfrage nach Preis: Wer über Markt verlangt, wartet. Gedeckelte Altbaumieten sind entsprechend begehrt. */
const SHY = { single: 18, multi: 8, below: 5 }; // Wer eine einzelne Wohnung sucht, vergleicht genauer als wer in ein großes Haus zieht
const overMarket = (state, p) => askingRent(state, p) / Math.max(0.1, marketRent(state, p)) - 1;
const shy = (state, p) => (overMarket(state, p) <= 0 ? SHY.below : TYPES[p.type].single ? SHY.single : SHY.multi);
const pull = (state, p) => TYPES[p.type].fill * state.market.districts[p.district].demand * (isCommercial(p) ? state.market.commercial : 1) * Math.exp(-overMarket(state, p) * shy(state, p)) * (0.75 + state.player.reputation / 200);
/** Erwartete Bewerbungen pro Monat (Einzelobjekt). */
const applicantMean = (state, p) => pull(state, p) * 4.6 * (0.45 + p.condition / 110);
/** Chance je freier Einheit und Monat, dass jemand einzieht (ganzes Haus). */
const fillRate = (state, p) => clamp(pull(state, p) * (0.35 + p.condition / 105) * (state.player.team.manager ? 1.2 : 1) * (p.works?.kind === 'full' ? 0 : p.works ? 0.6 : 1), 0, 0.9);
/** Chance je vermieteter Einheit und Monat, dass jemand auszieht. */
const churnRate = (state, p) => (0.011 + Math.max(0, 50 - p.mood) * 0.0011) * (isCommercial(p) ? 1.6 - 0.6 * state.market.commercial : 1);
/** Chance, dass ein Einzelmieter am Vertragsende geht. Wer deutlich mehr als üblich zahlen soll, schaut sich um. */
const leaveChance = (state, p) => (p.mood < 40 ? 0.7 : clamp(0.22 / (p.tenant?.stay ?? 1) + Math.max(0, overMarket(state, p)) * 2.5, 0, 0.9));
/** Vorschau für die Oberfläche beim gewählten Mietniveau. */
export function letting(state, p, level = p.rentLevel) {
  const q = { ...p, rentLevel: level }, fill = fillRate(state, q), churn = churnRate(state, q);
  return { over: overMarket(state, q), applicants: Math.min(4, applicantMean(state, q)), leave: leaveChance(state, q), months: 1 / Math.max(0.02, fill), vacancy: churn / (churn + fill) };
}

const applicantCount = (state, p) => clamp(Math.floor(applicantMean(state, p) + rand(state)), 0, 4);

export function acceptTenant(state, p, applicantId) {
  const a = p.applicants.find((x) => x.id === applicantId);
  if (!a) return { ok: false, error: 'Diese Bewerbung gibt es nicht mehr.' };
  if (p.occupied) return { ok: false, error: 'Ist schon vermietet.' };
  const t = traitInfo(a.trait);
  p.tenant = { name: a.name, trait: a.trait, job: a.job, reliability: a.reliability, mood: 72, arrears: 0, since: state.month, until: state.month + Math.round(a.years * 12), wear: t.wear, stay: t.stay, portrait: a.portrait };
  p.occupied = 1; p.rent = a.rent; p.applicants = []; p.advertised = false; p.dontRenew = false; p.mood = Math.max(p.mood, 66);
  if (t.rep) state.player.reputation = clamp(state.player.reputation + t.rep, 0, 100);
  state.player.stats.leases++;
  return { ok: true, text: `${a.name} zieht ein.` };
}

/** Freiwilliger Auszug gegen Ablöse. Einzelobjekt: sofort leer; Haus: share der Mieter. */
export function buyoutQuote(state, p, share = 1) {
  const units = TYPES[p.type].single ? p.occupied : Math.ceil(p.occupied * clamp(Number(share) || 1, 0.05, 1));
  const per = p.rent * (p.area / p.units) * (p.regulated ? 26 : 13) * (0.85 + p.mood / 250); // wer sich wohlfühlt, geht teurer
  return { units, cost: Math.round((units * per) / 100) * 100 };
}
export function buyout(state, p, share = 1) {
  const q = buyoutQuote(state, p, share);
  if (p.owner !== 'player' || !q.units) return { ok: false, error: 'Hier wohnt niemand.' };
  if (state.player.cash < q.cost) return { ok: false, error: 'Für die Ablöse fehlt dir das Geld.' };
  book(state, 'event', -q.cost, p.id);
  p.occupied -= q.units; if (!p.occupied) p.tenant = null;
  if (!TYPES[p.type].single && !p.occupied) p.dontRenew = true; // ein leer gekauftes Haus bleibt leer, bis du wieder vermietest
  state.player.reputation = clamp(state.player.reputation - (p.units > 1 ? 5 * q.units / p.units : 1.5), 0, 100);
  return { ok: true, text: `${q.units === 1 ? 'Der Mieter zieht' : `${q.units} Parteien ziehen`} mit Ablöse aus.` };
}

/** Mietminderung, solange in einem bewohnten Haus gebaut wird (0..1). */
export const rentCut = (p) => (p.works && !TYPES[p.type].single ? WORKS[p.works.kind].rentCut ?? 0 : 0);

/** Monatliche Vermietung, Mietzahlung und Kosten für alle Spielerobjekte. */
export function stepTenants(state) {
  const pl = state.player, brake = state.market.inflation > RENT_BRAKE ? RENT_BRAKE + (state.market.inflation - RENT_BRAKE) / 2 : Math.max(0, state.market.inflation);
  for (const p of playerProperties(state)) {
    const t = TYPES[p.type];
    if (p.type !== 'plot' && !p.construction) {
      const commercial = isCommercial(p);
      // Wertsicherung einmal im Jahr
      if (p.occupied && state.month % 12 === 3) { const old = p.rent; p.rent = +Math.min(p.rent * (1 + brake), p.regulated ? Math.max(old, rentCeiling(state, p)) : Infinity).toFixed(2); }
      const market = marketRent(state, p), pressure = p.occupied ? p.rent / Math.min(market, rentCeiling(state, p)) - 1 : 0;
      const target = clamp(34 + p.condition * 0.42 - Math.max(0, pressure) * 120 + { low: -10, normal: 0, high: 8 }[p.upkeep] + (pl.team.manager ? 8 : 0) + (p.works ? -10 : 0) - p.defects.filter((d) => d.known).length * 5, 0, 100);
      p.mood = clamp(p.mood + (target - p.mood) * 0.12, 0, 100);
      if (t.single) stepSingle(state, p, commercial); else stepMulti(state, p);
    }
    const rent = p.type === 'plot' || p.construction ? 0 : monthlyRent(state, p) * (1 - rentCut(p));
    let received = rent;
    if (p.tenant && !chance(state, p.tenant.reliability)) {
      received = 0; p.tenant.arrears = (p.tenant.arrears ?? 0) + 1;
      if (p.tenant.arrears === 2) notify(state, 'bad', `${p.tenant.name} ist mit zwei Mieten im Rückstand (${p.address}).`, p.id);
    }
    else if (p.tenant?.arrears && chance(state, 0.35)) { received += rent; p.tenant.arrears--; }
    if (!t.single) received *= 1 - (0.012 + (100 - p.mood) * 0.00025);
    if (received) book(state, 'rent', received, p.id);
    book(state, 'costs', -monthlyCosts(state, p), p.id);
  }
  // Ruf folgt langsam der Zufriedenheit der Mieter
  const homes = playerProperties(state).filter((p) => p.occupied);
  if (homes.length) { const units = homes.reduce((a, p) => a + p.occupied, 0), avg = homes.reduce((a, p) => a + p.mood * p.occupied, 0) / units; pl.reputation = clamp(pl.reputation + (avg - pl.reputation) * 0.02, 0, 100); }
}

function stepSingle(state, p, commercial) {
  const t = p.tenant;
  if (p.occupied && t) {
    t.mood = p.mood;
    const leave = (p.mood < 25 ? 0.09 : p.mood < 40 ? 0.03 : 0.006) / (t.stay ?? 1) * (commercial ? 2 - state.market.commercial : 1);
    if (state.month >= t.until) {
      if (p.dontRenew || chance(state, leaveChance(state, p))) moveOut(state, p, p.dontRenew ? 'Der Vertrag läuft aus' : `${t.name} verlängert nicht`);
      else { t.until = state.month + 36 + int(state, 0, 2) * 12; const now = askingRent(state, p); if (now > p.rent) p.rent = +(p.rent + (now - p.rent) * 0.7).toFixed(2); notify(state, 'info', `${t.name} verlängert, neue Miete € ${p.rent.toFixed(2).replace('.', ',')} pro m².`, p.id); }
    } else if (chance(state, leave)) moveOut(state, p, `${t.name} zieht aus`);
  } else if (!p.works && !p.sale) {
    p.applicants = p.applicants.filter((a) => a.until >= state.month);
    if (p.advertised) {
      const n = applicantCount(state, p);
      for (let i = 0; i < n && p.applicants.length < 5; i++) p.applicants.push(createApplicant(state, p));
      if (p.applicants.length && state.player.team.manager) {
        const best = [...p.applicants].sort((a, b) => b.reliability * b.rent - a.reliability * a.rent)[0], r = acceptTenant(state, p, best.id);
        if (r.ok) notify(state, 'good', `Hausverwaltung: ${best.name} zieht in ${p.address} ein.`, p.id);
      } else if (n) notify(state, 'info', `Neue Bewerbungen für ${p.address}`, p.id);
    }
  }
}
export function moveOut(state, p, reason) {
  p.occupied = 0; p.tenant = null; p.dontRenew = false;
  if (state.player.team.manager) p.advertised = true;
  notify(state, 'bad', `${reason}: ${p.address} steht leer.`, p.id);
}

function stepMulti(state, p) {
  const churn = churnRate(state, p);
  let out = 0, inn = 0;
  for (let i = 0; i < p.occupied; i++) if (chance(state, churn)) out++;
  p.occupied -= out;
  const fill = fillRate(state, p);
  const free = p.units - p.occupied;
  if (!p.dontRenew) for (let i = 0; i < free; i++) if (chance(state, fill)) inn++;
  if (inn) {
    const fresh = askingRent(state, p) * range(state, 0.97, 1.01);
    p.rent = +((p.rent * p.occupied + fresh * inn) / (p.occupied + inn)).toFixed(2);
    p.occupied += inn; state.player.stats.leases += inn;
  }
}

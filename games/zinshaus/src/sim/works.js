/** Bauen: Sanierung, Mängelbehebung, Dachausbau, Neubau, Abriss. */
import { WORKS, CONTRACTORS, BUILDINGS, ZONING, DEFECTS, TYPES, START_YEAR } from './constants.js';
import { chance, range, clamp, pick } from './rng.js';
import { totalArea, valueOf, potentialRent, rentCeiling, buildableArea, fitOut, monthlyCosts, razeCost, worksName } from './property.js';
import { book, debtOn, excessBuildLoan, loanOf, repayLoan } from './bank.js';
import { notify, addNews } from './news.js';
import { eur, monthsDative } from './format.js';

/** Häuser mit Flachdach: Hier gibt es keinen Dachboden, den man ausbauen könnte. Dazu gehört alles, was heute neu gebaut wird. */
const FLAT_ROOF = ['slab', 'modern', 'tower', 'office'];

/** Kosten, Dauer, Wirkung und mögliche Hinderungsgründe einer Sanierung. */
export function worksQuote(state, p, kind, contractor = 'solid') {
  const w = WORKS[kind], c = CONTRACTORS[contractor], t = TYPES[p.type];
  const m = state.market.buildCost * c.cost * (state.player.team.builder ? 0.9 : 1);
  const area = totalArea(p), known = p.defects.filter((d) => d.known), fit = fitOut(state, p.district);
  let cost, atticArea = 0;
  if (kind === 'defects') cost = known.reduce((a, d) => a + d.cost, 0) * m;
  else if (kind === 'lift') cost = (w.fixed + w.perFloor * p.floors) * m;
  else if (kind === 'attic') { atticArea = Math.round(p.footprint * 0.58); cost = atticArea * w.costNew * fit * m; }
  else cost = area * w.cost * fit * m * (kind === 'facade' && p.protected ? 1.5 : 1) * (kind === 'full' && p.protected ? 1.12 : 1);
  if (kind === 'full') cost *= clamp(1.6 - p.condition / 80, 0.55, 1.5); // je mehr noch brauchbar ist, desto billiger
  if (w.vacant && !t.single) cost *= 0.76; // Mengenrabatt: ein Gerüst, eine Baustelle, viele Wohnungen
  if (state.flags.materials?.kind === kind) cost *= 1 - state.flags.materials.off;
  const subsidy = Math.round(cost * (w.subsidy ?? 0) * (state.flags.subsidyUntil > state.month ? 1.6 : 1));
  const months = Math.max(1, Math.round(w.months * c.speed * (p.units > 25 ? 1.35 : 1)));
  const blocked = [], since = state.month - (p.lastWorks[kind] ?? -999);
  if (p.type === 'plot') blocked.push('Hier steht kein Haus');
  if (p.works) blocked.push('Es wird schon gebaut');
  if (p.sale) blocked.push('Objekt steht zum Verkauf');
  if (w.level && state.player.level < w.level) blocked.push(`Ab Stufe ${w.level}`);
  if (w.whole && (p.type === 'condo' || p.type === 'shop')) blocked.push('Nur für ganze Häuser');
  if (w.vacant && t.single && p.occupied) blocked.push('Objekt ist vermietet');
  if (w.noProtected && p.protected) blocked.push('Denkmalschutz');
  if (w.feature && p.features[w.feature]) blocked.push('Schon vorhanden');
  if (kind === 'lift' && p.floors < 3) blocked.push('Zu wenige Stockwerke');
  if (kind === 'attic' && (!['tenement', 'apartments'].includes(p.type) || FLAT_ROOF.includes(p.style))) blocked.push('Dach nicht geeignet');
  if (kind === 'defects' && !known.length) blocked.push('Keine bekannten Mängel');
  if (since < (w.again ?? 0)) blocked.push(`Wurde erst gemacht, lohnt sich wieder in ${monthsDative(w.again - since)}`);
  if (w.dCond && kind !== 'defects' && kind !== 'attic' && kind !== 'lift' && !w.dEnergy && p.condition >= w.maxCond - 1) blocked.push('Bringt in diesem Zustand nichts mehr');
  if (w.dEnergy && p.energy <= 0) blocked.push('Energieklasse A ist schon erreicht');
  // Vorschau: Wert und Miete nach Abschluss
  const after = applyEffect({ ...p, features: { ...p.features }, defects: p.defects.map((d) => ({ ...d })) }, kind, c.quality, atticArea, true);
  return {
    kind, contractor, name: worksName(kind, p), cost: Math.round(cost), subsidy, net: Math.round(cost) - subsidy, months, blocked, atticArea,
    valueNow: valueOf(state, p, { known: false }), valueAfter: valueOf(state, after, { known: false }),
    rentNow: potentialRent(state, p), rentAfter: potentialRent(state, after), costsNow: monthlyCosts(state, p), costsAfter: monthlyCosts(state, after),
    conditionAfter: after.condition, energyAfter: after.energy,
  };
}

function applyEffect(p, kind, quality, atticArea = 0, preview = false) {
  const w = WORKS[kind];
  if (w.dCond) p.condition = Math.max(p.condition, Math.min(w.maxCond * Math.min(1.03, 0.55 + 0.45 * quality), p.condition + w.dCond * quality));
  if (w.dEnergy) p.energy = clamp(p.energy - w.dEnergy, 0, 6);
  if (w.feature) p.features[w.feature] = true;
  if (kind === 'attic') p.atticArea = atticArea;
  if (w.fixesDefects) p.defects = kind === 'full' ? [] : p.defects.filter((d) => !d.known);
  if (!preview && (kind === 'facade' || kind === 'full' || kind === 'insulation')) p.visualFresh = 1;
  return p;
}

export function startWorks(state, p, kind, contractor = 'solid') {
  const q = worksQuote(state, p, kind, contractor);
  if (p.owner !== 'player') return { ok: false, error: 'Das Objekt gehört dir nicht.' };
  if (q.blocked.length) return { ok: false, error: q.blocked[0] };
  const deposit = Math.round(q.net * 0.3);
  if (state.player.cash < deposit) return { ok: false, error: `Für die Anzahlung fehlen dir ${eur(deposit - state.player.cash)}.` };
  book(state, 'works', -deposit, p.id);
  p.basis += deposit; state.player.stats.invested += deposit;
  p.works = { kind, contractor, name: q.name, monthsTotal: q.months, monthsDone: 0, cost: q.net, paid: deposit, atticArea: q.atticArea, delayed: 0 };
  p.advertised = false; p.applicants = []; p.lastWorks[kind] = state.month;
  if (state.flags.materials?.kind === kind && --state.flags.materials.uses <= 0) delete state.flags.materials;
  p.mood = clamp(p.mood + (WORKS[kind].mood < 0 ? WORKS[kind].mood : 0), 0, 100);
  return { ok: true, text: `${q.name} gestartet, ${q.months} Monat${q.months > 1 ? 'e' : ''} Bauzeit.` };
}

export function stepWorks(state) {
  const done = [];
  for (const p of Object.values(state.properties)) {
    if (p.construction) { stepConstruction(state, p, done); continue; }
    const w = p.works;
    if (!w) continue;
    const c = CONTRACTORS[w.contractor], player = p.owner === 'player';
    if (player) {
      const rate = Math.min(w.cost - w.paid, Math.ceil((w.cost - w.paid) / Math.max(1, w.monthsTotal - w.monthsDone)));
      if (rate > 0) { book(state, 'works', -rate, p.id); w.paid += rate; p.basis += rate; state.player.stats.invested += rate; }
    }
    if (chance(state, (c.delay * (state.player.team.builder ? 0.5 : 1)) / Math.max(2, w.monthsTotal / 2)) && w.delayed < 4) {
      w.monthsTotal++; w.delayed++;
      const extra = Math.round(w.cost * range(state, 0.02, 0.06));
      w.cost += extra;
      if (player) notify(state, 'bad', `Baustelle ${p.address}: ein Monat Verzug, ${eur(extra)} Mehrkosten.`, p.id);
    }
    if (++w.monthsDone >= w.monthsTotal) {
      const before = p.condition;
      applyEffect(p, w.kind, c.quality, w.atticArea);
      if (player && before < 52 && p.condition >= 52) state.player.stats.solid = (state.player.stats.solid ?? 0) + 1; // „solide“ laut conditionWord
      p.mood = clamp(p.mood + Math.max(0, WORKS[w.kind].mood) * 2 + 4, 0, 100);
      if (chance(state, c.defect)) { const id = pick(state, ['mold', 'electric', 'roof']); if (!p.defects.some((d) => d.id === id)) p.defects.push({ id, cost: Math.round(DEFECTS[id].cost * p.area * 0.6 / 100) * 100, known: false }); }
      p.works = null;
      if (player) { state.player.stats.works++; done.push({ propertyId: p.id, kind: w.kind }); notify(state, 'good', `${w.name} fertig: ${p.address}${p.type === 'condo' && !p.occupied && ['bath', 'full'].includes(w.kind) ? '. Als Erstbezug zahlen Käufer ein Jahr lang rund 7 % mehr' : ''}`, p.id); }
    }
  }
  return done;
}

// ── Neubau ──────────────────────────────────────────────────────────────────

export function buildQuote(state, p, key, floors) {
  const b = BUILDINGS[key], maxFloors = Math.min(b.floors[1], ZONING[p.district]);
  floors = clamp(Math.round(Number.isFinite(+(floors ?? NaN)) ? +floors : maxFloors), Math.min(b.floors[0], maxFloors), Math.max(b.floors[0], maxFloors));
  const area = Math.round(buildableArea(p, floors) * (key === 'tower' ? 0.86 : 1));
  const cost = Math.round(area * b.cost * fitOut(state, p.district) * state.market.buildCost * (state.player.team.builder ? 0.9 : 1) * (1 + Math.max(0, floors - 8) * 0.012));
  const blocked = [];
  if (p.type !== 'plot') blocked.push('Hier steht schon ein Haus');
  if (p.construction) blocked.push('Hier wird schon gebaut');
  if (p.sale) blocked.push('Objekt steht zum Verkauf');
  if (state.player.level < b.level) blocked.push(`Ab Stufe ${b.level}`);
  if (ZONING[p.district] < b.floors[0]) blocked.push(`Bauklasse erlaubt hier nur ${ZONING[p.district]} Stockwerke`);
  if (key === 'hotel' && !['altstadt', 'donaulaende'].includes(p.district)) blocked.push('Hier übernachtet niemand freiwillig');
  const after = finished(p, key, floors, area, state);
  return { key, name: b.name, floors, minFloors: b.floors[0], maxFloors, area, cost, months: b.months + Math.max(0, floors - 6), blocked, valueNow: valueOf(state, p, { known: false }), valueAfter: valueOf(state, after), rentAfter: potentialRent(state, after), costsAfter: monthlyCosts(state, { ...after, occupied: after.units }) };
}

function finished(p, key, floors, area, state) {
  const b = BUILDINGS[key];
  const unit = { apartments: 62, office: 220, hotel: area }[b.type];
  return { ...p, type: b.type, label: b.name, style: b.style, floors, area, atticArea: 0, units: Math.max(1, Math.round(area / unit)), occupied: 0, condition: 99, energy: 0, protected: false, regulated: false, features: { lift: true, attic: false, solar: true }, defects: [], construction: null, works: null, rent: 0, mood: 75, lastWorks: {}, dontRenew: false, year: START_YEAR + Math.floor(state.month / 12), visualFresh: 1 };
}

export function startConstruction(state, p, key, floors) {
  if (p.owner !== 'player') return { ok: false, error: 'Das Grundstück gehört dir nicht.' };
  const q = buildQuote(state, p, key, floors);
  if (q.blocked.length) return { ok: false, error: q.blocked[0] };
  const deposit = Math.round(q.cost * 0.12);
  if (state.player.cash < deposit) return { ok: false, error: `Für den Baubeginn brauchst du ${eur(deposit)}.` };
  // Bewilligt für den Turm, gebaut wird die kleine Anlage? Der Rest geht an die Bank zurück
  const excess = excessBuildLoan(state, p, q.cost);
  if (state.player.cash < deposit + excess) return { ok: false, error: `Der Baukredit ist für ein größeres Projekt bewilligt. ${eur(excess)} davon müssten zurück an die Bank, und die liegen nicht am Konto.` };
  let rest = excess;
  for (const l of loanOf(state, p.id).filter((x) => x.purpose === 'build')) if (rest > 0) { const part = Math.min(rest, l.balance); repayLoan(state, l, part, { free: true }); rest -= part; }
  book(state, 'works', -deposit, p.id);
  p.basis += deposit; state.player.stats.invested += deposit;
  p.construction = { key, name: q.name, floors: q.floors, area: q.area, cost: q.cost, paid: deposit, monthsTotal: q.months, monthsDone: 0, delayed: 0 };
  p.floors = q.floors; p.style = BUILDINGS[key].style;
  return { ok: true, text: `Spatenstich! ${q.name}, ${q.floors} Stockwerke, ${q.months} Monate.${excess ? ` Der Baukredit war größer als das Projekt, ${eur(excess)} gehen an die Bank zurück.` : ''}` };
}

function stepConstruction(state, p, done) {
  const c = p.construction, player = p.owner === 'player';
  if (player) {
    const rate = Math.ceil((c.cost - c.paid) / Math.max(1, c.monthsTotal - c.monthsDone));
    if (rate > 0) { book(state, 'works', -rate, p.id); c.paid += rate; p.basis += rate; state.player.stats.invested += rate; }
    if (chance(state, state.player.team.builder ? 0.03 : 0.06) && c.delayed < 5) {
      const extra = Math.round(c.cost * range(state, 0.01, 0.035));
      c.cost += extra; c.monthsTotal++; c.delayed++;
      notify(state, 'bad', `Baustelle ${p.address}: ${pick(state, ['Fliegerbombe im Aushub', 'Lieferverzug beim Stahl', 'Nachbar beeinsprucht den Kran', 'Grundwasser in der Baugrube'])}. Ein Monat Verzug, ${eur(extra)} mehr.`, p.id);
    }
  }
  if (++c.monthsDone >= c.monthsTotal) {
    Object.assign(p, finished(p, c.key, c.floors, c.area, state));
    if (player) {
      for (const l of state.player.loans) if (l.propertyId === p.id) delete l.purpose; // Zweck erfüllt
      state.player.stats.built++;
      done.push({ propertyId: p.id, kind: 'construction' });
      notify(state, 'good', `Neubau fertig: ${p.address}`, p.id);
      addNews(state, [`${state.player.companyName} eröffnet ${c.name}`, `${c.floors} Stockwerke, ${p.units > 1 ? `${p.units} Einheiten` : 'eröffnet nächste Woche'}. Der Bezirk schaut hinauf.`, 'up'], p.district);
      state.player.reputation = clamp(state.player.reputation + 4, 0, 100);
    } else Object.assign(p, { occupied: Math.round(p.units * 0.6), rent: +(rentCeiling(state, p) * 0.95).toFixed(2) });
  }
}

export function demolishQuote(state, p) {
  const blocked = [];
  if (state.player.level < 4) blocked.push('Ab Stufe 4');
  if (p.type === 'plot') blocked.push('Hier steht nichts');
  if (p.type === 'condo' || p.type === 'shop') blocked.push('Dir gehört nur ein Teil des Hauses');
  if (p.protected) blocked.push('Denkmalschutz');
  if (p.occupied > 0) blocked.push('Es wohnen noch Mieter im Haus');
  if (p.works || p.construction) blocked.push('Es wird gebaut');
  if (p.sale) blocked.push('Objekt steht zum Verkauf');
  const plotValue = valueOf(state, { ...p, type: 'plot', construction: null });
  if (debtOn(state, p.id) > plotValue * 0.85) blocked.push('Die Bank gibt ihre Sicherheit nicht frei: zu viel Kredit auf dem Haus');
  return { cost: razeCost(state, p), blocked, plotValue };
}
export function demolish(state, p) {
  const q = demolishQuote(state, p);
  if (p.owner !== 'player') return { ok: false, error: 'Gehört dir nicht.' };
  if (q.blocked.length) return { ok: false, error: q.blocked[0] };
  if (state.player.cash < q.cost) return { ok: false, error: 'Für den Abriss fehlt dir das Geld.' };
  book(state, 'works', -q.cost, p.id); p.basis += q.cost;
  // Geschichten aus dem alten Haus enden mit dem Haus
  for (const key of ['active', 'queue']) state.events[key] = state.events[key].filter((e) => e.ctx?.propertyId !== p.id);
  Object.assign(p, { type: 'plot', label: null, style: 'plot', floors: 0, area: p.footprint, units: 1, occupied: 0, rent: 0, tenant: null, applicants: [], advertised: false, dontRenew: false, lastWorks: {}, condition: 0, energy: 3, defects: [], atticArea: 0, regulated: false, protected: false, features: { lift: false, attic: false, solar: false }, works: null });
  state.player.reputation = clamp(state.player.reputation - 6, 0, 100);
  return { ok: true, text: 'Der Bagger war da. Übrig ist Baugrund.' };
}

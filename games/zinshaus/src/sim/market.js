/** Markt: Konjunkturphasen, Zinsen, Bezirkspreise, Stadtprojekte, Inserate. */
import { PHASES, DISTRICTS, TYPES, MOTIVES, PROJECTS, DIFFICULTY } from './constants.js';
import { rand, range, int, pick, chance, gauss, weighted, clamp, lerp } from './rng.js';
import { valueOf } from './property.js';
import { addNews } from './news.js';
import { monthsDative } from './format.js';

export function createMarket(state, phase = 'stable') {
  const districts = {};
  for (const [key, d] of Object.entries(DISTRICTS)) districts[key] = { index: 1, rent: 1, base: 1, demand: d.demand, history: [1] };
  const ph = PHASES[phase];
  return {
    phase, phaseMonths: 0, phaseLength: int(state, ...ph.months), rate: ph.rate, inflation: ph.infl, cpi: 1, capIndex: 1, buildCost: 1, commercial: 1,
    sentiment: 0, districts, history: [{ m: 0, rate: ph.rate, inflation: ph.infl, index: 1 }],
    projects: Object.entries(PROJECTS).map(([id]) => ({ id, stage: 'idle', progress: 0, start: state.month + int(state, 5, 130), decide: 0, support: 0 })),
  };
}

export const marketIndex = (state) => {
  const d = Object.values(state.market.districts);
  return d.reduce((a, x) => a + x.index, 0) / d.length;
};

export function stepMarket(state) {
  const m = state.market;
  m.phaseMonths++;
  if (m.phaseMonths >= m.phaseLength) {
    const next = m.phase === 'cooling' && chance(state, 0.22) ? 'stable' : PHASES[m.phase].next;
    m.phase = next; m.phaseMonths = 0; m.phaseLength = int(state, ...PHASES[next].months);
    addNews(state, { boom: ['Immobilienmarkt läuft heiß', 'Makler berichten von Bieterrunden schon am ersten Besichtigungstag.', 'up'], cooling: ['Käufer werden wählerisch', 'Die Zentralbank hält die Zinsen hoch, erste Projekte werden verschoben.', 'down'], crisis: ['Der Markt bricht ein', 'Banken verlangen Nachschuss, Bauträger melden Insolvenz an.', 'down'], recovery: ['Erste Käufer kommen zurück', 'Die Zinsen sind gefallen, mutige Investoren greifen zu.', 'up'], stable: ['Markt findet sein Gleichgewicht', 'Preise steigen im Takt der Einkommen.', 'neutral'] }[next]);
  }
  const ph = PHASES[m.phase];
  m.rate = clamp(m.rate + (ph.rate - m.rate) * 0.085 + gauss(state) * 0.0009, 0.001, 0.075);
  m.inflation = clamp(m.inflation + (ph.infl - m.inflation) * 0.1 + gauss(state) * 0.0012, -0.004, 0.09);
  m.cpi *= 1 + m.inflation / 12;
  // Baukosten hängen je zur Hälfte an der Inflation und an dem, was Häuser gerade bringen (volle Auftragsbücher)
  m.buildCost = lerp(m.buildCost * (1 + m.inflation / 12), (m.cpi + marketIndex(state)) / 2 * (m.phase === 'boom' ? 1.1 : m.phase === 'crisis' ? 0.94 : 1), 0.06);
  // Gesetzliche Altbaumieten folgen der Inflation nur jährlich und gebremst
  if (state.month % 12 === 3) m.capIndex *= 1 + Math.min(0.03, m.inflation) + Math.max(0, m.inflation - 0.03) / 2;
  m.commercial = clamp(m.commercial + (ph.demand - m.commercial) * 0.12 + gauss(state) * 0.008, 0.6, 1.2);
  m.sentiment = clamp(m.sentiment + ((ph.growth > 0.004 ? 0.8 : ph.growth < -0.005 ? -0.9 : ph.growth < 0 ? -0.35 : 0.2) - m.sentiment) * 0.2, -1, 1);
  for (const [key, d] of Object.entries(m.districts)) {
    const def = DISTRICTS[key];
    d.base *= 1 + def.drift + m.inflation / 12;
    const revert = (d.base / d.index - 1) * 0.013;
    d.index = clamp(d.index * (1 + ph.growth + def.drift * 0.6 + revert + gauss(state) * 0.0045), 0.45, 9);
    const fair = Math.pow(d.base, 0.96) * Math.pow(d.index / d.base, 0.3) * (0.97 + 0.03 * ph.demand);
    d.rent = lerp(d.rent, fair, 0.05);
    d.demand = clamp(d.demand + (def.demand * ph.demand - d.demand) * 0.1 + gauss(state) * 0.012, 0.5, 1.6);
    d.history.push(+d.index.toFixed(4));
    if (d.history.length > 361) d.history.shift();
  }
  m.history.push({ m: state.month, rate: +m.rate.toFixed(4), inflation: +m.inflation.toFixed(4), index: +marketIndex(state).toFixed(4) });
  if (m.history.length > 361) m.history.shift();
  stepProjects(state);
}

function applyBoost(state, project, share) {
  const def = PROJECTS[project.id], m = state.market.districts;
  const hit = (key, boost) => { const f = 1 + boost * share; m[key].index *= f; m[key].base *= f; m[key].demand *= 1 + boost * share * 0.4; };
  hit(def.district, def.boost);
  for (const [key, b] of Object.entries(def.side)) hit(key, b);
}

/** Warum der Gemeinderat Nein sagt. Eine schlechte Nachricht weniger ist eine gute, und wer dafür oder dagegen geworben hat, wird erwähnt. */
function rejection(state, p, def) {
  const you = state.player.companyName, own = p.support < 0 ? 'against' : p.support > 0 ? 'for' : null;
  if (def.boost < 0) {
    const relief = `${DISTRICTS[def.district].name} und Umgebung bleiben davon verschont, die Preise atmen auf.`;
    return own === 'against' ? `Die Kampagne von ${you} hat gewirkt, die Bürgerinitiative feiert mit Freibier. ${relief}` : own === 'for' ? `Auch die Studie von ${you} hat niemanden überzeugt. ${relief}` : `Die Mehrheit im Gemeinderat will es nicht vor der Haustür haben. ${relief}`;
  }
  return own === 'against' ? `Die Mehrheit im Gemeinderat ist dagegen. ${you} war es schon vorher, und zwar laut.` : own === 'for' ? `Zu teuer, sagt die Mehrheit im Gemeinderat. Die Fürsprache von ${you} hat nicht gereicht.` : 'Die Mehrheit im Gemeinderat hält das Projekt für zu teuer.';
}

function stepProjects(state) {
  for (const p of state.market.projects) {
    const def = PROJECTS[p.id];
    if (p.stage === 'idle' && state.month >= p.start) {
      p.stage = 'rumor'; p.decide = state.month + int(state, 5, 9);
      addNews(state, [`Gerücht: ${def.name}?`, `Im Gemeinderat kursieren Pläne. Eine Entscheidung fällt in den nächsten Monaten.`, 'neutral'], def.district);
      applyBoost(state, p, 0.08);
    } else if (p.stage === 'rumor' && state.month >= p.decide) {
      const yes = chance(state, clamp(def.chance + p.support, 0.05, 0.97));
      if (yes) {
        p.stage = 'building'; p.progress = 0; applyBoost(state, p, 0.27);
        addNews(state, [`${def.name}: Gemeinderat sagt Ja`, `Baubeginn ist sofort, Fertigstellung in rund ${monthsDative(def.months)}.`, def.boost > 0 ? 'up' : 'down'], def.district);
      } else {
        p.stage = 'rejected'; applyBoost(state, p, -0.1);
        addNews(state, [`${def.name}: abgelehnt`, rejection(state, p, def), def.boost > 0 ? 'down' : 'up'], def.district);
      }
    } else if (p.stage === 'building') {
      p.progress = Math.min(1, p.progress + 1 / def.months);
      applyBoost(state, p, 0.5 / def.months);
      if (p.progress >= 1) {
        p.stage = 'done'; applyBoost(state, p, 0.15);
        addNews(state, [`${def.name} fertiggestellt`, `Wer ${DISTRICTS[def.district].in} wohnt, ${def.boost > 0 ? 'zeigt es jetzt Besuchern. Die Preise ziehen nach.' : 'hält jetzt öfter die Fenster zu. Die Preise geben nach.'}`, def.boost > 0 ? 'up' : 'down'], def.district);
      }
    }
  }
}

// ── Inserate ────────────────────────────────────────────────────────────────

const SELLERS = ['Familie Berger', 'Ernst Wagner', 'Maria Huemer', 'Karim Özdemir', 'Hedwig Pichler', 'Stefan Lang', 'Geschwister Moser', 'Aleksandra Novak', 'Dr. Paul Riegler', 'Lena Steiner', 'Johann Gruber', 'Elif Kaya', 'Rosa Winkler', 'Milan Jovanović', 'Birgit Haas', 'Konrad Egger', 'Theresa Aichinger', 'Viktor Szabó'];
const FIRMS = { flipper: ['Schnellhaus GmbH', 'FlipFit Immobilien', 'Raschke Invest', 'City Quick Deals'], developer: ['Bauträger Donauwohnen', 'Neuraum Projekt GmbH', 'Terra Alpin Bau'], bank: ['Marienbrucker Sparverein, Verwertung', 'Donau-Hypo, Abteilung Sicherheiten'] };

export function createListing(state, p, motive, months) {
  const def = MOTIVES[motive], diff = DIFFICULTY[state.difficulty];
  const fair = valueOf(state, p, { known: false }), truth = valueOf(state, p);
  const heat = clamp(0.35 + state.market.sentiment * 0.35 + (state.market.districts[p.district].demand - 1) * 0.6 + range(state, -0.25, 0.25), 0.02, 1);
  const ask = Math.round((fair * range(state, ...def.ask)) / 1000) * 1000;
  const reserve = Math.min(ask * 0.985, lerp(fair, truth, 0.25) * (range(state, ...def.reserve) + diff.reserve + state.market.sentiment * 0.025));
  return {
    id: `L${++state.serial}`, propertyId: p.id, motive, seller: FIRMS[motive] ? pick(state, FIRMS[motive]) : pick(state, SELLERS), portrait: Math.floor(rand(state) * 1e6),
    ask, firstAsk: ask, reserve, since: state.month, until: state.month + (months ?? int(state, 4, 9)), heat: +heat.toFixed(2), patience: int(state, ...def.patience),
    talk: null, private: motive === 'unwilling',
  };
}

/** [bequem finanzierbar, gerade noch in Reichweite] nach Eigenkapital des Spielers. */
const priceBand = (state) => {
  const worth = Math.max(60_000, state.player.history.at(-1)?.netWorth ?? state.player.cash), cash = Math.max(0, state.player.cash);
  return [clamp(cash * 2.6, worth * 0.55, worth * 1.6), worth * 4.5];
};

export function stepListings(state) {
  // Ablauf und Preissenkung
  state.listings = state.listings.filter((l) => {
    const p = state.properties[l.propertyId];
    if (state.month >= l.until || p.owner === 'player') return state.deals.some((d) => d.propertyId === l.propertyId);
    if (!l.private && state.month > l.since + 1 && chance(state, 0.22 - state.market.sentiment * 0.1)) {
      l.ask = Math.max(Math.round(l.ask * range(state, 0.94, 0.98) / 1000) * 1000, Math.round(l.reserve * 1.02 / 1000) * 1000);
      l.heat = +clamp(l.heat - 0.05, 0.02, 1).toFixed(2);
      if (l.talk && !l.talk.over) l.talk.ask = Math.max(Math.ceil(l.talk.reserve), Math.min(l.talk.ask, l.ask));
    }
    return true;
  });
  fillListings(state);
}

/** Hält den Markt gefüllt; immer mit einigen Objekten, die sich der Spieler gerade leisten kann. */
export function fillListings(state) {
  const broker = state.player.team.broker ? 3 : 0;
  const target = 11 + broker + (state.market.phase === 'crisis' ? 4 : state.market.phase === 'boom' ? -2 : 0);
  const taken = new Set([...[...state.listings, ...state.deals].map((x) => x.propertyId), ...state.auctions.filter((a) => a.status !== 'done').map((a) => a.propertyId)]);
  const pool = Object.values(state.properties).filter((p) => p.owner === 'private' && !p.construction && !p.works && !taken.has(p.id) && state.month - p.soldAt > 24);
  const [affordable, reach] = priceBand(state);
  let guard = 0;
  while (state.listings.length < target && pool.length && guard++ < 60) {
    const cheap = state.listings.filter((l) => l.ask < affordable && !l.closed).length;
    const wantCheap = cheap < 5;
    const candidates = pool.filter((p) => { const v = valueOf(state, p, { known: false }); return wantCheap ? v < affordable && v > affordable * 0.1 : (v < reach && v > affordable * 0.05) || rand(state) < 0.05; });
    const p = candidates.length ? pick(state, candidates) : pick(state, pool);
    pool.splice(pool.indexOf(p), 1);
    const crisis = state.market.phase === 'crisis' ? 2.4 : 1;
    const motive = weighted(state, Object.entries(MOTIVES).filter(([, d]) => d.weight).map(([k, d]) => [k, k === 'distress' || k === 'bank' ? d.weight * crisis : k === 'developer' && p.year < 1990 && p.type !== 'plot' ? 0.15 : k === 'sentimental' && (p.type === 'office' || p.type === 'hall') ? 0.1 : d.weight]));
    state.listings.push(createListing(state, p, motive));
  }
}

/** Grobe Prognose für die Marktanalyse. */
export function forecast(state) {
  const m = state.market, left = m.phaseLength - m.phaseMonths;
  return { phase: m.phase, next: PHASES[m.phase].next, months: Math.max(1, Math.round(left / 3) * 3), rateTarget: PHASES[left < 6 ? PHASES[m.phase].next : m.phase].rate };
}
export const typeLabel = (p) => TYPES[p.type].name;

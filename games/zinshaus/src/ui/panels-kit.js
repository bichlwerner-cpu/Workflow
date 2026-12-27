/** Werkzeug der Fenster links und rechts: Hausansicht, Preisskala, Abschnitte, Wortwahl und der „nächste sinnvolle Schritt“. */
import { h, s, icon, addIcons } from './dom.js';
import { button, segmented } from './components.js';
import { portrait, portraitFor } from './portrait.js';
import { sel } from '../sim/game.js';
import { BANKS, WORKS, TYPES } from '../sim/constants.js';
import { hash01 } from '../sim/rng.js';
import { num, dateLabel, monthsDative, eur, eurShort, eurSigned, pct } from '../sim/format.js';

export { eur, eurShort, eurSigned, rentM2, pct, pctSigned } from '../sim/format.js';

addIcons({
  pPin: 'M12 21s-6.500-6-6.500-11a6.500 6.500 0 0113 0c0 5-6.500 11-6.500 11zM12 12.500a2.500 2.500 0 100-5 2.500 2.500 0 000 5z',
  pFilter: 'M4 6h16M7 12h10M10 18h4', pShield: 'M12 3l7.500 3v5.500c0 4.500-3 7.500-7.500 9.500-4.500-2-7.500-5-7.500-9.500V6z',
  pLaw: 'M12 4v16M7 20h10M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z', pStep: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0012 3z',
  pOpen: 'M12 19a7 7 0 100-14 7 7 0 000 14z', pDoor: 'M6 21V4h12v17M4 21h16M14.500 12.500v.1',
});

/** Bezirke im Satz: „Zinshaus im Josefigrund“ */
export const IN_DISTRICT = { altstadt: 'in der Altstadt', josefigrund: 'im Josefigrund', bahnhof: 'im Bahnhofsviertel', neustift: 'in Neustift', donaulaende: 'an der Donaulände', suedfeld: 'im Südfeld', gewerbepark: 'im Gewerbepark Ost' };
export const heatWord = (x) => (x >= 0.75 ? 'großer Andrang' : x >= 0.5 ? 'viele Anfragen' : x >= 0.25 ? 'einige Anfragen' : 'kaum Anfragen');
export const moodWord = (x) => (x >= 75 ? 'zufrieden' : x >= 55 ? 'ganz zufrieden' : x >= 40 ? 'verstimmt' : 'verärgert');
export const demandWord = (x) => (x >= 1.2 ? 'sehr gefragt' : x >= 1.02 ? 'gefragt' : x >= 0.85 ? 'ausgeglichen' : x >= 0.7 ? 'schwach' : 'sehr schwach');
export const outsideWord = (c) => (c >= 66 ? 'gepflegt' : c >= 42 ? 'in Ordnung' : 'heruntergekommen');
export const moodTone = (x) => (x >= 60 ? 'good' : x < 40 ? 'bad' : '');
export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** Gerundeter Betrag für Fließtext: Schätzungen auf den Euro genau wirken falsch. */
export const about = (x) => { const a = Math.abs(x), step = a < 1000 ? 10 : a < 100_000 ? 100 : a < 1e6 ? 1000 : 10_000; return eur(Math.round(x / step) * step); };
export const sizeLabel = (p) => (p.type === 'plot' ? `${num(p.area)} m² Grund` : `${num(sel.totalArea(p))} m²`);
/** Ist das Objekt so, wie der Spieler es kennt: unentdeckte Mängel fehlen. Für alle Vorschauen verwenden. */
export const seen = (p) => ({ ...p, defects: p.defects.filter((d) => d.known) });

/** Eigene Wohnung, eigenes Haus oder Lokal, das leer steht und sofort vermietet werden könnte. idle: Es sucht auch niemand nach Mietern. */
export const lettable = (p) => p.owner === 'player' && p.type !== 'plot' && TYPES[p.type].single && !p.occupied && !p.works && !p.construction && !p.sale;
export const idle = (p) => lettable(p) && !p.advertised && !p.applicants.length;
/** Hat dieser Eigentümer hier schon bauen lassen? Vorarbeiten des Vorbesitzers zählen nicht. */
export const renovated = (p) => Object.values(p.lastWorks ?? {}).some((m) => m >= (p.purchase?.month ?? 0));
/** Ziele in der Reihenfolge, in der sie gerade Sinn haben. */
export const goalsNow = (state) => sel.currentGoals(state);

/** Warum eine Anmeldung zur Versteigerung gerade nicht geht oder nichts bringt (null: geht). */
export const auctionHurdle = (state, a) => (state.player.cash < a.vadium ? `Für das Vadium fehlen dir ${eur(a.vadium - state.player.cash)}.` : sel.auctionHurdle?.(state, a) ?? null);

// ── Geld: überall dieselben Wörter ──────────────────────────────────────────

/** Buchungsarten des Kontos (state.player.flow und year). */
export const FLOWS = { rent: 'Mieten', salary: 'Dein Gehalt', costs: 'Laufende Kosten', interest: 'Kreditzinsen', principal: 'Tilgung', team: 'Team', works: 'Baustellen', purchase: 'Käufe', acquire: 'Kaufnebenkosten', sale: 'Verkäufe', loan: 'Neue Kredite', event: 'Ereignisse und Prämien', fee: 'Gebühren', tax: 'Steuer', overdraft: 'Überziehungszinsen' };
/** Überschuss pro Monat: was regelmäßig bleibt. Baustellen gehen vorbei und stehen daneben. */
export function surplus(state) {
  const c = sel.cashflow(state), line = (name, x) => Math.abs(x) >= 0.5 && [name, eurSigned(x)];
  const lines = [line('Mieten', c.rent), line('Dein Gehalt', c.salary), line('Laufende Kosten', -c.costs), line('Kreditraten', -c.service), line('Team', -c.team), ['Überschuss', eurSigned(c.total), { sum: true, tone: c.total < 0 ? 'bad' : 'good' }]].filter(Boolean);
  return { total: c.total, sites: c.sites, lines, text: c.sites >= 0.5 ? `Dazu gehen derzeit ${eur(c.sites)} im Monat an deine Baustellen, bis sie fertig sind. Käufe, Steuern und Ereignisse kommen extra.` : 'Käufe, Steuern, Baustellen und Ereignisse kommen extra.' };
}

/** Offene Nachschussforderungen der Banken: [{ loanId, propertyId, bank, amount, month }], die früheste zuerst. */
export const callsOf = (state) => (sel.calls?.(state) ?? state.player.loans.filter((l) => l.call).map((l) => ({ loanId: l.id, propertyId: l.propertyId, bank: BANKS[l.bankId].short, amount: l.call.amount, month: l.call.due }))).filter((c) => c.amount >= 1).sort((a, b) => a.month - b.month);
/** „fällig im März 2028“; der Betrag wird mit dem Monatswechsel abgebucht. */
export const callText = (c) => `${c.bank} verlangt ${eur(c.amount)} Nachschuss, fällig im ${dateLabel(c.month)}.`;

// ── Bausteine ───────────────────────────────────────────────────────────────

export const section = (title, ...kids) => h('section.k-sec', h('h3', title), ...kids);
/** Schlüsselzahl: große Zahl, darunter was sie bedeutet. */
export const fact = (value, label, { tone, tip, sub } = {}) => h('div.k-fact', { tip }, h(`b${tone ? '.' + tone : ''}`, value), h('span', label), sub ? h('small', sub) : null);
export const facts = (...list) => h('div.k-facts', list);
export const tabs = (options, value, onpick, label) => { const el = segmented(options, value, onpick, label); el.classList.add('k-tabs'); return el; };
/** Schalter mit Erklärung, was er bewirkt. */
export const toggle = (label, on, onpick, hint) => h('button.k-toggle', { type: 'button', role: 'switch', 'aria-checked': String(!!on), onclick: () => onpick(!on) }, h('i'), h('span', h('b', label), hint ? h('small', hint) : null));
export const chip = (label, on, onpick, opts = {}) => h('button.k-chip', { type: 'button', 'aria-pressed': String(!!on), tip: opts.tip, onclick: () => onpick(!on) }, label);
/** Bild einer Person: gespeicherte Porträtnummer oder Name (für Konkurrenz, Banken, Team, Käufer). */
export const avatar = (who, size = 56, opts = {}) => h('span.k-avatar', { style: { width: `${size}px`, height: `${size}px` } }, typeof who === 'string' ? portraitFor(who, { size, ...opts }) : portrait(who, { size, ...opts }));

/** Auf- und zuklappbarer Teil; merkt sich den Zustand über das Neuzeichnen hinweg. */
const opened = new Set();
export function fold(key, title, right, content) {
  const box = h('div.k-fold');
  const draw = () => {
    const on = opened.has(key);
    box.replaceChildren(h('button.k-fold-btn', { type: 'button', 'aria-expanded': String(on), onclick: () => { on ? opened.delete(key) : opened.add(key); draw(); box.querySelector('button').focus({ preventScroll: true }); } }, icon(on ? 'down' : 'right'), h('span.grow', title), right != null ? h('b', right) : null), on ? h('div.k-fold-body', content()) : '');
  };
  draw();
  return box;
}

/** Hält den Tastaturfokus, wenn das Fenster nach einer Aktion neu gezeichnet wird. */
const label = (el) => el.getAttribute('aria-label') ?? el.textContent;
export function keepFocus(root) {
  const a = document.activeElement, old = a?.tagName === 'BUTTON' && a.closest('.panel');
  if (!old) return;
  const key = label(a), at = [...old.querySelectorAll('button')].filter((b) => label(b) === key).indexOf(a);
  queueMicrotask(() => {
    const now = root.closest('.panel');
    if (document.activeElement !== document.body || !now || now.classList.contains('left') !== old.classList.contains('left')) return;
    [...now.querySelectorAll('button')].filter((b) => label(b) === key)[at]?.focus({ preventScroll: true });
  });
}

// ── Preis und Schätzung ─────────────────────────────────────────────────────

/** Wie liegt ein Preis zur eigenen Schätzung? */
export function askInfo(ask, est) {
  const d = ask / est.mid - 1, tone = ask < est.low ? 'good' : ask > est.high ? 'bad' : '';
  return { d, tone, text: Math.abs(d) < 0.015 ? 'genau auf deiner Schätzung' : `${pct(Math.abs(d), 0)} ${d > 0 ? 'über' : 'unter'} deiner Schätzung`, short: Math.abs(d) < 0.015 ? 'wie geschätzt' : `${pct(Math.abs(d), 0)} ${d > 0 ? 'über' : 'unter'} Schätzung` };
}
/** Skala: blaues Band = Schätzspanne, Marke = verlangter Preis. mini zeichnet nur Band und Marke. */
export function priceScale(est, ask, { mini = false, askLabel = 'verlangt' } = {}) {
  const lo = Math.min(est.low, ask ?? est.low), hi = Math.max(est.high, ask ?? est.high), pad = (hi - lo) * (mini ? 0.12 : 0.16) || 1;
  const at = (v) => ((v - lo + pad) / (hi - lo + 2 * pad)) * 100, tone = ask ? askInfo(ask, est).tone : '';
  const band = h('i.band', { style: { left: `${at(est.low)}%`, width: `${at(est.high) - at(est.low)}%` } }), pin = ask ? h(`i.pin${tone ? '.' + tone : ''}`, { style: { left: `${at(ask)}%` } }) : null;
  if (mini) return h('span.k-scale.mini', { 'aria-hidden': 'true' }, band, pin);
  const x = at(ask ?? lo), left = at(est.low), right = at(est.high), edge = left < 50 ? { left: `${left}%` } : { right: `${100 - right}%` };
  return h('div.k-scale', { role: 'img', 'aria-label': `Schätzung ${eur(est.low)} bis ${eur(est.high)}${ask ? `, ${askLabel} ${eur(ask)}` : ''}` },
    ask ? h('span.above', { style: x > 60 ? { right: `${100 - x}%`, transform: 'translateX(12px)' } : { left: `${x}%`, transform: 'translateX(-12px)' } }, h('b', eur(ask)), ` ${askLabel}`) : null,
    h('div.track', band, h('i.mid', { style: { left: `${at(est.mid)}%` } }), pin),
    h('div.below', right - left < 45 ? h('span', { style: edge }, `${eurShort(est.low)} bis ${eurShort(est.high)}`) : [h('span', { style: { left: `${left}%` } }, eurShort(est.low)), h('span', { style: { right: `${100 - right}%` } }, eurShort(est.high))]));
}
/** Übliche Laufzeit neuer Kredite in Jahren, überall dieselbe Vorgabe. */
export const LOAN_YEARS = 25;
const usualYears = (o) => Math.min(o.years[1], Math.max(o.years[0], LOAN_YEARS));
/** Günstigster Kredit, mit dem dieses Objekt zu diesem Preis finanzierbar ist, samt Folgen pro Monat. */
export function purchasePlan(state, p, price, source) {
  const deal = { propertyId: p.id, price, source }, plain = sel.dealQuote(state, deal), full = { ...p, occupied: p.units };
  const offer = plain.offers.filter((o) => o.approved && o.bankId !== 'blitz').sort((a, b) => b.max - a.max)[0] ?? null;
  const loan = offer ? Math.min(offer.max, price) : 0, q = loan ? sel.dealQuote(state, deal, loan) : plain;
  const payment = !loan ? 0 : offer.kind === 'bullet' ? (loan * offer.rateVar) / 12 : sel.annuity(loan, offer.rateVar, usualYears(offer) * 12);
  const rented = p.type === 'plot' ? 0 : p.occupied ? sel.monthlyRent(state, p) : sel.potentialRent(state, p), costs = sel.monthlyCosts(state, TYPES[p.type].single ? full : p);
  return { ...q, offer, loan, payment, rent: rented, runningCosts: costs, monthly: rented - costs - payment, netYield: ((rented - costs) * 12) / (price + q.costSum), short: q.equity - state.player.cash };
}

// ── Sanieren und Vermieten: was bringt es? ──────────────────────────────────

/** Lohnende Arbeiten, beste zuerst. gain = Wertzuwachs minus Kosten (nach Förderung). */
export function potentials(state, p) {
  if (p.type === 'plot' || p.construction) return [];
  const view = seen(p);
  return Object.keys(WORKS).map((kind) => { const q = sel.worksQuote(state, view, kind); return { ...q, up: q.valueAfter - q.valueNow, more: q.rentAfter - q.rentNow, gain: q.valueAfter - q.valueNow - q.net }; })
    .filter((q) => !q.blocked.filter((b) => b !== 'Objekt ist vermietet').length && (q.gain > 0 || q.more > 1)).sort((a, b) => b.gain + b.more * 60 - (a.gain + a.more * 60));
}
/** Vermietungschance beim gewählten Mietniveau. over = Forderung über dem Markt. */
export const letting = sel.letting;
/** Miete, die heute wirklich hereinkommt: Während Bauarbeiten im bewohnten Haus mindern die Mieter. */
export const rentCut = sel.rentCut;
export const rentIn = (state, p) => sel.monthlyRent(state, p) * (1 - rentCut(p));
/** Konkurrent, der erkennbar um dieses Inserat mitbietet. */
export const contender = (state, l) => (l.rival && (l.rival.seen || l.talk || state.watch.includes(l.propertyId)) ? l.rival : null);

/** Was ist bei diesem Objekt als Nächstes dran? → { tone, text, action, run } ; urgent = zählt als Warnung in Listen. */
export function nextStep(app, p) {
  const st = app.state, single = TYPES[p.type].single, scene = (name, extra) => () => app.openScene(name, { propertyId: p.id, ...extra });
  const known = p.defects.filter((d) => d.known), job = p.works ?? p.construction, best = potentials(st, p).filter((q) => q.gain > q.net * 0.08 && !q.blocked.length && st.player.cash > q.net * 1.5)[0];
  const call = callsOf(st).find((c) => c.propertyId === p.id);
  if (call) return { urgent: true, icon: 'warn', text: `${callText(call)} ${st.player.cash < call.amount ? `Am Konto fehlen dafür ${eur(call.amount - st.player.cash)}. Verkauf etwas oder schuld woanders um.` : 'Tilgst du vorher, ist sie erledigt.'}`, action: 'Kredit ansehen', run: scene('loan', { mode: 'repay' }) };
  if (p.sale?.offers.length) return { urgent: true, icon: 'coin', text: `${plural(p.sale.offers.length, 'Kaufangebot liegt', 'Kaufangebote liegen')} am Tisch, das beste über ${about(Math.max(...p.sale.offers.map((o) => o.price)))}.`, action: 'Angebote ansehen', run: scene('sell') };
  if (p.applicants.length) return { urgent: true, icon: 'people', text: `${plural(p.applicants.length, 'Bewerbung wartet', 'Bewerbungen warten')} auf dich.`, action: 'Bewerbungen ansehen', run: scene('applicants') };
  if (job) { const left = Math.max(1, job.monthsTotal - job.monthsDone); return { icon: 'crane', text: `${job.name}: fertig in rund ${monthsDative(left)}. Bis dahin sind noch ${about(job.cost - job.paid)} fällig.` }; }
  if (p.sale) return { icon: 'info', text: `Um ${about(p.sale.ask)} inseriert. Noch hat niemand geboten.`, action: 'Preis anpassen', run: scene('sell') };
  if (p.type === 'plot') return st.player.level < 4 ? { icon: 'info', text: `Bauen darfst du ab Stufe 4. Bis dahin kostet der Grund ${about(sel.monthlyCosts(st, p))} im Monat.` } : { urgent: true, icon: 'crane', text: 'Hier könnte etwas stehen. Leerer Grund bringt keine Miete.', action: 'Neubau planen', run: scene('build') };
  if ((p.tenant?.arrears ?? 0) >= 2) return { urgent: true, icon: 'warn', text: `${p.tenant.name} ist ${p.tenant.arrears} Monatsmieten im Rückstand.`, action: 'Optionen zeigen', tab: 'tenants' };
  if (single && !p.occupied) {
    const fix = best && p.condition < 62 && !renovated(p); // ein Bad reißt niemand heraus, während jemand drin wohnt
    if (!p.advertised) return { urgent: true, icon: 'key', text: `Steht leer und kostet ${about(sel.monthlyCosts(st, p))} im Monat. Miete wären rund ${about(sel.askingRent(st, p) * p.area)}.${fix ? ` Wer vorher herrichten will, muss es jetzt tun: ${best.name} kostet ${about(best.net)} und hebt den Wert um ${about(best.up)}.` : ''}`, action: 'Mieter suchen', run: () => app.act('advertise', { propertyId: p.id }), other: fix ? 'Vorher sanieren' : null, otherRun: fix ? scene('works', { kind: best.kind }) : null };
    return { icon: 'key', text: letting(st, p).over > 0.02 ? 'Inseriert, aber noch keine Bewerbung. Eine niedrigere Miete bringt mehr Anfragen.' : 'Inseriert. Die nächsten Bewerbungen kommen zum Monatswechsel.', action: 'Miete anpassen', tab: 'tenants' };
  }
  if (known.length) return { urgent: true, icon: 'wrench', text: `${plural(known.length, 'offener Mangel drückt', 'offene Mängel drücken')} Zustand und Stimmung: ${known.map((d) => sel.defectName(d)).join(', ')}.`, action: 'Mängel beheben', run: scene('works', { kind: 'defects' }) };
  if (!single && p.dontRenew) return { icon: 'info', text: p.occupied ? `Das Haus läuft leer: noch ${p.occupied} von ${p.units} Einheiten bewohnt.` : 'Das Haus ist leer und bleibt es, bis du wieder vermietest.', action: 'Wieder vermieten', run: () => app.act('setDontRenew', { propertyId: p.id, on: false }) };
  const steep = !single && letting(st, p).over > 0.02;
  if (!single && sel.vacancy(p) > 0.2) return { urgent: true, icon: 'pDoor', text: `${p.units - p.occupied} von ${p.units} Einheiten stehen leer. ${steep ? 'Eine niedrigere Miete füllt schneller.' : p.condition < 50 ? 'Der Zustand schreckt ab.' : 'Sie füllen sich nach und nach.'}`, action: p.condition < 50 && !steep ? 'Sanierung planen' : 'Miete anpassen', ...(p.condition < 50 && !steep ? { run: scene('works') } : { tab: 'tenants' }) };
  if (p.tenant && !p.dontRenew && p.tenant.until - st.month <= 12 && p.rent < sel.askingRent(st, p) * 0.85) return { icon: 'calendar', text: `Der Vertrag endet im ${dateLabel(p.tenant.until)}. Neu vermietet wären ${about((sel.askingRent(st, p) - p.rent) * p.area)} mehr im Monat drin.`, action: 'Vertrag ansehen', tab: 'tenants' };
  if (p.mood < 40 && p.occupied) return { urgent: true, icon: 'warn', text: 'Die Stimmung im Haus ist schlecht. Verärgerte Mieter ziehen aus.', action: 'Instandhaltung erhöhen', tab: 'tenants' };
  if (best && !best.blocked.length) return { icon: WORKS[best.kind].icon, text: `${best.name} kostet ${about(best.net)}${best.subsidy ? ' nach Förderung' : ''}, hebt den Wert um ${about(best.up)}${best.more > 1 ? ` und die mögliche Miete um ${about(best.more)}` : ''}.`, action: 'Sanierung planen', run: scene('works', { kind: best.kind }) };
  return { icon: 'check', text: 'Hier läuft alles. Im Moment ist nichts zu tun.' };
}

// ── Hausansicht ─────────────────────────────────────────────────────────────

const FORMS = {
  baroque: { w: 104, cols: 6, roof: 'mansard', row: true }, gruenderzeit: { w: 100, cols: 5, roof: 'cornice', row: true }, jugendstil: { w: 88, cols: 4, roof: 'curve', row: true }, postwar: { w: 108, cols: 6, roof: 'low', row: true },
  modern: { w: 96, cols: 6, roof: 'flat' }, loft: { w: 108, cols: 4, roof: 'saw' }, office: { w: 74, cols: 6, roof: 'flat' }, slab: { w: 126, cols: 10, roof: 'flat' }, tower: { w: 50, cols: 5, roof: 'flat' }, villa: { w: 74, cols: 3, roof: 'hip' }, modernvilla: { w: 88, cols: 3, roof: 'flat' }, hall: { w: 144, cols: 3, roof: 'flat' }, plot: { w: 100, cols: 0, roof: 'none' },
};
/**
 * Strichzeichnung der Straßenseite im Schilderblau. Volle Fenster = vermietet, leere = frei, gelb = diese Wohnung oder dieses Lokal.
 * showUse: false, solange die Belegung nicht bekannt ist.
 */
export function facade(p, { showUse = true, width = 176, height = 118 } = {}) {
  const f = FORMS[p.style] ?? FORMS.modern, job = p.construction, floors = Math.max(1, p.floors || 4), base = height - 12, fh = Math.min(p.style === 'hall' ? 34 : floors < 3 ? 23 : 16.5, (base - 24) / floors), w = f.w, x0 = (width - w) / 2, top = base - floors * fh;
  const svg = s('svg', { viewBox: `0 0 ${width} ${height}`, width, height, class: 'k-facade', 'aria-hidden': 'true' }), put = (tag, cls, a) => { const el = s(tag, { class: cls, ...a }); svg.append(el); return el; };
  const rect = (cls, x, y, rw, rh, rx) => put('rect', cls, { x: x.toFixed(1), y: y.toFixed(1), width: Math.max(0.5, rw).toFixed(1), height: Math.max(0.5, rh).toFixed(1), rx }), path = (cls, d) => put('path', cls, { d });
  const tree = (x, r) => { path('soft', `M${x} ${base}V${base - r * 1.4}`); put('circle', 'soft', { cx: x, cy: base - r * 2, r }); };
  if (f.row) for (const [x, rw, k] of [[-20, x0 + 19, 0.86], [x0 + w + 1, width, 1.1]]) { const y = base - Math.max(2, Math.round(floors * k)) * fh; rect('soft', x, y, rw, base - y); path('soft', `M${x} ${y - 5}h${rw}`); }
  else { tree(x0 - 16, 8); tree(x0 + w + 15, 10); if (x0 > 40) tree(x0 - 36, 6); }
  path('ground', `M0 ${base}H${width}`);
  if (p.type === 'plot' && !job) {
    path('dash', `M${x0} ${base}V${base - 62}h${w}V${base}`);
    for (let x = x0 - 8; x <= x0 + w + 8; x += 9) path('line', `M${x} ${base}v-11`); path('line', `M${x0 - 10} ${base - 8}h${w + 20}`);
    return svg;
  }
  const built = job ? Math.floor((job.monthsDone / job.monthsTotal) * floors) : floors, wallTop = base - built * fh;
  if (job) { path('dash', `M${x0} ${base}V${top}h${w}V${base}`); const cx = x0 + w + 12; path('line', `M${cx} ${base}V10M${cx - 62} 14H${cx + 20}M${cx} 6l-34 8M${cx} 6l18 8M${cx - 46} 14v16`); }
  if (built) rect('wall', x0, wallTop, w, base - wallTop);
  if (!job) {
    if (f.roof === 'mansard') { path('wall', `M${x0 - 2} ${top}l7 -15h${w - 10}l7 15z`); for (const k of [0.25, 0.5, 0.75]) rect(p.atticArea ? 'on' : 'win', x0 + w * k - 3.5, top - 11, 7, 7); }
    else if (f.roof === 'cornice') { rect('wall', x0 - 3, top - 3, w + 6, 4); path('wall', `M${x0} ${top - 3}l9 -10h${w - 18}l9 10z`); }
    else if (f.roof === 'curve') path('wall', `M${x0} ${top}c6 -2 14 -3 20 -5c10 -4 12 -12 ${w / 2 - 20} -12c12 0 14 8 24 12c6 2 14 3 ${w / 2 - 24} 5z`);
    else if (f.roof === 'low') path('wall', `M${x0 - 2} ${top}l12 -9h${w - 20}l12 9z`);
    else if (f.roof === 'hip') { path('wall', `M${x0 - 5} ${top}l17 -20h${w - 24}l17 20z`); rect('wall', x0 + w - 24, top - 24, 6, 11); }
    else if (f.roof === 'saw') path('wall', `M${x0} ${top}` + `v-9l${w / 4} 9`.repeat(4) + 'z');
    else rect('wall', x0 + w * 0.62, top - 7, w * 0.2, 7);
    if (p.atticArea && f.roof !== 'mansard') for (const k of [0.3, 0.5, 0.7]) rect('on', x0 + w * k - 3, top - 9, 6, 5);
    if (p.features.solar) for (const k of [0.12, 0.26, 0.4]) path('sun', `M${x0 + w * k} ${top - 1}l4 -7h8l-4 7z`);
  }
  if (p.style === 'hall') { for (let c = 0; c < 3; c++) rect(!showUse ? 'win' : p.occupied ? 'on' : 'win', x0 + 12 + c * 44, base - 24, 30, 24); return svg; }
  const cw = w / f.cols, ww = cw * 0.5, wh = fh * 0.56, n = built * f.cols, share = p.units ? p.occupied / p.units : 0, single = TYPES[p.type]?.single, unit = p.type === 'condo' || p.type === 'shop';
  const order = single ? null : [...Array(n).keys()].sort((a, b) => hash01(p.id, a) - hash01(p.id, b)), lit = new Set(order?.slice(0, Math.round(n * share))), col0 = p.type === 'condo' ? Math.floor(hash01(p.id, 3) * (f.cols - 1)) : 0;
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / f.cols), c = i % f.cols, x = x0 + c * cw + (cw - ww) / 2, y = base - (row + 1) * fh + (fh - wh) * 0.45, ground = row === 0 && fh > 8 && f.roof !== 'flat';
    if (ground && p.type === 'shop') { rect(c === Math.floor(f.cols / 2) ? 'win' : 'own', x - ww * 0.3, y, ww * 1.6, fh - (y - base + fh)); continue; }
    if (ground && c === Math.floor(f.cols / 2)) { rect('door', x, y, ww, base - y); continue; }
    rect(unit ? (p.type === 'condo' && row === p.floor && (c === col0 || c === col0 + 1) ? 'own' : 'pale') : !showUse || job ? 'pale' : (single ? p.occupied : lit.has(i)) ? 'on' : 'win', x, y, ww, wh);
  }
  if (p.style === 'gruenderzeit' || p.style === 'baroque') path('line', `M${x0} ${base - fh}h${w}`);
  if (p.works) for (let x = x0 - 5; x <= x0 + w + 5; x += (w + 10) / 5) path('scaffold', `M${x.toFixed(1)} ${base}V${top - 5}`);
  if (p.works) for (let k = 0; k <= floors; k++) path('scaffold', `M${x0 - 5} ${(base - k * fh - 1).toFixed(1)}h${w + 10}`);
  return svg;
}
export const stepBanner = (step, onTab) => h(`div.k-step${step.urgent ? '.urgent' : ''}`, icon(step.icon), h('p', h('b', step.action ? 'Nächster Schritt: ' : 'Stand der Dinge: '), step.text), step.action ? h('div.row.wrap', button(step.action, step.run ?? (() => onTab(step.tab)), { small: true, kind: step.urgent ? null : 'quiet' }), step.other ? button(step.other, step.otherRun, { small: true, kind: 'quiet' }) : null) : null);

/** Gemeinsame Teile der Geschäfts-Szenen: Kopf, Betragsfeld, Bankenvergleich, Kreditregler, Begriffe, Stempel. */
import { h, icon, addIcons } from './dom.js';
import { sign, iconButton, button, segmented, slider } from './components.js';
import { BANKS, BUY_COSTS, LOAN_FEE, SELL_FEE, TAX_RATE } from '../sim/constants.js';
import { conditionWord, energyLabel, styleName, typeName } from '../sim/property.js';
import { annuity } from '../sim/bank.js';
import { eur, num, pct, monthName, yearOf } from '../sim/format.js';
import { LOAN_YEARS } from './panels-kit.js';
export { monthsDative } from '../sim/format.js';

addIcons({
  handshake: 'M2.500 8l3.500-2 5 1.500M21.500 8L18 6l-5 1-4.500 4c1 1.500 2.500 1.500 4 .5l1.500-1 5 4.500M6 6v9M18 6v8M6 14l5 5c1 .8 2 .5 2.500-.3M13.500 18.700c1 .6 2 .3 2.500-.7M16 17.500c1.200.5 2.300-.2 2.500-1.500',
  cup: 'M5 9h11v5.500a4.500 4.500 0 01-4.500 4.500h-2A4.500 4.500 0 015 14.500zM16 10.500h1.500a2.500 2.500 0 010 5H16M3.500 21.500h14M8.500 6c-.8-1 .8-2 0-3M12.500 6c-.8-1 .8-2 0-3',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.500 2', wallet: 'M4 7h14a2 2 0 012 2v9a2 2 0 01-2 2H6a2 2 0 01-2-2zM4 7a2 2 0 012-2h10v2M20 11.500h-4a2 2 0 000 4h4',
  paddle: 'M7 3h10v11H7zM12 14v7.500M10.500 21.500h3', scale: 'M12 4v16M7 20h10M5 7h14M5 7l-2.500 6h5zM19 7l-2.500 6h5z', swap: 'M4 9h15l-4-4M20 15H5l4 4',
});

// ── Begriffe ────────────────────────────────────────────────────────────────

const rateOf = (key) => pct(BUY_COSTS.find((c) => c.key === key).rate);
export const TERMS = {
  grest: `${rateOf('grest')} vom Kaufpreis ans Finanzamt, bei jedem Kauf in Österreich.`,
  grundbuch: `${rateOf('grundbuch')} Gerichtsgebühr. Erst mit der Eintragung im Grundbuch gehört dir das Objekt.`,
  vertrag: `${rateOf('vertrag')} für Notar oder Rechtsanwältin: Vertrag aufsetzen und das Geld treuhändig verwahren.`,
  makler: `${rateOf('makler')} samt Umsatzsteuer. Entfällt bei Direktkauf, bei Versteigerungen und mit eigenem Hausmakler.`,
  loanFee: `${pct(LOAN_FEE)} der Kreditsumme: Die Bank trägt ihr Pfandrecht ins Grundbuch ein und verrechnet die Bearbeitung.`,
  sellFee: `${pct(SELL_FEE)} vom Verkaufspreis. Mit eigenem Hausmakler nur 0,8 %.`,
  vadium: 'Sicherheit, die du vor der Versteigerung beim Gericht hinterlegst. Wer den Zuschlag bekommt, dem wird sie angerechnet. Alle anderen bekommen sie zurück.',
  credit: 'Bonität: Wie sehr dir Banken vertrauen, von 0 bis 100. Sie steigt mit pünktlichen Raten und einem Polster am Konto.',
  ltv: 'Beleihung: Schulden im Verhältnis zum Wert des Objekts. Unter 60 % schlafen Banken ruhig, über 80 % werden sie nervös.',
  energy: 'Energieklasse A ist sparsam, G ein Loch in der Wand. Eine bessere Klasse hebt Miete und Wert.',
  richtwert: 'Im Altbau (vor 1945) deckelt das Mietrecht die Miete. Die Grenze hängt von Lage und Ausstattung ab, vereinfacht nach dem Richtwertsystem.',
  schaetz: 'Schätzwert des gerichtlichen Gutachters. Mängel, die er nicht gefunden hat, stehen nicht drin.',
  tax: `${pct(TAX_RATE, 0)} Steuer auf den Jahresgewinn deiner GmbH. Verluste und Sanierungen drücken sie.`,
  bullet: 'Endfällig: Du zahlst monatlich nur Zinsen. Am Schluss ist die ganze Kreditsumme auf einmal fällig.',
};

// ── Kopf und Rahmen ─────────────────────────────────────────────────────────

export const facts = (p) => (p.type === 'plot' ? `Baugrund, ${num(p.area)} m²` : `${typeName(p)}, ${num(p.area)} m², ${styleName(p)}${p.year ? ` von ${p.year}` : ''}`);
/** Zustand nur so genau, wie ihn der Spieler kennt. */
export const conditionText = (p) => (p.type === 'plot' ? 'unbebaut' : p.owner === 'player' || p.inspected === 2 ? `${conditionWord(p.condition)} (${Math.round(p.condition)} von 100), Energieklasse ${energyLabel(p)}` : p.inspected ? `${conditionWord(p.condition)}, Energieklasse ${energyLabel(p)}` : 'nur von außen gesehen');
/** Bank samt Vorwort im richtigen Fall: at „beim Sparverein“, from „vom Sparverein“, acc „den Sparverein“. full: voller Name. */
const BANK_WORDS = { sparverein: { at: 'beim', from: 'vom', acc: 'den' }, hypo: { at: 'bei der', from: 'von der', acc: 'die' }, adler: { at: 'bei der', from: 'von der', acc: 'die' }, blitz: { at: 'bei', from: 'von', acc: '' } };
export function bankCase(id, word, full = false) {
  const b = BANKS[id], bare = id === 'adler' && !full; // „Adler & Söhne“ allein braucht keinen Artikel
  return `${bare ? { at: 'bei', from: 'von', acc: '' }[word] : BANK_WORDS[id][word]} ${full ? b.name : b.short}`.trim();
}
export const until = (month) => `Ende ${monthName(month)} ${yearOf(month)}`;

/** Kopfzeile: Titel links, darunter Schild und Eckdaten; rechts Schließen. */
export function head(title, p, onclose, extra) {
  return h('header.deal-head', h('div.grow', h('h2', title), h('div.deal-head-line', p ? sign(p.address, true) : null, extra ?? (p ? h('span.muted', facts(p)) : null))), onclose ? iconButton('close', 'Schließen', onclose) : null);
}
/** Ansicht, wenn die Grundlage der Szene inzwischen weggefallen ist. */
export function gone(root, close, title, text) {
  root.classList.add('deal', 'deal-gone');
  root.append(head(title, null, null), h('p', text), h('footer', button('Zurück zur Stadt', () => close(null))));
}
/** Baut Kinder neu und stellt den Tastaturfokus über data-k wieder her. */
export function redraw(box, ...children) {
  const key = box.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  box.replaceChildren(...children.flat().filter(Boolean));
  if (key) box.querySelector(`[data-k="${key}"]`)?.focus({ preventScroll: true });
  return box;
}
export const keyed = (el, k) => { el.dataset.k = k; return el; };

/** Dauerhafter Knopf, dessen Text und Sperre sich ändern, ohne den Fokus zu verlieren. Schützt vor Doppelklick und vor Klicks auf gerade geänderte Beträge. */
export function liveButton(onclick, { kind, small, wide, icon: ic, guard = 0, autofocus } = {}) {
  let state = {}, changed = 0, last = -1e9;
  const el = h(`button.btn${kind ? `.${kind}` : ''}${small ? '.small' : ''}${wide ? '.wide' : ''}`, { type: 'button', autofocus, onclick: () => {
    const now = performance.now();
    if (state.blocked || now - last < 180 || now - changed < guard) return;
    last = now; onclick();
  } });
  /** reason sperrt und erklärt per Sprechblase; blocked sperrt stumm, wenn der Grund schon daneben steht. */
  el.set = ({ label, reason = null, blocked: mute = false, tip = null, sub = null }) => {
    const blocked = mute || !!reason;
    if (label !== state.label) changed = performance.now();
    state = { label, blocked };
    el.replaceChildren(...[ic ? icon(ic) : null, sub ? h('span.deal-btn-2', h('span', label), h('small', sub)) : label].filter(Boolean));
    if (blocked) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
    const text = reason || tip; if (text) el.dataset.tip = text; else delete el.dataset.tip;
    return el;
  };
  return el;
}

// ── Betragsfeld und Regler ──────────────────────────────────────────────────

const parse = (t) => Number(String(t).replace(/[^\d]/g, '')) || 0;
/** Texteingabe für Euro-Beträge mit Tausenderpunkten. Pfeiltasten ändern um step, Enter bestätigt. */
export function moneyField({ value, min = 0, max = Infinity, step = 1000, label, oninput, onenter, big }) {
  const el = h('input', { type: 'text', inputMode: 'numeric', 'aria-label': label, autocomplete: 'off', value: num(value) });
  const range = { min, max };
  const commit = (v) => { const x = Math.round(Math.min(range.max, Math.max(range.min, v))); el.value = num(x); oninput(x); return x; };
  el.addEventListener('input', () => { const v = parse(el.value); if (v >= range.min && v <= range.max) oninput(v); });
  el.addEventListener('blur', () => commit(parse(el.value)));
  el.addEventListener('focus', () => el.select());
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); commit(parse(el.value) + (e.key === 'ArrowUp' ? step : -step)); }
    // Außerhalb der Grenzen richtet Enter nur den Betrag, abgeschickt wird erst beim nächsten Mal
    if (e.key === 'Enter') { e.preventDefault(); const typed = parse(el.value); if (commit(typed) === typed) onenter?.(); }
  });
  const box = h(`label.deal-money${big ? '.big' : ''}`, h('span', '€'), el);
  box.set = (v) => { if (document.activeElement !== el || parse(el.value) !== Math.round(v)) el.value = num(v); };
  box.limit = (a, b) => { range.min = a; range.max = b; };
  box.input = el;
  return box;
}
/** Beschrifteter Regler mit Wert rechts. */
export function field(label, valueEl, control, tip) {
  return h('div.deal-field', h('div.deal-field-top', h('span', { tip, class: tip ? 'deal-term' : '' }, label), valueEl), control);
}
export const niceStep = (x) => (x < 60_000 ? 500 : x < 250_000 ? 1000 : x < 800_000 ? 2500 : x < 2_500_000 ? 10_000 : 25_000);
export const snap = (x, step) => Math.round(x / step) * step;

// ── Zahlen mit Bedeutung ────────────────────────────────────────────────────

/** Kennzahl: Beschriftung, Wert, Erläuterung. tone färbt nur den Wert. */
export const figure = (label, value, sub, { tone, tip, big } = {}) => h(`div.deal-figure${big ? '.big' : ''}`, h('span', { tip, class: tip ? 'deal-term' : '' }, label), h(`b${tone ? `.${tone}` : ''}`, value), sub ? h('small', sub) : null);
/** Zeilen mit erklärten Begriffen. */
export const lines = (list) => h('dl.rows.deal-rows', list.filter(Boolean).map(([k, v, o = {}]) => h(`div${o.sum ? '.sum' : ''}`, h('dt', { tip: o.tip, class: o.tip ? 'deal-term' : '' }, k), h(`dd${o.tone ? `.${o.tone}` : ''}`, v))));
export const stamp = (text, tone = '') => h(`div.deal-stamp${tone ? `.${tone}` : ''}`, { 'aria-hidden': 'true' }, h('span', text));

/** Überschlag vor dem Kauf: Gesamtkosten und kleinstes Eigengeld über alle Banken, die mitgehen. */
export function outlook(app, deal) {
  const { state, sel } = app, base = sel.dealQuote(state, deal);
  let best = { equity: base.equity, bank: null };
  for (const o of base.offers.filter((x) => x.approved)) {
    const amount = Math.min(o.max, deal.price), equity = base.equity - amount * (1 - LOAN_FEE);
    if (o.bankId === 'blitz' && best.bank) continue;
    if (equity < best.equity) best = { equity, bank: BANKS[o.bankId], bankId: o.bankId, amount };
  }
  return { ...base, equityMin: Math.max(0, Math.round(best.equity)), bank: best.bank, bankId: best.bankId, short: Math.max(0, Math.round(best.equity - state.player.cash)) };
}

/** Was andere laufende Baustellen in den nächsten Monaten noch vom Konto holen (cashflow kennt nur Miete, Kosten, Raten und Team). */
export const sitesDue = (sel, state, months) => sel.playerProperties(state).reduce((a, p) => { const w = p.works ?? p.construction; return a + (w ? (w.cost - w.paid) * Math.min(1, months / Math.max(1, w.monthsTotal - w.monthsDone)) : 0); }, 0);

// ── Kredit wählen (Kauf, Aufstockung, Bau) ──────────────────────────────────

/** Rate pro Monat für Angebot, Betrag, Zinsart und Laufzeit. */
export function loanTerms(offer, { amount, rateKind, years }, shock = 0) {
  const rate = (rateKind === 'fix' ? offer.rateFix : offer.rateVar) + (rateKind === 'fix' ? 0 : shock), months = Math.round(years * 12);
  const payment = !amount ? 0 : offer.kind === 'bullet' ? (amount * rate) / 12 : annuity(amount, rate, months);
  return { rate, months, payment, interest: (amount * rate) / 12, bullet: offer.kind === 'bullet' };
}
export const clampYears = (offer, years) => Math.min(offer.years[1], Math.max(offer.years[0], years));
export { LOAN_YEARS };

/**
 * Bankenvergleich mit Reglern. choice = { bankId|null, amount, rateKind, years } wird direkt verändert, onchange danach gerufen.
 * wish und wishYears merken sich den Wunsch, wenn eine Bank weniger oder kürzer leiht.
 * cash: Zeile „ohne Kredit“ mit { label, text }.
 */
export function loanPicker({ offers, choice, onchange, cash, columns = ['Bank', 'Höchstens', 'Zinsen', 'Rate dazu'], minAmount = 5000 }) {
  const list = h('div.deal-banks', { role: 'radiogroup', 'aria-label': 'Finanzierung' }), controls = h('div.deal-loan');
  choice.wishYears ??= choice.years;
  const offer = () => offers.find((o) => o.bankId === choice.bankId) ?? null;
  const pick = (id) => {
    if (id === choice.bankId) return;
    choice.bankId = id;
    const o = offer(); if (o) { choice.years = clampYears(o, choice.wishYears); choice.amount = Math.min(o.max, Math.max(minAmount, choice.wish ?? o.max)); }
    drawList(); drawControls(); onchange();
  };
  const move = (e, id) => {
    const ids = [...(cash ? [null] : []), ...offers.filter((o) => o.approved).map((o) => o.bankId)], d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const next = ids[(ids.indexOf(id) + d + ids.length) % ids.length]; pick(next); list.querySelector(`[data-k="bank-${next}"]`)?.focus();
  };
  const row = (id, name, text, cells, reason) => keyed(h(`button.deal-bank${reason ? '.off' : ''}`, { type: 'button', role: 'radio', 'aria-checked': String(!reason && id === choice.bankId), 'aria-disabled': reason ? 'true' : null, tabIndex: !reason && id === choice.bankId ? 0 : reason ? -1 : 0, onclick: () => !reason && pick(id), onkeydown: (e) => !reason && move(e, id), tip: reason ? text : null },
    h('i.deal-radio'), h('span.deal-bank-name', h('b', name), reason ? null : h('small', text)), reason ? h('span.deal-bank-no', icon('lock'), reason) : cells.map((c) => h('span.deal-bank-cell', c))), `bank-${id}`);
  function drawList() {
    redraw(list, h('div.deal-bank-top', { 'aria-hidden': 'true' }, h('i'), columns.map((c) => h('span', c))),
      cash ? row(null, cash.label, cash.text, ['–', '–', 'keine']) : null,
      offers.map((o) => {
        const b = BANKS[o.bankId], t = o.approved ? loanTerms(o, { amount: Math.min(o.max, choice.wish ?? o.max), rateKind: choice.rateKind, years: clampYears(o, choice.wishYears) }) : null;
        return row(o.bankId, b.short, b.text, t && [eur(o.max), pct(t.rate, 2), `${eur(t.payment)}`], o.approved ? null : o.reasons[0]);
      }));
  }
  const amountText = moneyField({ value: 0, step: 1000, label: 'Kreditsumme', oninput: (v) => setAmount(v, true) });
  let range = null, yearsOut = null;
  function setAmount(v, typed) { choice.amount = v; choice.wish = v; range?.setValue(v); if (!typed) amountText.set(v); drawList(); onchange(); }
  function drawControls() {
    const o = offer();
    if (!o) { range = null; redraw(controls, h('p.deal-loan-none', offers.some((x) => x.approved) ? 'Kein Kredit, keine Zinsen. Dafür steckt dein Geld in einem einzigen Objekt.' : 'Derzeit gibt dir keine Bank Geld für dieses Objekt.')); return; }
    const step = niceStep(o.max), low = Math.min(o.max, minAmount);
    range = slider({ min: low, max: o.max, step: 500, value: choice.amount, label: 'Kreditsumme', oninput: (v) => setAmount(v >= o.max - 499 ? o.max : v) });
    amountText.limit(low, o.max); amountText.set(choice.amount); amountText.input.step = step;
    yearsOut = h('b', `${choice.years} Jahre`);
    const seg = segmented([['variable', `Variabel ${pct(o.rateVar, 2)}`], ['fix', `Fix ${pct(o.rateFix, 2)}`]], choice.rateKind, (v) => { choice.rateKind = v; drawControls(); drawList(); onchange(); }, 'Zinsart');
    [...seg.children].forEach((b, i) => keyed(b, `rate-${i}`));
    redraw(controls,
      field('Kreditsumme', amountText, keyed(range, 'amount')),
      h('div.deal-loan-2',
        field('Zinsen', h('span.deal-hint', choice.rateKind === 'fix' ? `fix für ${Math.min(10, choice.years)} Jahre` : 'folgen dem Markt'), seg, 'Variabel folgt jeden Monat dem Marktzins, nach oben und nach unten. Fix kostet etwas mehr und bleibt höchstens zehn Jahre gleich. Vorzeitig tilgen kostet dann 1 %.'),
        field('Laufzeit', yearsOut, keyed(slider({ min: o.years[0], max: o.years[1], step: 1, value: choice.years, label: 'Laufzeit in Jahren', oninput: (v) => { choice.years = choice.wishYears = v; yearsOut.textContent = `${v} Jahre`; drawList(); onchange(); } }), 'years'), 'Länger heißt kleinere Rate, aber insgesamt mehr Zinsen.')));
  }
  drawList(); drawControls();
  return { list, controls, offer, terms: (shock) => { const o = offer(); return o ? loanTerms(o, choice, shock) : { rate: 0, months: 0, payment: 0, interest: 0, bullet: false }; } };
}
/** Startwahl: günstigste Bank, die zusagt, sonst ohne Kredit. enough(offer) bevorzugt Banken, mit denen sich das Vorhaben auch ausgeht. */
export function firstChoice(offers, { share = 1, enough = () => true } = {}) {
  const list = offers.filter((x) => x.approved && x.bankId !== 'blitz').sort((a, b) => a.rateVar - b.rateVar), o = list.find(enough) ?? list[0];
  return { bankId: o?.bankId ?? null, amount: o ? Math.max(5000, Math.floor((o.max * share) / 1000) * 1000) : 0, rateKind: 'variable', years: o ? clampYears(o, LOAN_YEARS) : LOAN_YEARS, wish: undefined };
}

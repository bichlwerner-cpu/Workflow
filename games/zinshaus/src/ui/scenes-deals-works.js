/** Sanierung planen: Baufirma wählen, Maßnahmen vergleichen, Auftrag erteilen. */
import { h, icon } from './dom.js';
import { note, segmented, tag } from './components.js';
import { portrait } from './portrait.js';
import { CONTRACTORS, TYPES, WORKS } from '../sim/constants.js';
import { eur, eurShort, eurSigned, monthsLabel, num, pct } from '../sim/format.js';
import { TERMS, conditionText, facts, figure, gone, head, keyed, liveButton, redraw, sitesDue } from './scenes-deals-common.js';

let contractor = 'solid', sort = 'gain';
/** Gründe, die an diesem Haus nie wegfallen: solche Maßnahmen werden gar nicht erst gezeigt. */
const NEVER = ['Nur für ganze Häuser', 'Dach nicht geeignet', 'Zu wenige Stockwerke', 'Hier steht kein Haus'];
const FIRMS = { cheap: { seed: 902, name: 'Franz', role: 'worker', mood: 88, lines: ['20 % billiger', 'oft spät, manchmal Pfusch'] }, solid: { seed: 77, name: 'Helmut', role: 'worker', mood: 60, lines: ['ordentliche Arbeit', 'selten Verzug'] }, premium: { seed: 415, name: 'Greta', role: 'official', mood: 66, lines: ['schneller und schöner', '24 % teurer'] } };
const WHERE = { 'Objekt ist vermietet': 'Solange jemand drin wohnt, geht das nicht. Warte den Auszug ab oder biete eine Ablöse an.', 'Objekt steht zum Verkauf': 'Nimm das Objekt zuerst vom Markt.' };

export const works = {
  width: 1160,
  render(root, app, { propertyId, kind: wanted }, close) {
    const { state, sel } = app, p = state.properties[propertyId];
    if (p?.owner !== 'player') return gone(root, close, 'Nicht dein Haus', 'Sanieren kannst du nur, was dir gehört.');
    if (p.works || p.construction) return gone(root, close, 'Hier wird schon gebaut', `${(p.works ?? p.construction).name} läuft noch ${monthsLabel(Math.max(1, (p.works ?? p.construction).monthsTotal - (p.works ?? p.construction).monthsDone))}. Danach kannst du weiterplanen.`);
    root.classList.add('deal', 'deal-works');
    // Unentdeckte Mängel bleiben auch in der Vorschau unentdeckt
    const seen = { ...p, defects: p.defects.filter((d) => d.known) }, single = TYPES[p.type].single;
    const quote = (k) => {
      const q = sel.worksQuote(state, seen, k, contractor), rent = q.rentAfter - q.rentNow, saved = q.costsNow - q.costsAfter, monthly = rent + saved, value = q.valueAfter - q.valueNow;
      return { ...q, rent, saved, monthly, value, gain: value - q.net, ratio: q.net ? (value - q.net) / q.net : 0, years: monthly > 0.5 ? q.net / monthly / 12 : Infinity };
    };
    let list = [], chosen = wanted ?? null;
    const firms = h('div.deal-firms', { role: 'radiogroup', 'aria-label': 'Baufirma' }), table = h('div.deal-works-list'), foot = h('div.deal-sums'), text = h('p.deal-works-text');
    const go = liveButton(() => start(), { icon: 'hammer', autofocus: true });

    function calc() {
      const all = Object.keys(WORKS).map(quote).filter((q) => !q.blocked.some((b) => NEVER.includes(b)) && !(q.kind === 'defects' && !seen.defects.length));
      const open = all.filter((q) => !q.blocked.length).sort((a, b) => (sort === 'gain' ? b.gain - a.gain : sort === 'rent' ? a.years - b.years : a.net - b.net));
      list = [...open, ...all.filter((q) => q.blocked.length)];
      if (!open.some((q) => q.kind === chosen)) chosen = open.some((q) => q.kind === wanted) ? wanted : open[0]?.kind ?? null;
      return open;
    }
    function draw() {
      const open = calc(), best = open.filter((q) => q.gain > 0).sort((a, b) => b.ratio - a.ratio)[0], quick = open.filter((q) => q.years < 25).sort((a, b) => a.years - b.years)[0];
      redraw(firms, Object.entries(CONTRACTORS).map(([k, c]) => keyed(h('button.deal-firm', { type: 'button', role: 'radio', 'aria-checked': String(k === contractor), tip: c.text, onclick: () => { contractor = k; draw(); } }, portrait(FIRMS[k].seed, { ...FIRMS[k], size: 58 }), h('span', h('b', c.name), FIRMS[k].lines.map((x) => h('small', x)))), k)));
      redraw(table, h('div.deal-work.deal-work-top', { 'aria-hidden': 'true' }, h('i'), h('span', 'Maßnahme'), h('span', 'Kostet'), h('span', 'Dauert'), h('span', 'Wert danach'), h('span', 'Miete im Monat'), h('span', 'Zustand'), h('span', 'Energie')),
        list.map((q) => q.blocked.length
          ? h('div.deal-work.off', { tip: WHERE[q.blocked[0]] ?? WORKS[q.kind].text }, icon(WORKS[q.kind].icon), h('span.deal-work-name', h('b', q.name)), h('span.deal-work-why', icon('lock'), q.blocked[0]))
          : keyed(h('button.deal-work', { type: 'button', 'aria-pressed': String(q.kind === chosen), onclick: () => { chosen = q.kind; draw(); } },
            icon(WORKS[q.kind].icon), h('span.deal-work-name', h('b', q.name), q === best ? tag('größter Wertgewinn je Euro', 'good') : q === quick ? tag('schnellste Mehrmiete', 'good') : null),
            h('span', eur(q.net), q.subsidy ? h('small.good', `Förderung ${eurShort(q.subsidy)}`) : null), h('span', monthsLabel(q.months)),
            h('span', eurSigned(q.value), h(`small.${q.gain >= 0 ? 'good' : 'bad'}`, q.gain >= 0 ? `Gewinn ${eurShort(q.gain)}` : `deckt ${pct(Math.max(0, q.value / q.net), 0)} der Kosten`)),
            h('span', q.rent > 0.5 ? eurSigned(q.rent) : 'gleich', h('small', q.saved > 1 ? `${eur(q.saved)} weniger Kosten` : q.years < 60 ? `in ${q.years < 1.5 ? 'einem Jahr' : `${num(q.years)} Jahren`} herinnen` : '')),
            h('span', `${Math.round(p.condition)} → ${Math.round(q.conditionAfter)}`), h('span.deal-energy', energy(p.energy), q.energyAfter !== p.energy ? [' → ', energy(q.energyAfter)] : null)), q.kind)));
      drawFoot(open);
    }
    function drawFoot(open) {
      const q = open.find((x) => x.kind === chosen);
      if (!q) { foot.replaceChildren(h('p', 'Derzeit ist hier nichts möglich. Die Gründe stehen oben bei jeder Maßnahme.')); text.textContent = ''; go.set({ label: 'Auftrag erteilen', reason: 'Keine Maßnahme möglich.' }); return; }
      const deposit = Math.round(q.net * 0.3), rate = Math.ceil((q.net - deposit) / q.months), cash = state.player.cash, lost = single ? 0 : sel.monthlyRent(state, p) * (WORKS[q.kind].rentCut ?? 0), end = cash - q.net + (sel.cashflow(state).total - lost) * q.months - sitesDue(sel, state, q.months);
      text.replaceChildren(h('b', `${q.name}: `), WORKS[q.kind].text, ' ', q.rent > 0.5 ? (single ? (p.occupied ? 'Die höhere Miete gilt erst bei der nächsten Vermietung oder Verlängerung.' : 'Die höhere Miete gilt, sobald du neu vermietest.') : q.kind === 'attic' ? 'Die neuen Wohnungen bringen ab Fertigstellung Miete.' : 'Die Miete steigt nach und nach mit jedem neuen Vertrag.') : '', single && !p.occupied ? ' Während der Arbeiten steht das Objekt leer.' : WORKS[q.kind].rentCut && p.occupied ? ` Während der Arbeiten zahlen die Mieter ${pct(WORKS[q.kind].rentCut, 0)} weniger.` : '');
      foot.replaceChildren(figure('Anzahlung heute', eur(deposit), `Am Konto sind ${eur(cash)}`, { big: true, tone: cash < deposit ? 'bad' : null }), figure(q.months > 1 ? `Danach ${q.months} Monate lang` : 'Nach einem Monat', eur(rate), 'im Monat an die Baufirma'),
        figure('Konto am Ende der Baustelle', eurShort(end), 'mit deinem laufenden Überschuss', { tone: end < 0 ? 'bad' : null, tip: 'Heutiger Kontostand, laufende Einnahmen und Ausgaben, minus diese und alle anderen Baustellen. Verzug und Mehrkosten sind nicht eingerechnet.' }));
      go.set({ label: `${q.name} beauftragen`, reason: cash < deposit ? `Für die Anzahlung fehlen dir ${eur(deposit - cash)}.` : null, tip: end < 0 ? 'Vorsicht: Das Geld reicht nach heutigem Stand nicht bis zum Ende der Baustelle.' : null });
    }
    function start() {
      const r = app.act('startWorks', { propertyId, kind: chosen, contractor }, { sound: 'build' });
      if (r.ok) close({ started: chosen });
    }
    const seg = segmented([['gain', 'Wertgewinn'], ['rent', 'Mehrmiete'], ['cost', 'Kosten']], sort, (v) => { sort = v; [...seg.children].forEach((b, i) => b.setAttribute('aria-pressed', String(['gain', 'rent', 'cost'][i] === v))); draw(); }, 'Sortieren nach');
    root.append(head('Sanierung planen', p, () => close(null), h('span.muted', `${facts(p)}. Zustand: ${conditionText(p)}`)), h('div.deal-works-bar', firms, h('div.deal-sort', h('small', 'Sortiert nach'), seg)),
      h('div.body', table, p.regulated ? note('Altbau: Die Miete ist gesetzlich gedeckelt. Ab Zustand 40 und ab 60 springt die erlaubte Miete eine Stufe hinauf.') : null), text, h('footer.deal-foot', foot, h('div.deal-foot-go', go)));
    draw();
  },
};
const energy = (e) => h(`i.deal-e.e${Math.round(e)}`, { tip: TERMS.energy }, 'ABCDEFG'[Math.round(e)]);

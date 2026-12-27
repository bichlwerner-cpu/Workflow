/**
 * Erzählende Szenen: Ereignisse, Mieterauswahl, neue Stufe, Jahresbericht, Vorgeschichte, Konkurs und Goldenes Buch.
 *
 *   event { uid } · applicants { propertyId } · levelup { level } · year { report } · intro · gameover · victory
 */
import { registerScene } from './app.js';
import { h, icon, addIcons } from './dom.js';
import { sign, button, rows, tag, signed, lineChart } from './components.js';
import { portraitFor, personPortrait } from './portrait.js';
import { illustration } from './illustrations.js';
import { startFirsts, startTutorial } from './tutorial.js';
import { sel, teamCost } from '../sim/game.js';
import { BANKS, BUILDINGS, DIFFICULTY, LEVELS, RIVALS, SCENARIOS, TAX_RATE, TEAM, TYPES, WORKS } from '../sim/constants.js';
import { eur, eurShort, eurSigned, num, pct, pctSigned, rentM2, dateLabel, monthsDative } from '../sim/format.js';
import { FLOWS } from './panels-kit.js';

addIcons({
  storyFolder: 'M3.500 6h6l2 2.500h9V19h-17zM3.500 11h17', storyBulb: 'M9 18h6M10 21h4M12 3a6 6 0 00-3.500 10.900c.6.500 1 1.200 1 2.100h5c0-.9.400-1.600 1-2.100A6 6 0 0012 3z',
  storyTower: 'M8 21V4l4-2 4 2v17M4 21h16M10.500 8h3M10.500 12h3M10.500 16h3',
});

const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;
/** Beendet einen Satz, der vielleicht schon mit „Mio.“ oder „Tsd.“ aufhört. */
const full = (text) => (text.endsWith('.') ? text : `${text}.`);
const picture = (category, id, ...over) => h('figure.story-pic', illustration(category, id), over);
/** Türschild zur Adresse: „Lindengasse 12/Top 7“ → „Top 7“, ein ganzes Haus hat nur seine Nummer. */
const doorOf = (address = '') => /Top \d+$/.exec(address)?.[0] ?? (/\d+$/.test(address) ? `Nr. ${/\d+$/.exec(address)[0]}` : null);
/** Kopfzeile: Titel links, Schild oder Beiwerk rechts. */
const heading = (title, side) => h('header.story-head', h('h2', { tabIndex: -1 }, title), side);
/** Der Fokus liegt zuerst auf der Überschrift: Wer beim Spielen gerade die Leertaste drückt, soll nichts aus Versehen auslösen. */
const calm = (root) => { root.querySelector('h2').autofocus = true; };
/** Tastaturbefehle einer Szene; liefert die Abmeldung. Greift nur, solange die Szene obenauf liegt. */
function keys(app, root, fn) {
  const on = (e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || !app.sceneStack.at(-1)?.wrap.contains(root)) return; if (fn(e)) { e.preventDefault(); e.stopPropagation(); } };
  addEventListener('keydown', on, true);
  return () => removeEventListener('keydown', on, true);
}
/** Eingabetaste schließt, solange kein Knopf den Fokus hat. */
const onEnter = (app, root, fn) => { calm(root); return keys(app, root, (e) => { if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return false; fn(); return true; }); };
const openPanel = (app, close, name, params) => () => { close(null); app.openPanel(name, params); };
const showHouse = (app, close, id) => () => { close(null); app.select(id, { focus: true }); };

// ── Ereignis ────────────────────────────────────────────────────────────────

const measure = (state, p) => ({ cash: state.player.cash, reputation: state.player.reputation, credit: state.player.credit, owner: p?.owner, mood: p?.mood, condition: p?.condition, occupied: p?.occupied, known: p?.defects.filter((d) => d.known).length });
/** Was hat die Entscheidung gebracht? Nur, was der Spieler auch wissen kann. */
function effects(state, p, before) {
  const now = measure(state, p), list = [], points = (x) => `${x > 0 ? '+' : '−'}${num(Math.abs(x))}`;
  const add = (key, label) => { const x = now[key] - before[key]; if (Math.abs(x) >= 0.5) list.push(tag(`${label} ${points(x)}`, x > 0 ? 'good' : 'bad')); };
  const cash = now.cash - before.cash;
  if (Math.abs(cash) >= 1) list.push(tag(`${eurSigned(cash)} am Konto`, cash > 0 ? 'good' : 'bad'));
  if (p && now.owner !== before.owner) list.push(tag(now.owner === 'player' ? 'Gehört jetzt dir' : 'Nicht mehr in deinem Besitz'));
  else if (p?.owner === 'player') {
    if (now.occupied < before.occupied) list.push(tag(plural(before.occupied - now.occupied, 'Partei zieht aus', 'Parteien ziehen aus'), 'bad'));
    if (now.known > before.known) list.push(tag('Neuer Mangel im Akt', 'bad'));
    add('mood', 'Stimmung im Haus'); add('condition', 'Zustand');
  }
  add('reputation', 'Ruf'); add('credit', 'Bonität');
  return list.length ? list : [tag('Konto und Ruf bleiben gleich')];
}

const event = {
  width: 780, dismissable: false,
  render(root, app, { uid }, close) {
    const { state } = app, ev = state.events.active.find((x) => x.uid === uid), d = ev && sel.describeEvent(state, ev);
    if (!d) { close(null); return; }
    root.classList.add('story', 'story-event');
    const p = state.properties[d.propertyId], rival = state.rivals.find((r) => r.id === ev.ctx.rival);
    const face = rival ? portraitFor(rival.person, { size: 104, mood: 45 }) : d.category === 'tenant' && p?.tenant?.portrait ? personPortrait(p.tenant, { size: 104, mood: p.mood }) : null;
    const wrap = root.parentNode, back = h('div.story-peek', button('Zurück zur Entscheidung', () => peek(false), { icon: 'left' }));
    /** Blendet den Dialog kurz weg und zeigt das Haus in der Stadt. */
    function peek(on) {
      wrap.classList.toggle('story-peeking', on);
      app.world?.select(on ? p.id : app.selected);
      if (on) { app.world?.focus(p.id); wrap.append(back); } else back.remove();
      (on ? back.querySelector('button') : place.querySelector('button')).focus({ preventScroll: true });
    }
    const place = p ? h('div.story-place', sign(p.address, true), button('Zeigen', () => peek(true), { small: true, kind: 'quiet', icon: 'eye', tip: 'Zeigt das Haus in der Stadt. Die Entscheidung wartet.' })) : null;
    const body = h('div.body.story-choices');
    function choose(c) {
      if (c.blocked) { app.audio.play('error'); return; }
      const before = measure(state, p), listed = new Set(state.listings.map((l) => l.propertyId)), r = app.act('resolveEvent', { uid, choice: c.index }, { silent: true, sound: 'select' });
      if (!r.ok) { app.toast('bad', r.error); return; }
      place?.querySelector('button').remove();
      body.replaceChildren(h('p.story-chosen', icon('check'), c.label), h('p.story-outcome', { 'aria-live': 'polite' }, r.text), h('div.row.wrap', effects(state, p, before)));
      // Ein Tipp auf ein Inserat ist erst etwas wert, wenn man hinfindet
      const hint = state.listings.find((l) => !listed.has(l.propertyId)), on = button('Weiter', () => close({ choice: c.index }));
      root.querySelector('.story-foot').replaceChildren(h('span'), h('div.row', hint ? button('Haus zeigen', showHouse(app, close, hint.propertyId), { kind: 'quiet', icon: 'eye' }) : null, on));
      on.focus({ preventScroll: true }); app.shield();
    }
    body.append(...d.choices.map((c, i) => h('button.story-choice', { type: 'button', 'aria-disabled': c.blocked ? 'true' : null, onclick: () => choose(c) },
      h('kbd', i + 1), h('span.grow', h('b', c.label), c.blocked ? h('small.story-why', icon('lock'), c.blocked) : null), c.detail ? h('span.story-detail', c.detail) : null)));
    root.append(h('figure.story-pic', illustration(d.category, d.id, doorOf(p?.address)), face ? h('span.story-face', face) : null), heading(d.title, place), h('p.story-text', d.text), body,
      h('footer.story-foot', h('span.muted', `Am Konto: ${eur(state.player.cash)}`), h('span.muted', d.choices.length > 1 ? `Tasten 1 ${d.choices.length === 2 ? 'und' : 'bis'} ${d.choices.length}` : 'Taste 1')));
    calm(root);
    const off = keys(app, root, (e) => {
      if (wrap.classList.contains('story-peeking')) { if (e.key !== 'Escape') return false; peek(false); return true; }
      const c = body.querySelector('.story-choice') && d.choices[Number(e.key) - 1]; if (c) choose(c); return !!c;
    });
    return () => { off(); if (p) app.world?.select(app.selected); };
  },
};

// ── Bewerbungen ─────────────────────────────────────────────────────────────

/** Eindruck aus dem Gespräch: nur ein Hinweis, siehe tenants.js. */
const impressionOf = (x) => (x >= 76 ? ['wirkt sehr verlässlich', 'good'] : x >= 56 ? ['macht einen guten Eindruck', 'good'] : x >= 38 ? ['schwer einzuschätzen', ''] : x >= 20 ? ['weicht beim Thema Geld aus', 'bad'] : ['kein gutes Gefühl', 'bad']);
/** Folgen der Wahl, soweit sie im Gespräch erkennbar sind. */
function traitNotes(t, commercial) {
  return [
    t.rep ? [`Ruf ${t.rep > 0 ? '+' : '−'}${num(Math.abs(t.rep))}`, t.rep > 0 ? 'good' : 'bad', 'Dein Ruf bestimmt, wie viele Leute sich künftig bei dir bewerben.'] : null,
    t.wear >= 1.4 ? ['Nutzt stark ab', 'bad', 'Der Zustand sinkt schneller. Du musst früher wieder sanieren.'] : t.wear <= 0.7 ? [commercial ? 'Schont das Lokal' : 'Schont die Wohnung', 'good', 'Der Zustand sinkt langsamer.'] : null,
    t.stay >= 1.5 ? ['Bleibt meist lang', 'good', 'Weniger Leerstand zwischen zwei Mietern.'] : t.stay <= 0.7 ? ['Zieht eher bald weiter', '', 'Nach dem Auszug suchst du wieder.'] : null,
  ].filter(Boolean).map(([text, tone, tip]) => { const el = tag(text, tone); el.dataset.tip = tip; return el; });
}

const THINGS = { condo: 'die Wohnung', house: 'das Haus', shop: 'das Lokal', hall: 'die Halle', office: 'das Bürohaus', hotel: 'das Hotel' };
const applicants = {
  width: 900,
  render(root, app, { propertyId }, close) {
    const { state } = app, p = state.properties[propertyId], list = p?.applicants ?? [];
    root.classList.add('story', 'story-applicants');
    const commercial = p && sel.isCommercial(p), place = p ? sign(p.address, true) : null, thing = THINGS[p?.type] ?? 'das Objekt';
    if (!list.length || p.occupied) {
      root.style.setProperty('--scene-w', '520px');
      const idle = p && !p.occupied && !p.advertised && p.owner === 'player';
      root.append(heading(p?.occupied ? 'Schon vermietet' : 'Gerade bewirbt sich niemand', place), h('p', p?.occupied ? 'Hier ist derzeit nichts frei.' : idle ? 'Ohne Inserat meldet sich keiner. Es kostet nichts.' : 'Neue Bewerbungen kommen zum Monatswechsel. Eine niedrigere Miete oder ein besserer Zustand bringt mehr.'),
        h('footer', button('Zurück zur Stadt', () => close(null), { kind: idle ? 'quiet' : null }), idle ? button('Mieter suchen', () => { app.act('advertise', { propertyId }); close(null); if (p.applicants.length) app.openScene('applicants', { propertyId }); }, { icon: 'key' }) : null));
      return;
    }
    root.style.setProperty('--scene-w', `${Math.max(640, 130 + list.length * 236)}px`);
    const asking = sel.askingRent(state, p), cap = sel.rentCap(state, p), costs = sel.monthlyCosts(state, { ...p, occupied: p.units }), service = sel.loanOf(state, p.id).reduce((a, l) => a + l.payment, 0), empty = sel.monthlyCosts(state, p);
    const top = Math.max(...list.map((a) => a.rent)), worth = (q) => (sel.saleValue ?? sel.valueOf)(state, q), now = worth(p), lower = now - worth({ ...p, occupied: p.units, rent: top, tenant: { name: '' }, applicants: [], advertised: false });
    const accept = (a) => { const r = app.act('acceptTenant', { propertyId, applicantId: a.id }, { sound: 'move' }); if (r.ok) { app.world?.burst(propertyId, 'done'); close({ accepted: a.id }); } };
    const column = (a) => {
      const t = sel.traitInfo(a.trait), month = a.rent * p.area, diff = (a.rent - asking) * p.area, [word, tone] = impressionOf(a.impression), notes = traitNotes(t, commercial);
      return h('article.story-person', { 'aria-label': a.name },
        h('div.story-person-top', personPortrait(a, { size: 104, mood: 40 + a.impression * 0.45 }), h('h3', a.name), h('p.muted', a.job === 'gewerblich' ? 'Gewerbe' : a.job)),
        h('div.story-trait', t.name.toLowerCase() === a.job.toLowerCase() ? null : h('b', t.name), h('p', t.text), notes.length ? h('div.row.wrap', notes) : null),
        h('div.story-rent', h('b', { class: a.rent === top && list.length > 1 ? 'top' : '' }, eur(month)), h('span', 'im Monat'), h('small', { tip: `Verlangt hast du ${rentM2(asking)} pro m².` }, `${rentM2(a.rent)} pro m², ${Math.abs(diff) < 1 ? 'wie verlangt' : `${eur(Math.abs(diff))} ${diff > 0 ? 'über' : 'unter'} deiner Forderung`}`)),
        rows([[service ? 'Nach Kosten und Rate' : 'Nach Kosten', signed(month - costs - service), { tip: `Miete minus ${eur(costs)} laufende Kosten${service ? ` und ${eur(service)} Kreditrate` : ''}.` }], ['Vertrag', `${a.years} Jahre`, { tip: 'So lange ist die Miete vereinbart. Sie steigt einmal im Jahr mit der Inflation.' }]]),
        h('p.story-impression', { tip: 'Dein Eindruck aus dem Gespräch. Er stimmt oft, aber nicht immer.' }, icon('eye'), h('span', { class: tone }, word)),
        button('Zusagen', () => accept(a), { wide: true, tip: `${a.name} zieht sofort ein.` }));
    };
    root.append(...[heading(list.length > 1 ? `Wer bekommt ${thing}?` : `Eine Bewerbung für ${thing}`, place),
      h('p.muted.story-sub', `${num(p.area)} m², ${sel.conditionWord(p.condition)}. Leer kostet dich ${thing} ${eur(empty)} im Monat${service ? `, dazu ${eur(service)} Kreditrate` : ''}. `,
        Number.isFinite(cap) ? h('span.story-term', { tip: 'Im Altbau deckelt das Mietrecht die Miete, vereinfacht nach dem Richtwertsystem. Besserer Zustand erlaubt mehr.' }, `Erlaubt sind hier höchstens ${rentM2(cap)} pro m².`) : null),
      h('div.body', h('div.story-people', { style: { '--n': list.length } }, list.map(column))), lower > now * 0.01 ? h('p.muted.story-sub.story-resale', icon('info'), h('span', `Beim Verkauf bringt ${thing} vermietet rund ${eur(Math.round(lower / 1000) * 1000)} weniger als leer.`)) : null,
      h('footer.story-foot', h('span.muted', `Unterlagen gelten bis Ende ${dateLabel(Math.min(...list.map((a) => a.until)))}.`), button('Später entscheiden', () => close(null), { kind: 'quiet', tip: 'Die Bewerbungen bleiben noch offen. Solange das Inserat läuft, kommen neue dazu.' }))].filter(Boolean)); // das native append schriebe null als Text
    calm(root);
  },
};

// ── Neue Stufe ──────────────────────────────────────────────────────────────

/** [Symbol, Überschrift, was man damit macht, Knopf, Fenster] */
const UNLOCKS = {
  2: [
    ['bank', 'Donau-Hypo', `Leiht bis zu ${pct(BANKS.hypo.ltv, 0)} statt ${pct(BANKS.sparverein.ltv, 0)} des Werts. Du brauchst weniger Eigengeld, zahlst aber etwas mehr Zinsen.`, 'Zur Bank', 'bank'],
    ['team', 'Eigenes Team', `Hausverwaltung, Bauleitung und Steuerberatung nehmen dir Arbeit ab. Ab ${eur(TEAM.tax.salary)} im Monat.`, 'Team ansehen', 'team'],
    ['gavel', 'Versteigerungen', 'Am Bezirksgericht geht manches unter Wert weg. Dafür kaufst du, was du siehst, und brauchst ein Vadium.', 'Termine ansehen', 'auctions'],
    ['phone', 'Eigentümer direkt anfragen', 'Klick auf irgendein Haus in der Stadt und frag, ob es zu haben ist. Das spart die Maklerprovision.'],
  ],
  3: [
    ['attic', WORKS.attic.name, 'Neue Wohnungen unterm Dach, auch im Altbau zur freien Miete. Geht bei ganzen Häusern.', 'Eigene Häuser', 'objects'],
    ['people', TEAM.broker.name, `${TEAM.broker.text} ${eur(TEAM.broker.salary)} im Monat.`, 'Team ansehen', 'team'], ['doc', TEAM.lawyer.name, `${TEAM.lawyer.text} ${eur(TEAM.lawyer.salary)} im Monat.`],
  ],
  4: [
    ['crane', 'Neubau', `Kauf einen Baugrund und setz ein kleines Wohnhaus oder eine Wohnanlage darauf. Fertig ab ${monthsDative(BUILDINGS.rowhouses.months)}.`, 'Baugründe suchen', 'market'], ['hammer', 'Abriss', 'Leere, ungeschützte Häuser dürfen weg, wenn der Grund mehr wert ist als das Haus.'],
    ['bank', BANKS.adler.name, full(`${BANKS.adler.text} Ab ${eurShort(BANKS.adler.minLoan)}`), 'Zur Bank', 'bank'], ['chart', TEAM.analyst.name, TEAM.analyst.text],
  ],
  5: [['storyTower', 'Bürohäuser und Hotels', 'Büros sind im Boom Gold wert und in der Krise leer. Hotels lohnen sich nur in der Altstadt und an der Donaulände.', 'Baugründe suchen', 'market'], ['pCity', 'Einfluss auf Stadtprojekte', 'Du kannst ein Projekt unterstützen oder bekämpfen, bevor der Gemeinderat abstimmt.', 'Projekte ansehen', 'city']],
  6: [['storyTower', 'Wohntürme', BUILDINGS.tower.text, 'Baugründe suchen', 'market'], ['rivals', 'Konkurrenten übernehmen', 'Mit genug Bargeld kaufst du eine ganze Firma samt ihren Häusern und Schulden.', 'Konkurrenz ansehen', 'rivals']],
};
const LEVEL_SCENE = { 2: 'house', 3: 'courtyard', 4: 'site', 5: 'towers', 6: 'towers' };

const levelup = {
  width: 860,
  render(root, app, { level }, close) {
    const l = typeof level === 'object' ? level : LEVELS[level - 1], next = LEVELS[l.n], worth = sel.netWorth(app.state);
    if (l.n >= 7) { close(null); return; } // Stufe 7 feiert das Goldene Buch
    root.classList.add('story', 'story-level');
    app.audio.play('level');
    root.append(picture('house', LEVEL_SCENE[l.n], h('span.story-plate', h('b', l.name), h('i', l.n))), heading(`Ab heute bist du ${l.name}`), h('p.story-text', `${eur(worth)} Eigenkapital, das spricht sich herum. Das kannst du ab jetzt:`),
      h('div.body', h('ul.story-unlocks', UNLOCKS[l.n].map(([ic, title, text, label, panel]) => h('li', icon(ic), h('div', h('b', title), h('p', text)), label ? button(label, openPanel(app, close, panel), { small: true, kind: 'quiet' }) : h('span'))))),
      h('footer.story-foot', next ? h('span.muted', full(`${next.name} wirst du ab ${eurShort(next.worth)} Eigenkapital, dir fehlen noch ${eurShort(next.worth - worth)}`)) : h('span'), button('Weiterspielen', () => close(null))));
    return onEnter(app, root, () => close(null));
  },
};

// ── Jahresbericht ───────────────────────────────────────────────────────────

/** Ein konkreter Rat aus den Zahlen: das dringendste Problem zuerst. → { title, text, label, run } */
function advice(app, report, close) {
  const { state } = app, pl = state.player, own = sel.playerProperties(state), f = report.flows, flow = sel.cashflow(state), rent = f.rent ?? 0, interest = -(f.interest ?? 0), ltv = sel.ltv(state);
  const panel = (name) => openPanel(app, close, name), show = (p) => showHouse(app, close, p.id), rented = own.filter((p) => p.type !== 'plot' && !p.construction && !p.works);
  if (!own.length) return { title: 'Kauf dein erstes Objekt', text: `${eur(pl.cash)} liegen am Konto. Von allein wird daraus keine Miete.`, label: 'Zum Markt', run: panel('market') };
  const cost = -(f.overdraft ?? 0), blame = cost >= 1 ? `Der überzogene Rahmen hat dich heuer ${eur(cost)} gekostet.` : report.tax > 0 ? 'Die Steuer hat dein Konto ins Minus gebracht.' : `Dein Konto steht bei ${eur(pl.cash)}.`;
  if (pl.cash < 0) return { title: 'Raus aus dem Minus', text: `${blame} Verkauf ein Objekt oder stock einen günstigeren Kredit auf, bevor die Bank es für dich entscheidet.`, label: 'Zur Bank', run: panel('bank') };
  const asked = rented.filter((p) => p.applicants?.length && !p.occupied).sort((a, b) => b.applicants.length - a.applicants.length)[0];
  if (asked) return { title: asked.applicants.length === 1 ? 'Jemand will einziehen' : `${num(asked.applicants.length)} Leute wollen einziehen`, text: `Für ${asked.address} ${asked.applicants.length === 1 ? 'liegt eine Bewerbung' : 'liegen Bewerbungen'} am Tisch. Leer bringt dir das Objekt nichts.`, label: 'Bewerbungen ansehen', run: () => { close(null); app.openScene('applicants', { propertyId: asked.id }); } };
  if (flow.total < 0) return { title: 'Es geht mehr hinaus als herein', text: `Derzeit fehlen ${eur(-flow.total)} im Monat. Dein Konto ist in rund ${monthsDative(Math.max(1, Math.floor(pl.cash / -flow.total)))} leer. Vermiete Leerstand oder zahl einen teuren Kredit zurück.`, label: 'Objekte ansehen', run: panel('objects') };
  const free = rented.filter((p) => sel.vacancy(p) > 0).map((p) => ({ p, lost: sel.askingRent(state, p) * p.area * sel.vacancy(p) })).sort((a, b) => b.lost - a.lost)[0];
  if (free && free.lost > Math.max(300, rent / 12 * 0.08)) return { title: `${free.p.address} füllen`, text: `Dort ${TYPES[free.p.type].single ? 'steht alles' : free.p.units - free.p.occupied === 1 ? 'steht eine Einheit' : `stehen ${num(free.p.units - free.p.occupied)} Einheiten`} leer. Das sind bis zu ${eur(free.lost)} Miete im Monat, die dir entgehen.`, label: 'Haus zeigen', run: show(free.p) };
  if (ltv > 0.72) return { title: 'Weniger Schulden, ruhiger schlafen', text: `${pct(ltv, 0)} deiner Häuser gehören der Bank. Fallen die Preise um ${pct(1 - ltv, 0)}, bist du überschuldet. Tilge, bevor du wieder kaufst.`, label: 'Zur Bank', run: panel('bank') };
  if (rent > 0 && interest > rent * 0.45) return { title: 'Zinsen drücken', text: `Von jedem Euro Miete gehen ${num((interest / rent) * 100)} Cent als Zinsen an die Bank. Prüf, ob ein anderes Institut günstiger ist oder ob du etwas tilgen kannst.`, label: 'Zur Bank', run: panel('bank') };
  const worn = rented.filter((p) => p.condition < 45).sort((a, b) => sel.valueOf(state, b) - sel.valueOf(state, a))[0];
  if (worn) return { title: `${worn.address} herrichten`, text: `Zustand ${num(worn.condition)} von 100, und er fällt weiter. Eine Sanierung hebt Wert und Miete${worn.regulated ? ', im Altbau auch die gesetzliche Obergrenze' : ''}.`, label: 'Haus zeigen', run: show(worn) };
  const saving = report.tax * 0.2 - teamCost(state, 'tax') * 12;
  if (saving > 0 && !pl.team.tax && pl.level >= TEAM.tax.level) return { title: 'Steuerberatung zahlt sich aus', text: `Bei ${eur(report.tax)} Steuer spart dir ${TEAM.tax.person} nach eigenem Gehalt noch rund ${eur(saving)} im Jahr.`, label: 'Team ansehen', run: panel('team') };
  if (pl.cash > 60_000 && pl.cash > report.netWorth * 0.4) return { title: 'Geld arbeiten lassen', text: `${eur(pl.cash)} liegen am Konto, das sind ${pct(pl.cash / Math.max(1, report.netWorth), 0)} deines Eigenkapitals. Als Anzahlung könnten sie Miete bringen.`, label: 'Zum Markt', run: panel('market') };
  return { title: 'So weitermachen', text: `${eur(flow.total)} bleiben dir jeden Monat. In einem Jahr sind das ${eur(flow.total * 12)} für die nächste Anzahlung.`, label: 'Zum Markt', run: panel('market') };
}
/** Balkenvergleich mit der Konkurrenz: Eigenkapital und Veränderung im Jahr. */
function standings(state, share) {
  const list = sel.ranking(state), max = Math.max(1, ...list.map((r) => r.worth)), yearAgo = (r) => r.history.at(-13) ?? r.history[0] ?? r.worth, mine = (r) => state.rivals.find((x) => x.id === r.id)?.taken;
  return h('ul.story-ranks', list.map((r) => { const old = yearAgo(r), grow = r.id === 'player' ? share : old > 0 ? r.worth / old - 1 : null; return h('li', { class: r.id === 'player' ? 'me' : '' }, h('span', r.name), h('b', mine(r) ? 'gehört dir' : r.bankrupt ? 'insolvent' : eurShort(r.worth)), h('small', mine(r) || r.bankrupt || grow === null ? '' : `${pctSigned(grow, 0)} im Jahr`), h('i', { style: { '--w': `${Math.max(1, (Math.max(0, r.worth) / max) * 100)}%`, '--c': r.color } })); }));
}

const year = {
  width: 1060,
  render(root, app, { report }, close) {
    const { state } = app, f = report.flows, get = (k) => f[k] ?? 0, past = state.player.history.slice(-13), before = report.netWorth - report.growth, share = before > 0 ? report.growth / before : 0;
    const booked = get('rent') + get('costs') + get('interest') + get('team') + get('event') + get('fee') + get('overdraft') + report.gain, writeOff = report.profit - booked, rank = sel.ranking(state).findIndex((r) => r.id === 'player') + 1, tip = advice(app, report, close);
    const line = (name, x, o) => (Math.abs(x) >= 1 ? [name, eurSigned(x), { tone: x < 0 ? '' : 'good', ...o }] : null);
    // Kontorechnung: Der Gewinn enthält Verkaufsgewinn und Abschreibung, die nie als Geld gebucht werden. Hier zählt nur, was wirklich geflossen ist.
    const running = booked - report.gain, known = 'acquire' in f || !(f.purchase || f.sale || f.loan), moved = Object.values(f).reduce((a, x) => a + x, 0); // known: alte Spielstände kennen die Kaufnebenkosten nicht
    const others = [line('Laufendes Geschäft', running, { tip: 'Mieten, Prämien und alle laufenden Ausgaben von oben, ohne Verkaufsgewinn und Abschreibung.' }), ...['salary', 'loan', 'principal', 'purchase', 'acquire', 'works', 'sale', 'tax'].map((k) => line(k === 'acquire' && f.sale ? (f.purchase ? 'Nebenkosten Kauf und Verkauf' : 'Verkaufsnebenkosten') : FLOWS[k], get(k), k === 'acquire' ? { tip: 'Grunderwerbsteuer, Grundbuch, Vertrag, Provisionen und Kreditgebühren, beim Kaufen wie beim Verkaufen.' } : {}))].filter(Boolean);
    if (known && others.length) others.push([moved < 0 ? 'Vom Konto abgeflossen' : 'Aufs Konto gekommen', eurSigned(moved), { sum: true, tone: moved < 0 ? 'bad' : 'good' }]);
    // In niedrigen Rahmen kommt der Rat gleich nach der Schlagzeile, sonst sieht ihn niemand
    const counsel = h('section.note.sun.story-advice', icon('storyBulb'), h('div', h('h3', tip.title), h('p', tip.text), button(tip.label, tip.run, { small: true, kind: 'quiet' }))), low = innerHeight < 800;
    root.classList.add('story', 'story-year');
    const verdict = report.growth >= 0 ? `Eigenkapital gewonnen, ${share > 0.005 ? `ein Plus von ${pct(share, 0)}` : 'fast unverändert'}. Jetzt stehst du bei ${eur(report.netWorth)}.` : `Eigenkapital verloren${before > 0 ? `, ein Minus von ${pct(-share, 0)}` : ''}. Jetzt stehst du bei ${eur(report.netWorth)}.`;
    root.append(
      h('div.body', h('div.story-report',
        h('div.stack', h('div', h('h2', `Jahresbericht ${report.year}`), h('p.muted', `${state.player.companyName}, ${report.objects ? plural(report.objects, 'Objekt', 'Objekte') : 'noch ohne Objekt'}`)),
          h('p.story-headline', { class: report.growth < 0 ? 'bad' : '' }, h('strong', eurSigned(report.growth)), h('span', verdict)), low ? counsel : null,
          lineChart({ series: [{ name: 'Eigenkapital', color: '#1f4fa3', values: past.map((x) => x.netWorth) }], labels: past.map((x) => dateLabel(x.m)), height: low ? 122 : 150 }),
          h('section', h('h3', rank === 1 ? 'Du führst die Stadt an' : `Platz ${rank} von ${state.rivals.length + 1}`), standings(state, share)), low ? null : counsel),
        h('div.stack', h('section', h('h3', 'Gewinn der Firma'), rows([
          ...['rent', 'costs', 'interest', 'overdraft', 'team', 'event', 'fee'].map((k) => line(FLOWS[k], get(k))), line('Gewinn aus Verkäufen', report.gain),
          Math.abs(writeOff) >= 1 ? ['Abschreibung', eurSigned(writeOff), { tip: 'Ein Gebäude verliert auf dem Papier jedes Jahr 1,5 % seines Kaufwerts, der Grund nicht. Das kostet kein Geld, senkt aber die Steuer.' }] : null,
          [report.profit >= 0 ? 'Gewinn vor Steuer' : 'Verlust', eurSigned(report.profit), { sum: true, tone: report.profit < 0 ? 'bad' : '' }],
          ['Steuer', report.tax ? eurSigned(-report.tax) : 'keine', { tip: `${pct(TAX_RATE, 0)} vom Gewinn. Verluste werden in die nächsten Jahre mitgenommen und gegengerechnet.` }]])),
        h('section', h('h3', 'Was am Konto passiert ist'), rows(others.length ? others : [['Keine weiteren Buchungen', '']]))))),
      h('footer.story-foot', h('span'), button(`Auf ins Jahr ${report.year + 1}`, () => close(null))));
    return onEnter(app, root, () => close(null));
  },
};

// ── Ende ────────────────────────────────────────────────────────────────────

/** So viele Häuser hat die Bank im letzten Jahr verkauft. over.forced zählt nur den Schlussmonat, eine frühere Runde steht in den Meldungen. */
const forcedSales = (state) => Math.max(state.over?.forced ?? 0, state.notices.filter((n) => n.month > (state.over?.month ?? state.month) - 12 && /^Notverkauf durch die Bank/.test(n.text)).length);
/** Was hat zum Konkurs geführt? Ehrlich aus dem Verlauf abgelesen, höchstens drei Punkte. */
function causes(state) {
  const past = state.player.history, last = past.slice(-12), out = [], mean = last.reduce((a, x) => a + x.surplus, 0) / Math.max(1, last.length);
  const risky = past.filter((x) => x.assets > 0).sort((a, b) => b.debt / b.assets - a.debt / a.assets)[0], dry = past[past.findLastIndex((x) => x.cash >= 0) + 1];
  if (risky && risky.debt / risky.assets > 0.65) out.push(['Zu viel Kredit', `Im ${dateLabel(risky.m)} waren deine Häuser zu ${pct(risky.debt / risky.assets, 0)} belastet. Bei so wenig Eigenkapital wirft jeder Zinsschritt die Rechnung um.`]);
  if (mean < 0) out.push(['Kein Überschuss', `Im letzten Jahr gingen im Schnitt jeden Monat ${eur(-mean)} mehr hinaus als herein.`]);
  if (dry) out.push(['Kein Polster', `Seit ${dateLabel(dry.m)} war das Konto im Minus. Drei Monatsraten Reserve hätten Zeit für einen geordneten Verkauf gebracht.`]);
  if (state.market.phase === 'crisis' || state.market.phase === 'cooling') out.push(['Schlechter Zeitpunkt', forcedSales(state) ? 'Der Markt ist gefallen, und Notverkäufe bringen dann am wenigsten.' : 'Der Markt ist gefallen. Da wird die Bank nervös und kein Käufer großzügig.']);
  return (out.length ? out : [['Der Kontorahmen war zu knapp', 'Drei Monate darüber, dann verwertet die Bank.']]).slice(0, 3);
}

const gameover = {
  width: 900, dismissable: false,
  render(root, app, _, close) {
    const { state } = app, over = state.over ?? { month: state.month }, past = state.player.history, peak = past.reduce((a, x) => (x.netWorth > a.netWorth ? x : a), past[0]), end = dateLabel(over.month);
    root.classList.add('story', 'story-over');
    app.audio.play('lose');
    const saves = app.saves().filter((x) => x.meta && !(x.meta.company === state.player.companyName && x.meta.date === end)), slot = h('div.story-saves', { hidden: true }, saves.map(({ slot: id, meta }) => h('button', { type: 'button', onclick: () => { close(null); const r = app.load(id); if (!r.ok) app.toast('bad', r.error); } }, h('b', meta.company), h('span', `${meta.date}, ${meta.worth}`), h('small', id === 'auto' ? 'Automatisch gespeichert' : `Spielstand ${id}`))));
    const sold = forcedSales(state), alive = saves.find((x) => x.slot === 'auto');
    const again = async () => { if (alive && app.settings.autosave && !await app.confirm({ title: 'Nochmal von vorn?', text: `Die neue Partie überschreibt den automatischen Spielstand (${alive.meta.date}, ${alive.meta.worth}). Von dort könntest du auch weiterspielen.`, ok: 'Neu beginnen' })) return; const options = { scenario: state.scenario, difficulty: state.difficulty, companyName: state.player.companyName }; close(null); app.start(options); };
    root.append(picture('house', 'empty'), heading('Konkurs'), h('p.story-text', `Im ${end}, nach ${monthsDative(sel.played(state, over.month))}, ist Schluss für ${state.player.companyName}. Drei Monate über dem Kontorahmen, ${sold ? `und ${sold === 1 ? 'auch der Notverkauf' : `auch ${num(sold)} Notverkäufe`} der Bank ${sold === 1 ? 'hat' : 'haben'} nicht gereicht` : sel.playerProperties(state).length ? 'und auf deinen Häusern lag zu viel Kredit für einen Notverkauf' : 'und zu verkaufen gab es nichts mehr'}.`),
      h('div.body', h('div.story-over-cols',
        h('section', h('h3', 'Woran es lag'), h('dl.story-causes', causes(state).map(([a, b]) => [h('dt', a), h('dd', b)]))),
        h('section', h('h3', 'Dein Eigenkapital'), past.length > 2 ? lineChart({ series: [{ name: 'Eigenkapital', color: '#1f4fa3', values: past.map((x) => x.netWorth) }], labels: past.map((x) => dateLabel(x.m)), height: 150, zero: true }) : null, h('p.muted', `Am besten standst du im ${dateLabel(peak.m)} da, mit ${eur(peak.netWorth)}.`))), slot),
      h('footer', button('Zum Hauptmenü', () => { close(null); app.toMenu(); }, { kind: 'quiet' }), button('Spielstand laden', () => { slot.hidden = !slot.hidden; if (!slot.hidden) { slot.scrollIntoView({ block: 'nearest' }); slot.querySelector('button')?.focus(); } }, { kind: 'quiet', icon: 'storyFolder', reason: saves.length ? null : 'Es gibt keinen früheren Spielstand.' }), button('Nochmal von vorn', again, { icon: 'key' })));
    calm(root);
  },
};

const victory = {
  width: 940, dismissable: false,
  render(root, app, _, close) {
    const { state } = app, st = state.player.stats, own = sel.playerProperties(state), month = state.flags.won ?? state.month, played = sel.played(state, month), homes = own.filter((p) => p.type !== 'plot').reduce((a, p) => a + p.occupied, 0), rank = sel.ranking(state).findIndex((r) => r.id === 'player') + 1;
    const start = SCENARIOS[state.scenario], facts = [[plural(own.length, 'Objekt', 'Objekte'), own.length === 1 ? 'gehört dir heute' : 'gehören dir heute'], [plural(homes, 'Mietpartei', 'Mietparteien'), homes === 1 ? 'zahlt an dich' : 'zahlen an dich'], [plural(st.bought, 'Kauf', 'Käufe'), st.auctions ? `davon ${st.auctions} ersteigert` : 'alle selbst ausverhandelt'], [plural(st.sold, 'Verkauf', 'Verkäufe'), st.bestFlip > 0 ? `bester Gewinn ${eurShort(st.bestFlip)}` : 'du behältst gern'], [plural(st.works, 'Sanierung', 'Sanierungen'), `${plural(st.built, 'Neubau', 'Neubauten')} fertiggestellt`], [`Platz ${rank}`, rank === 1 ? 'vor der gesamten Konkurrenz' : 'in der Rangliste der Stadt']];
    root.classList.add('story', 'story-win');
    app.audio.play('win');
    root.append(picture('city', 'goldenbook'), heading('Eintrag ins Goldene Buch'),
      h('div.body', h('blockquote.story-entry', h('p', `Am heutigen Tag, im ${dateLabel(month)}, trägt sich ${state.player.companyName} in das Goldene Buch der Stadt Marienbruck ein.`), h('p', `Begonnen hat es im ${dateLabel(state.begun)} mit ${eur(Math.round(start.cash * DIFFICULTY[state.difficulty].cash))} am Konto${start.starter === 1 ? ' und Omas Garçonnière' : start.starter ? ' und drei Wohnungen auf Pump' : ''}. ${played < 12 ? 'Kein Jahr' : played < 24 ? 'Ein Jahr' : `${Math.floor(played / 12)} Jahre`} später sind es ${eur(sel.netWorth(state))}.`)),
        h('dl.story-facts', facts.map(([a, b]) => h('div', h('dt', b), h('dd', a))))),
      h('footer', button('Zum Hauptmenü', () => { close(null); app.toMenu(); }, { kind: 'quiet' }), button('Weiterspielen ohne Ende', () => close(null))));
    return onEnter(app, root, () => close(null));
  },
};

// ── Vorgeschichte ───────────────────────────────────────────────────────────

const rivalLine = () => h('ul.story-rivals', Object.values(RIVALS).map((r) => h('li', portraitFor(r.person, { size: 92, mood: 58 }), h('div', h('b', r.person), h('span', r.name), h('p', r.text)))));
const RIVALS_BEAT = { scene: 'city', title: 'Marienbruck gehört schon jemandem', text: 'Sieben Bezirke, ein Fluss, ein Dom. Drei Firmen teilen sich die guten Adressen und haben auf dich nicht gewartet.', extra: rivalLine };
const home = (state) => sel.playerProperties(state)[0];
const purse = (state) => [['Am Konto', eur(state.player.cash)], state.player.salary ? ['Dein Gehalt', `${eurSigned(state.player.salary)} im Monat`] : null];

/** Drei kurze Bilder je Ausgangslage; das letzte endet bei der ersten Aufgabe. go: was der letzte Knopf öffnet. */
const STORIES = {
  inheritance: (state) => { const p = home(state); return [
    { scene: 'flat', face: 'Oma', title: 'Ein Schlüssel im Kuvert', text: `Der Notar schiebt dir ein Kuvert über den Tisch. Darin liegen ein Sparbuch und der Schlüssel zu Omas Garçonnière: ${p.address.replace(/\/Top (\d+)/, ', Top $1')}. Auf dem Zettel steht: „Mach was draus. Und lüfte.“` },
    RIVALS_BEAT,
    { scene: 'plans', title: 'Deine erste Aufgabe: Omas Wohnung', text: 'Leer bringt sie nichts, also such ihr einen Mieter. Wer vorher herrichtet, verlangt später mehr, zahlt aber zuerst.', extra: () => h('div.story-start', sign(p.address), rows([['Omas Wohnung', `${num(p.area)} m², rund ${eur(Math.round(sel.valueOf(state, p) / 1000) * 1000)} wert`], ...purse(state), ['Leerstand kostet', `${eur(sel.monthlyCosts(state, p))} im Monat`]])), label: 'Wohnung ansehen', go: (app) => app.select(p.id, { focus: true }) },
  ]; },
  selfmade: (state) => [
    { scene: 'start', title: 'Feierabend, Linie 2', text: 'Vollzeitjob, ein bissl was erspart, kein Erbe in Sicht. In der Auslage neben der Haltestelle hängen Wohnungen, und zum ersten Mal rechnest du ernsthaft nach.' },
    RIVALS_BEAT,
    { scene: 'market', title: 'Deine erste Aufgabe: eine kleine Wohnung', text: 'Such am Markt etwas Leistbares. Schau es dir an, verhandle, und lass dir einen Teil von der Bank finanzieren. Rechne rund 10 % Nebenkosten dazu.', extra: () => h('div.story-start', rows([...purse(state), ['Leistbar mit Kredit', `${plural(affordable(state), 'Objekt', 'Objekte')} am Markt`]])), label: 'Markt öffnen', icon: 'market', go: (app) => app.openPanel('market') },
  ],
  ratecrisis: (state) => { const own = sel.playerProperties(state), flow = sel.cashflow(state), vacant = own.find((p) => !p.occupied) ?? own[0]; return [
    { scene: 'crisis', title: 'Drei Wohnungen auf Pump', text: 'Im Boom war das eine gute Idee. Jetzt steigen die Zinsen, die Preise kippen, und deine Kredite sind alle variabel verzinst.' },
    { ...RIVALS_BEAT, title: 'Andere warten auf deinen Fehler' },
    { scene: 'bank', title: 'Deine erste Aufgabe: über Wasser bleiben', text: 'Eine Wohnung steht leer. Vermiete sie, und halte immer ein paar Raten Reserve am Konto. Notfalls ist ein früher Verkauf besser als ein später.', extra: () => h('div.story-start', sign(vacant.address), rows([...purse(state), ['Schulden', eur(sel.totalDebt(state))], ['Kreditraten', `${eur(flow.service)} im Monat`], ['Bleibt derzeit pro Monat', signed(flow.total), { sum: true }]])), label: 'Leere Wohnung ansehen', go: (app) => app.select(vacant.id, { focus: true }) },
  ]; },
  sandbox: (state) => [
    { scene: 'plans', title: `${state.player.cash === 5e6 ? 'Fünf Millionen' : eurShort(state.player.cash)} und keine Ausrede`, text: 'Alles ist freigeschaltet: Zinshäuser, Baugründe, Bürotürme. Es gibt keine Prämien und keinen Chef, nur dich und den Stadtplan.' },
    { ...RIVALS_BEAT, text: `${RIVALS_BEAT.text} Such dir am Markt dein erstes Haus aus.`, label: 'Markt öffnen', icon: 'market', go: (app) => app.openPanel('market') },
  ],
};
const affordable = (state) => state.listings.filter((l) => sel.affordablePrice(state, state.properties[l.propertyId], 'listing') >= l.ask).length;

const intro = {
  width: 860, dismissable: false,
  render(root, app, _, close) {
    const { state } = app, beats = STORIES[state.scenario]?.(state) ?? STORIES.selfmade(state); let at = 0;
    root.classList.add('story', 'story-intro');
    const finish = (run) => { close({ done: true }); run?.(app); };
    const draw = () => {
      const b = beats[at], last = at === beats.length - 1, go = button(last ? b.label : 'Weiter', next, { icon: last ? b.icon ?? 'key' : null });
      go.autofocus = true;
      root.replaceChildren(picture('city', b.scene, b.face ? h('span.story-face', portraitFor(b.face, { size: 112, mood: 82 })) : null), heading(b.title), h('p.story-text', b.text), h('div.body', b.extra?.()),
        h('footer.story-foot', h('span.story-dots', { 'aria-label': `Bild ${at + 1} von ${beats.length}` }, beats.map((_x, i) => h('i', { class: i === at ? 'on' : '' }))), h('div.row', at ? button('Zurück', () => { at--; draw(); }, { kind: 'quiet' }) : null, last ? null : button('Überspringen', () => finish(beats.at(-1).go), { kind: 'quiet', tip: 'Direkt ins Spiel (Esc)' }), go)));
      go.focus({ preventScroll: true });
    };
    const next = () => { if (at === beats.length - 1) { finish(beats[at].go); return; } at++; app.audio.play('open'); draw(); };
    draw();
    return keys(app, root, (e) => { if (e.key === 'Escape') finish(beats.at(-1).go); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft' && at) { at--; draw(); } else return false; return true; });
  },
};

// ── Anmeldung ───────────────────────────────────────────────────────────────

const untouched = (s) => !sel.played(s) && !s.player.stats.bought && !s.player.stats.works && !s.player.stats.leases && !sel.playerProperties(s).some((p) => p.works || p.advertised);

export function registerStoryScenes(app) {
  for (const [name, def] of Object.entries({ event, applicants, levelup, year, intro, gameover, victory })) registerScene(name, def);
  let stop = null, firsts = null;
  app.on('menu', () => { firsts?.(); firsts = null; });
  app.on('game', async (state) => {
    stop?.(); stop = null; firsts?.(); firsts = startFirsts(app);
    if (!untouched(state)) return;
    const isNew = app.isNew; // ein geladener, noch unberührter Spielstand bekommt nur die Tipps
    await Promise.resolve(); // erst wenn alle Fenster das neue Spiel kennen
    if (app.state !== state || app.mode !== 'play') return;
    const seen = isNew ? await app.openScene('intro') : { done: true };
    if (seen?.done && app.state === state) stop = startTutorial(app);
  });
}

/**
 * Hauptmenü über der Stadt und Pausenmenü.
 *
 * Beide zeigen dieselben Seiten: Neues Spiel, Spielstände, Einstellungen, Anleitung. Eine Seite ist eine Funktion (box, app, refresh),
 * die ihren Inhalt in `box` schreibt; `refresh` zeichnet sie neu. Entwürfe (Szenario, Firmenname, eingefügter Text) liegen in `draft`.
 */
import { registerScene } from './app.js';
import { canFullscreen, toggleFullscreen } from './fullscreen.js';
import { h, addIcons, icon } from './dom.js';
import { button, iconButton, rows, segmented, slider, note } from './components.js';
import { deserialize } from '../sim/game.js';
import { eur, pct, monthsLabel } from '../sim/format.js';
import { SCENARIOS, DIFFICULTY, PHASES, LEVELS, BUY_COSTS, SELL_FEE } from '../sim/constants.js';

addIcons({
  dice: 'M5.500 4h13A1.500 1.500 0 0120 5.500v13a1.500 1.500 0 01-1.500 1.500h-13A1.500 1.500 0 014 18.500v-13A1.500 1.500 0 015.500 4zM8.500 8.500v.1M15.500 8.500v.1M12 12v.1M8.500 15.500v.1M15.500 15.500v.1',
  trash: 'M4.500 7h15M10 4h4M6.500 7l1 13h9l1-13M10.500 11v5.500M13.500 11v5.500', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', file: 'M12 16V4.500M8 8l4-3.500L16 8M4 15v5h16v-5',
});

const COMPANIES = [
  'Marillenknödel Realitäten', 'Stiegenhaus & Söhne GmbH', 'Dritter Stock ohne Lift GmbH', 'Zur schiefen Stiege GmbH', 'Klopfbalkon Beteiligungen', 'Kellerabteil 14 GmbH', 'Zimmer Küche Kabinett GmbH', 'Grantler Hausverwaltung',
  'Oma Hertas Immobilien GmbH', 'Hofratswitwen Wohnen GmbH', 'Bröselputz Bau & Boden', 'Gugelhupf & Grundstück GmbH', 'Waschküchentag GmbH', 'Türschnalle & Co GmbH', 'Sperrstund Realitäten', 'Erdäpfelkeller Invest',
  'Jausenbrot Immobilien', 'Taubenschlag Dachausbau GmbH', 'Fiakerparkplatz GmbH', 'Hausmeisterliebling GmbH', 'Schnitzel & Grundbuch GmbH', 'Bassena Beteiligungen', 'Kaiserschmarrn Kapital', 'Leiwand Wohnen GmbH',
  'Fenster zum Hof GmbH', 'Potschen & Partner', 'Ringelspiel Realitäten', 'Vorzimmer & Töchter GmbH', 'Gasthaus zum Grundbuch GmbH', 'Eh klar Immobilien',
];
const DIFFICULTY_TEXT = { easy: 'Mehr Startkapital, zahme Konkurrenz, billigere Kredite.', normal: 'So ist das Spiel gedacht.', hard: 'Weniger Startkapital, schnelle Konkurrenz, teure Kredite, mehr Ärger.' };
const SLOT_NAMES = { auto: 'Automatisch', 1: 'Platz 1', 2: 'Platz 2', 3: 'Platz 3' };
/** Hängt Inhalte an und lässt leere aus. */
const put = (box, ...kids) => box.append(...kids.filter(Boolean));
const roll = (not) => { const list = COMPANIES.filter((x) => x !== not); return list[Math.floor(Math.random() * list.length)]; };
const draft = { scenario: 'inheritance', difficulty: 'normal', company: roll(), seed: '', paste: '', exported: null, copied: false };

/** Schreibt dieser Browser überhaupt etwas? In eingebetteten Seiten ist der Speicher oft gesperrt. */
const storageWorks = () => { try { localStorage.setItem('zinshaus.test', '1'); localStorage.removeItem('zinshaus.test'); return true; } catch { return false; } };
const when = (at) => new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at);

// ── Spielstand als Text: gepackt, damit er in eine Notiz passt ──
const PACK = 'ZINSHAUS1:';
async function squeeze(bytes, Stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new Stream('gzip'))).arrayBuffer()); }
async function packSave(text) {
  if (typeof CompressionStream === 'undefined') return text;
  let out = ''; for (const b of await squeeze(new TextEncoder().encode(text), CompressionStream)) out += String.fromCharCode(b);
  return PACK + btoa(out);
}
async function unpackSave(text) {
  const t = text.trim(); if (!t.startsWith(PACK)) return t;
  return new TextDecoder().decode(await squeeze(Uint8Array.from(atob(t.slice(PACK.length).replace(/\s+/g, '')), (c) => c.charCodeAt(0)), DecompressionStream));
}

// ── Seiten ──

function newGamePage(box, app, refresh) {
  const sc = SCENARIOS[draft.scenario], diff = DIFFICULTY[draft.difficulty], level = LEVELS[(sc.level ?? 1) - 1];
  const name = h('input', { type: 'text', id: 'new-company', maxLength: 40, value: draft.company, oninput: (e) => { draft.company = e.target.value; } });
  const seed = h('input', { type: 'text', id: 'new-seed', inputMode: 'numeric', maxLength: 10, value: draft.seed, placeholder: 'Zufall', oninput: (e) => { draft.seed = e.target.value = e.target.value.replace(/\D/g, ''); } });
  const begin = async () => {
    const old = app.saves()[0].meta;
    if (old && app.settings.autosave && !(await app.confirm({ title: 'Neues Spiel beginnen?', text: `Der automatische Spielstand von ${old.company} (${old.date}, ${old.worth}) wird dabei überschrieben. Auf den Plätzen 1 bis 3 bleibt alles, wie es ist.`, ok: 'Neues Spiel beginnen' }))) return;
    const options = { scenario: draft.scenario, difficulty: draft.difficulty, companyName: draft.company.trim() || roll() };
    app.start(draft.seed ? { ...options, seed: Number(draft.seed) >>> 0 } : options);
    draft.company = roll(draft.company);
  };
  const pickScenario = (key) => { draft.scenario = key; refresh(); box.querySelector('[aria-checked=true]')?.focus(); };
  const keys = Object.keys(SCENARIOS), onkeydown = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pickScenario(keys[(keys.indexOf(draft.scenario) + d + keys.length) % keys.length]); } };
  put(box, h('h2', 'Neues Spiel'),
    h('div.menu-new',
      h('div.menu-scenarios', { role: 'radiogroup', 'aria-label': 'Ausgangslage', onkeydown }, Object.entries(SCENARIOS).map(([key, x]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(key === draft.scenario), tabIndex: key === draft.scenario ? 0 : -1, onclick: () => pickScenario(key) }, h('b', x.name), h('span', x.text)))),
      h('div.stack',
        h('div.menu-start', h('h4', 'Damit fängst du an'), rows([
          ['Am Konto', eur(sc.cash * diff.cash)], ['Gehalt aus deinem Job', sc.salary ? `${eur(sc.salary)} im Monat` : 'keines'],
          ['Besitz', sc.starter ? `${sc.starter === 1 ? 'eine Wohnung' : `${['', '', 'zwei', 'drei'][sc.starter]} Wohnungen`}${sc.debt ? `, ${pct(sc.debt, 0)} auf Kredit` : ''}` : 'nichts'], ['Marktlage', PHASES[sc.phase].name], ['Stufe', level.name],
        ])),
        h('div', h('h4', 'Schwierigkeit'), segmented(Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name]), draft.difficulty, (v) => { draft.difficulty = v; refresh(); }, 'Schwierigkeit'), h('p.small', DIFFICULTY_TEXT[draft.difficulty])),
        h('div', h('label', { htmlFor: 'new-company' }, h('h4', 'Name deiner Firma')), h('div.row', name, iconButton('dice', 'Anderen Namen vorschlagen', () => { draft.company = name.value = roll(draft.company); }))),
        h('details', { open: !!draft.seed }, h('summary', 'Stadtnummer selbst wählen'), h('div.row', seed), h('p.small', 'Gleiche Nummer, gleiche Häuser und gleicher Markt. Gut, um gegen Freunde zu spielen.')))),
    h('footer', button('Spiel beginnen', begin, { icon: 'key' })));
}

function savesPage(box, app, refresh) {
  const playing = app.mode === 'play', works = storageWorks();
  const load = async (slot) => {
    if (playing && !(await app.confirm({ title: 'Spielstand laden?', text: 'Alles seit der letzten Speicherung deines laufenden Spiels geht verloren.', ok: 'Laden' }))) return;
    const r = app.load(slot); if (!r.ok) app.toast('bad', r.error);
  };
  const save = async (slot, meta) => {
    if (meta && !(await app.confirm({ title: `${SLOT_NAMES[slot]} überschreiben?`, text: `Dort liegt ${meta.company}, ${meta.date}, ${meta.worth}.`, ok: 'Überschreiben' }))) return;
    if (app.save(slot)) app.toast('good', `Gespeichert auf ${SLOT_NAMES[slot]}.`); else app.toast('bad', 'Speichern hat nicht geklappt. Kopiere den Spielstand als Text.');
    refresh();
  };
  const remove = async (slot, meta) => { if (await app.confirm({ title: 'Spielstand löschen?', text: `${meta.company}, ${meta.date}, ${meta.worth}. Das lässt sich nicht rückgängig machen.`, ok: 'Löschen', tone: 'danger' })) { app.deleteSave(slot); refresh(); } };
  const importText = async (text) => {
    let r, save; try { save = await unpackSave(text); const s = deserialize(save); r = { ok: !!s?.player }; } catch { r = { ok: false }; }
    // Erst lesen, dann fragen: Bei kaputtem Text geht es um nichts
    if (r.ok && playing && !(await app.confirm({ title: 'Spielstand laden?', text: 'Alles seit der letzten Speicherung deines laufenden Spiels geht verloren.', ok: 'Laden' }))) return;
    if (r.ok) r = app.importSave(save);
    if (r.ok) { draft.paste = ''; app.toast('good', 'Spielstand geladen.'); } else app.toast('bad', 'Dieser Text ist kein vollständiger Spielstand. Kopiere ihn noch einmal von Anfang bis Ende.');
  };
  const paste = h('textarea', { rows: 3, 'aria-label': 'Spielstand als Text einfügen', placeholder: 'Hier einfügen', value: draft.paste, oninput: (e) => { draft.paste = e.target.value; } });
  const file = h('input', { type: 'file', accept: '.txt,.json,text/plain', hidden: true, onchange: async () => { if (file.files[0]) importText(await file.files[0].text()); } });
  const out = h('textarea', { rows: 3, readOnly: true, 'aria-label': 'Dein Spielstand als Text', value: draft.exported ?? '', onfocus: () => out.select() });
  const copy = async () => {
    out.focus(); out.select(); let done = false;
    try { await navigator.clipboard.writeText(draft.exported); done = true; } catch { done = document.execCommand('copy'); }
    app.toast(done ? 'good' : 'info', done ? 'Kopiert. Füge den Text in eine Notiz oder ein Mail ein.' : 'Der Text ist markiert. Kopiere ihn mit Strg+C.');
  };
  put(box, h('h2', playing ? 'Speichern und laden' : 'Spielstände'),
    works ? null : note('Dieser Browser lässt hier nichts speichern. Kopiere deinen Spielstand als Text, bevor du das Fenster schließt.', 'sun'),
    h('ul.menu-slots', app.saves().map(({ slot, meta }) => h('li', h('b.menu-slot', SLOT_NAMES[slot]),
      meta ? h('div.grow', h('b', meta.company), h('span', { tip: 'Spieldatum und Eigenkapital' }, `${meta.date}, ${meta.worth}`), h('small', `Gespeichert: ${when(meta.at)}`)) : h('div.grow', h('span.muted', 'Leer')),
      playing && slot !== 'auto' && works ? button(meta ? 'Überschreiben' : 'Hier speichern', () => save(slot, meta), { small: true, kind: 'quiet' }) : null,
      meta ? button('Laden', () => load(slot), { small: true }) : null, meta ? iconButton('trash', 'Spielstand löschen', () => remove(slot, meta)) : null))),
    h('div.menu-text',
      app.state ? h('div', h('h4', 'Als Text mitnehmen'), h('p.small', `Damit spielst du ${app.state.player.companyName} auf einem anderen Gerät weiter.`),
        draft.exported ? [out, button('Text kopieren', copy, { small: true, icon: 'copy' })] : button('Text erzeugen', async () => { draft.exported = await packSave(app.exportSave()); refresh(); }, { small: true, kind: 'quiet', icon: 'doc' })) : null,
      h('div', h('h4', 'Aus Text laden'), h('p.small', 'Füge einen kopierten Spielstand ein oder wähle eine Datei.'), paste, h('div.row', button('Einfügen und laden', () => (draft.paste.trim() ? importText(draft.paste) : app.toast('info', 'Füge zuerst den kopierten Spielstand ein.')), { small: true, kind: 'quiet' }), button('Datei wählen', () => file.click(), { small: true, kind: 'quiet', icon: 'file' }), file))));
}

function settingsPage(box, app, refresh) {
  const S = app.settings, set = (key) => (v) => { app.setSetting(key, v); refresh(); }, onOff = [[true, 'Ein'], [false, 'Aus']];
  const line = (title, text, control) => h('li', h('div', h('h4', title), h('p.small', text)), control);
  const volume = (key, label) => slider({ min: 0, max: 1, step: 0.05, value: S.muted ? 0 : S[key], label, oninput: (v) => { if (S.muted) app.setSetting('muted', false); app.setSetting(key, v); if (key === 'sound') app.audio.play('select'); } });
  put(box, h('h2', 'Einstellungen'), h('ul.menu-settings',
    line('Grafik', app.flat ? 'Dieses Gerät zeigt die Stadt nur als Karte.' : 'Bei ruckelnder Kamera eine Stufe niedriger wählen. Automatisch passt sich selbst an.', segmented([['auto', 'Automatisch'], ['low', 'Niedrig'], ['medium', 'Mittel'], ['high', 'Hoch']], S.quality, set('quality'), 'Grafik')),
    line('Tageszeit', 'Automatisch wechselt mit dem Lauf der Monate.', segmented([['auto', 'Automatisch'], ['day', 'Tag'], ['evening', 'Abend'], ['night', 'Nacht']], S.daytime, set('daytime'), 'Tageszeit')),
    line('Musik', 'Lautstärke der Hintergrundmusik.', volume('music', 'Musik')),
    line('Klang', 'Lautstärke von Knöpfen, Baustellen und Kassa.', volume('sound', 'Klang')),
    line('Bei Entscheidungen anhalten', 'Aus: Entscheidungen warten als Hinweis oben, die Zeit läuft weiter.', segmented(onOff, S.pauseOnEvent, set('pauseOnEvent'), 'Bei Entscheidungen anhalten')),
    line('Bei wichtigen Ereignissen anhalten', 'Die Zeit steht, wenn ein Neubau fertig ist, eine Versteigerung ansteht, bei der du angemeldet bist, oder die Bank Geld will, das nicht am Konto liegt.', segmented(onOff, S.pauseOnNews, set('pauseOnNews'), 'Bei wichtigen Ereignissen anhalten')),
    line('Automatisch speichern', 'Alle drei Monate, beim Verlassen und bevor es eng wird. Ein Konkurs überschreibt nie den letzten Stand.', segmented(onOff, S.autosave, set('autosave'), 'Automatisch speichern')),
    line('Ziele und Tipps anzeigen', 'Die Karte links unten und die Hinweise für den Einstieg.', segmented(onOff, S.tutorial, (v) => { if (v) app.settings.seenTips = []; set('tutorial')(v); }, 'Ziele und Tipps anzeigen'))));
}

function helpPage(box, app) {
  const costs = BUY_COSTS.reduce((a, c) => a + c.rate, 0);
  const tips = [
    ['Schau hinein, bevor du kaufst', 'Die Besichtigung ist gratis. Ein Gutachten kostet etwas, findet aber jeden Mangel, und jeder Mangel drückt in der Verhandlung den Preis.'],
    [`Rechne ${pct(costs, 0)} Nebenkosten dazu`, `Beim Kauf zahlst du ${BUY_COSTS.map((c) => `${c.name} ${pct(c.rate)}`).join(', ')}. Beim Verkauf gehen noch einmal ${pct(SELL_FEE)} an den Makler. Schnell kaufen und verkaufen lohnt sich nur, wenn du dazwischen etwas verbesserst.`],
    ['Saniere dort, wo die Lage gut ist', 'In der Altstadt bringt ein neues Bad samt Küche deutlich mehr Wert, als es kostet. Im Südfeld bekommst du meist nur die Kosten wieder herein. Vor jedem Auftrag siehst du Kosten, neuen Wert und neue Miete nebeneinander.'],
    ['Die Miete muss die Rate tragen', 'Solange von der Miete nach Kosten und Rate etwas übrig bleibt, zahlen deine Mieter den Kredit ab. Halte die Schuldenquote unter 80 % und sechs Monatsraten am Konto, dann bleibt auch die Bank freundlich.'],
    ['Kauf in der Krise, verkauf im Boom', 'Der Markt läuft in Wellen von etwa vier bis acht Jahren. Fallen die Preise, brauchst du Bargeld, denn dann gibt es Notverkäufe und Versteigerungen.'],
  ];
  const keys = [['Ziehen', 'Stadt verschieben'], ['Mausrad', 'Näher heran, weiter weg'], ['Mittlere Taste ziehen', 'Ansicht drehen und neigen'], ['Klick auf ein Haus', 'Alle Details'], ['W A S D, Q E', 'Verschieben, drehen'], ['Leertaste', 'Zeit anhalten und fortsetzen'], ['1, 2, 3', 'Geschwindigkeit'], ['I', 'Legende zur Karte'], ['H', 'Oberfläche ausblenden'], ['Esc', 'Fenster schließen, dann Menü'],
    ...Object.values(app.panels).filter((p) => p.key).sort((a, b) => (a.order ?? 99) - (b.order ?? 99)).map((p) => [p.key.toUpperCase(), p.title])];
  put(box, h('h2', 'So verdienst du Geld'), h('p', 'Kaufen, herrichten, vermieten: Die Miete bringt jeden Monat Geld, der steigende Wert macht dich reich. Mit dem Ersparten und einem Kredit kaufst du das nächste Haus.'),
    h('ul.menu-tips', tips.map(([a, b]) => h('li', h('h4', a), h('p', b)))),
    h('h3', 'Steuerung'), h('dl.menu-keys', keys.map(([k, text]) => h('div', h('dt', h('kbd', k)), h('dd', text)))));
}

const PAGES = { new: ['Neues Spiel', newGamePage], saves: ['Spielstände', savesPage], settings: ['Einstellungen', settingsPage], help: ['Kurzanleitung', helpPage] };

export function registerMenus(app) {
  // ── Hauptmenü ──
  let page = null;
  const nav = h('nav.menu-nav', { 'aria-label': 'Hauptmenü' }), box = h('div.menu-page-body.scroll'), plate = h('section.menu-page.plate', iconButton('close', 'Zurück zum Hauptmenü (Esc)', () => open(null)), box);
  const menu = h('div.menu', h('div.menu-head', h('h1.menu-sign', 'Zinshaus'), h('p.menu-plaque', h('b', 'Zinshaus, das: '), 'Wohnhaus, von dessen Mieten der Eigentümer lebt.')), nav, plate, h('p.menu-legal', 'Vereinfachtes Spielmodell, keine Rechts- oder Steuerberatung.'));
  const drawPage = () => { const top = box.scrollTop; box.replaceChildren(); PAGES[page][1](box, app, drawPage); box.scrollTop = top; };
  const drawNav = () => {
    const last = app.saves()[0].meta;
    nav.replaceChildren(...[
      last && h('button.primary', { type: 'button', onclick: () => { const r = app.load('auto'); if (!r.ok) app.toast('bad', r.error); } }, 'Weiterspielen', h('span', last.company), h('span', `${last.date}, ${last.worth}`)),
      ...Object.entries(PAGES).map(([key, [title]]) => h(`button${key === 'new' && !last ? '.primary' : ''}`, { type: 'button', 'aria-current': page === key ? 'page' : null, onclick: () => open(page === key ? null : key) }, title)),
      canFullscreen() && h('button.menu-full', { type: 'button', onclick: toggleFullscreen }, icon('expand'), 'Vollbild'),
    ].filter(Boolean));
  };
  function open(next) {
    const before = page; page = next; menu.classList.toggle('has-page', !!page); box.scrollTop = 0; drawNav();
    if (page) { drawPage(); (nav.querySelector('[aria-current]') ?? nav.firstChild).focus({ preventScroll: true }); }
    else { box.replaceChildren(); if (before) nav.children[Object.keys(PAGES).indexOf(before) + (app.saves()[0].meta ? 1 : 0)]?.focus({ preventScroll: true }); }
  }
  document.getElementById('ui').append(menu);
  menu.hidden = true;
  app.on('menu', () => { draft.exported = null; menu.hidden = false; open(null); });
  app.on('game', () => { draft.exported = null; menu.hidden = true; box.replaceChildren(); });
  app.on('month', () => { draft.exported = null; });
  addEventListener('keydown', (e) => {
    if (app.mode !== 'menu' || app.sceneStack.length) return;
    if (e.key === 'Escape' && page) { e.preventDefault(); open(null); return; }
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d || page) return;
    const list = [...nav.children], i = list.indexOf(document.activeElement); e.preventDefault(); list[i < 0 ? (d > 0 ? 0 : list.length - 1) : (i + d + list.length) % list.length].focus();
  });

  // ── Pausenmenü ──
  let tab = 'saves';
  registerScene('pause', { width: 1000, render(root, _, params, close) {
    draft.exported = null; document.getElementById('toasts').replaceChildren(); tab = params.page ?? 'saves';
    const s = app.state, body = h('div.body'), side = h('nav.menu-nav.small', { 'aria-label': 'Pausenmenü' });
    const leave = async () => {
      const safe = app.settings.autosave && storageWorks();
      if (!safe && !(await app.confirm({ title: 'Zum Hauptmenü?', text: storageWorks() ? 'Automatisches Speichern ist ausgeschaltet. Alles seit der letzten Speicherung geht verloren.' : 'Dieser Browser speichert nichts. Kopiere vorher deinen Spielstand als Text, sonst ist er weg.', ok: 'Trotzdem verlassen', cancel: 'Hierbleiben', tone: 'danger' }))) return;
      app.toMenu();
    };
    const draw = () => {
      const top = body.scrollTop; body.replaceChildren(); PAGES[tab][1](body, app, draw); body.scrollTop = top;
      side.replaceChildren(h('button.primary', { type: 'button', onclick: () => close(null) }, 'Weiterspielen'),
        ...['saves', 'settings', 'help'].map((key) => h('button', { type: 'button', 'aria-current': tab === key ? 'page' : null, onclick: () => { tab = key; draw(); body.scrollTop = 0; side.querySelector('[aria-current]').focus(); } }, key === 'saves' ? 'Speichern und laden' : PAGES[key][0])),
        h('button', { type: 'button', onclick: leave }, 'Zum Hauptmenü'), h('p.small', `Stadtnummer ${s.seed}`), h('p.small', `${DIFFICULTY[s.difficulty].name}, ${SCENARIOS[s.scenario].name}, gespielt: ${monthsLabel(app.sel.played(s))}`));
    };
    root.classList.add('pause'); root.append(side, body); draw();
  } });
}

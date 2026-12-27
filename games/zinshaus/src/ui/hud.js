/**
 * Ständiger Rahmen des Spiels: Firmenschild, Kennzahlen, Zeitsteuerung, Navigation, Ziel, Karten-Ebenen, Schlagzeile und Meldungen.
 *
 * Außerdem hier: der Ablauf nach jedem Monat (Hinweise, Jahresbericht, Aufstieg, Versteigerung, Ereignis, streng nacheinander)
 * und die Tastatur. Die Elemente werden einmal gebaut und danach nur noch beschriftet, damit nichts flackert.
 */
import { h, icon, addIcons } from './dom.js';
import { sign, button, iconButton, rows, meter, segmented, sparkline } from './components.js';
import { fullscreenButton } from './fullscreen.js';
import { eur, eurShort, eurSigned, pct, num, monthName, yearOf, dateLabel } from '../sim/format.js';
import { LEVELS, DISTRICTS, OVERDRAFT_RATE, RIVALS } from '../sim/constants.js';
import { FLOWS, auctionHurdle, callsOf, goalsNow, idle, surplus as surplusOf } from './panels-kit.js';
import { OVERLAY_RAMP } from '../world/architecture/kinds.js';
import { FlatMap } from '../world/flatmap.js';

addIcons({
  bell: 'M5.500 16.500V11a6.500 6.500 0 0113 0v5.500l1.500 2H4zM10 21h4', locate: 'M12 17a5 5 0 100-10 5 5 0 000 10zM12 2.500V7M12 17v4.500M2.500 12H7M17 12h4.500',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3.500 2.500', evening: 'M3 18h18M6.500 18a5.500 5.500 0 0111 0M12 5.500v3M4.500 10.500l2.200 1.600M19.500 10.500l-2.200 1.600M8 21.500h8', menu: 'M4 7h16M4 12h16M4 17h16', flat: 'M5 12h14',
});

const $ = (name) => document.getElementById(name);
const capital = (t) => t[0].toUpperCase() + t.slice(1);
/** Die Kamera braucht W A S D Q E, die Zeit 1 bis 3, H blendet aus, I zeigt die Legende. Fenster mit so einer Taste bekommen den nächsten freien Buchstaben ihres Namens. */
function settleKeys(panels) {
  const taken = new Set('wasdqehi123'), list = Object.values(panels).filter((p) => p.key), free = (k) => /^[a-z]$/.test(k) && !taken.has(k);
  const clash = list.filter((p) => { const k = p.key.toLowerCase(); if (!free(k)) return true; taken.add(k); return false; });
  for (const p of clash) { p.key = [...`${p.short ?? ''}${p.title}`.toLowerCase()].find(free) ?? null; if (p.key) taken.add(p.key); }
}
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function mountHud(app) {
  const { sel } = app, ui = $('ui'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const canOpen = (panel) => !!app.panels[panel];
  const openPanel = (panel) => { if (canOpen(panel)) app.openPanel(panel); };
  const openScene = (name, params) => (app.scenes[name] ? app.openScene(name, params) : Promise.resolve(null));

  // ── Firmenschild ──
  const firmName = h('b'), firmLevel = h('span'), firmBar = h('i');
  const firm = h('button.hud-firm', { type: 'button', onclick: () => openPanel('goals') }, firmName, firmLevel, h('span.hud-firm-bar', firmBar));
  /** Lange Firmennamen werden kleiner gesetzt, sehr lange auf zwei Zeilen. Abgeschnitten wird keiner. */
  const fitFirm = () => {
    const text = document.createRange(), fits = () => { text.selectNodeContents(firmName); return text.getBoundingClientRect().width <= firmName.getBoundingClientRect().width; }; let size = 22; // scrollWidth rundet, da fehlt am Ende ein Buchstabe
    firm.classList.remove('two'); firmName.style.fontSize = '';
    while (!fits() && size > 16) firmName.style.fontSize = `${--size}px`;
    if (fits()) return;
    firm.classList.add('two'); firmName.style.fontSize = '';
    for (size = 16; size > 12 && firmName.scrollHeight > firmName.clientHeight + 1;) firmName.style.fontSize = `${--size}px`;
  };
  document.fonts?.addEventListener?.('loadingdone', fitFirm); new ResizeObserver(fitFirm).observe(firm); // Die Schrift lädt erst, wenn die Leiste sie braucht
  const updateFirm = (s) => {
    const next = sel.nextLevel(s), now = LEVELS[s.player.level - 1], worth = sel.netWorth(s);
    if (firmName.textContent !== s.player.companyName) { firmName.textContent = s.player.companyName; fitFirm(); }
    firmLevel.textContent = now.name;
    firmBar.style.width = `${next ? Math.max(0, Math.min(1, (worth - now.worth) / (next.worth - now.worth))) * 100 : 100}%`;
    firm.dataset.tip = next ? `Stufe ${now.n}. Bis zur Stufe ${next.name} fehlen ${eur(Math.max(0, next.worth - worth))} Eigenkapital. Neu dort: ${next.unlock}.` : `Höchste Stufe. ${now.unlock}.`;
  };

  // ── Kennzahlen ──
  const pop = h('div.hud-pop.plate', { role: 'tooltip' }); let popFor = null;
  const showPop = (fig) => {
    popFor = fig; pop.classList.toggle('on', !!fig && !!app.state); if (!fig || !app.state) return;
    pop.replaceChildren(...fig.explain(app.state));
    const r = fig.el.getBoundingClientRect();
    pop.style.left = `${Math.max(12, Math.min(innerWidth - pop.offsetWidth - 12, r.left + r.width / 2 - pop.offsetWidth / 2))}px`; pop.style.top = `${r.bottom + 14}px`;
  };
  const running = new Set();
  function figure({ label, more = '', panel, format, explain, minDelta = () => 1 }) {
    const value = h('b'), side = h('span.fig-side'), delta = h('span.fig-delta'), name = h('span.fig-label', h('span', label, h('span.fig-more', more)));
    const el = h('button.fig', { type: 'button', onclick: () => { showPop(null); openPanel(panel); }, onpointerenter: () => showPop(fig), onpointerleave: () => showPop(null), onfocus: () => el.matches(':focus-visible') && showPop(fig), onblur: () => showPop(null) },
      name, h('span.fig-row', value, side), delta);
    const fig = {
      el, side, explain, shown: undefined,
      set(x, tone = '') {
        el.dataset.tone = tone;
        const from = fig.shown, change = from == null || x === null ? 0 : x - from;
        if (from === x) return;
        fig.shown = x;
        if (!change || calm.matches) { running.delete(fig); value.textContent = format(x); return; }
        Object.assign(fig, { from, to: x, start: performance.now() }); running.add(fig);
        // Bucht es noch einmal, während die letzte Differenz dasteht, zählt beides zusammen
        const now = performance.now(), sum = (now < fig.until ? fig.sum : 0) + change;
        if (Math.abs(sum) >= minDelta(from)) {
          Object.assign(fig, { sum, until: now + 2000 });
          delta.textContent = (sum > 0 ? '+' : '') + eurShort(sum).replace(/€\s/, ''); delta.className = `fig-delta ${sum > 0 ? 'good' : 'bad'}`; void delta.offsetWidth;
          if (name.firstChild.offsetWidth + delta.offsetWidth + 18 <= el.clientWidth) delta.classList.add('on'); // nur, wenn neben der Beschriftung Platz ist
        }
      },
      step(now) { const t = Math.min(1, (now - fig.start) / 550), k = 1 - (1 - t) ** 3; value.textContent = format(fig.from + (fig.to - fig.from) * k); if (t >= 1) running.delete(fig); },
      reset() { fig.shown = undefined; fig.until = 0; running.delete(fig); delta.classList.remove('on'); },
    };
    return fig;
  }
  const money = (x) => (Math.abs(x) >= 1e7 ? eurShort(x) : eur(x));
  const cash = figure({
    label: 'Konto', more: 'stand', panel: 'bank', format: money, minDelta: () => 50,
    explain(s) {
      const table = (title, flow = {}) => {
        const list = Object.entries(FLOWS).map(([k, name]) => [name, flow[k] ?? 0]).filter(([, x]) => Math.abs(x) >= 0.5), sum = list.reduce((a, [, x]) => a + x, 0);
        return list.length ? [h('h4', title), rows([...list.map(([name, x]) => [name, eurSigned(x), { tone: x < 0 ? '' : 'good' }]), list.length > 1 && ['Veränderung', eurSigned(sum), { sum: true, tone: sum < 0 ? 'bad' : 'good' }]])] : [];
      };
      const parts = [...table('Von dir seit Monatsbeginn', s.player.flow), ...table('Buchungen im letzten Monat', s.player.lastFlow)];
      return [...(parts.length ? parts : [h('h4', 'Kontostand'), h('p.small', 'Noch keine Buchungen.')]),
        h('p.small', `Du darfst um ${eur(sel.overdraftLimit(s))} überziehen, das kostet ${pct(OVERDRAFT_RATE)} Zinsen im Jahr. Bist du drei Monate darüber, ${sel.playerProperties(s).length ? 'verkauft die Bank, was dir gehört' : 'ist Schluss, denn zu verkaufen gibt es nichts'}.`)];
    },
  });
  const surplus = figure({
    label: 'Überschuss', more: ' pro Monat', panel: 'bank', format: (x) => eurSigned(x), minDelta: () => 10,
    explain(s) {
      const { lines, text } = surplusOf(s);
      return [h('h4', 'Überschuss pro Monat'), rows(lines), h('p.small', text)];
    },
  });
  const worth = figure({
    label: 'Eigenkapital', panel: 'stats', format: eurShort, minDelta: (x) => Math.max(500, Math.abs(x) * 0.01),
    explain(s) {
      const assets = sel.assetValue(s), debt = sel.totalDebt(s), total = sel.netWorth(s), held = total - s.player.cash - assets + debt, next = sel.nextLevel(s);
      return [h('h4', 'Eigenkapital'), rows([['Konto', eur(s.player.cash)], ['Wert deiner Immobilien', eur(assets)], debt >= 1 && ['Offene Kredite', eurSigned(-debt)], held >= 1 && ['Hinterlegtes Vadium', eur(held)], ['Gehört wirklich dir', eur(total), { sum: true }]]),
        h('p.small', next ? `Ab ${eur(next.worth)} steigst du zur Stufe ${next.name} auf.` : 'Mehr Stufen gibt es nicht. Ab hier zählt nur noch der Stolz.')];
    },
  });
  const ltv = figure({
    label: 'Schuldenquote', panel: 'bank', format: (x) => (x === null ? 'keine' : pct(x, 0)), minDelta: () => Infinity,
    explain(s) {
      const x = sel.ltv(s), c = Math.round(s.player.credit);
      return [h('h4', 'Schuldenquote'), rows([['Offene Kredite', eur(sel.totalDebt(s))], ['Wert deiner Immobilien', eur(sel.assetValue(s))], ['Schuldenquote', pct(x, 0), { sum: true, tone: x > 0.8 ? 'bad' : '' }], ['Bonität', `${c} von 100`]]),
        h('p.small', x > 0.8 ? 'Über 80 % wird es eng: Deine Bonität fällt, und sinken die Preise, bist du überschuldet.' : 'Unter 50 % steigt deine Bonität, über 70 % sinkt sie. Bonität ist das Vertrauen der Banken: Sie bestimmt, wie viel Kredit du bekommst und zu welchem Zins.')];
    },
  });
  const figures = [cash, surplus, worth, ltv];
  const updateFigures = (s) => {
    const { total: flow, sites } = surplusOf(s), debt = sel.ltv(s);
    cash.set(Math.round(s.player.cash), s.player.cash < 0 ? 'alarm' : ''); surplus.set(Math.round(flow), flow < 0 ? 'bad' : 'good');
    surplus.side.replaceChildren(...(sites >= 0.5 ? [h('span.fig-sites', icon('crane'), h('span', `−${eurShort(sites).replace(/€\s/, '')}`))] : []));
    worth.set(Math.round(sel.netWorth(s))); ltv.set(sel.totalDebt(s) >= 1 ? debt : null, debt > 0.8 ? 'bad' : '');
    worth.side.replaceChildren(sparkline(s.player.history.map((x) => x.netWorth), { width: 52, height: 24 }));
    if (popFor) showPop(popFor);
  };

  // ── Zeit und Werkzeuge ──
  const dateMonth = h('b'), dateYear = h('span'), dateBar = h('i');
  const SPEED = [['pause', 'Pause (Leertaste)'], ['play', 'Normal (1)'], ['fast', 'Schnell (2)'], ['faster', 'Sehr schnell (3)']];
  const speeds = SPEED.map(([name, tip], n) => iconButton(name, tip, () => app.setSpeed(n)));
  const DAY = { auto: ['clock', 'automatisch'], day: ['sun', 'Tag'], evening: ['evening', 'Abend'], night: ['moon', 'Nacht'] }, dayKeys = Object.keys(DAY);
  const dayButton = iconButton('clock', 'Tageszeit', () => app.setSetting('daytime', dayKeys[(dayKeys.indexOf(app.settings.daytime) + 1) % dayKeys.length]));
  const soundButton = iconButton('sound', 'Ton', () => app.setSetting('muted', !app.settings.muted));
  const relabel = (el, name, label) => { el.replaceChildren(icon(name)); el.dataset.tip = label; el.setAttribute('aria-label', label); };
  const time = h('div.hud-time.plate', h('div.hud-date', { 'aria-live': 'off' }, dateMonth, dateYear, h('span.hud-date-bar', dateBar)), h('div.hud-speed', { role: 'group', 'aria-label': 'Geschwindigkeit' }, speeds),
    h('div.hud-tools', iconButton('locate', 'Zurück zur Altstadt', () => app.world.focusDistrict('altstadt')), dayButton, soundButton, fullscreenButton(), iconButton('menu', 'Menü: speichern, laden, Einstellungen (Esc)', () => openScene('pause'))));
  const updateSpeed = () => speeds.forEach((b, n) => b.setAttribute('aria-pressed', String(app.speed === n)));
  const updateSettings = () => {
    const [name, label] = DAY[app.settings.daytime] ?? DAY.auto; relabel(dayButton, name, `Tageszeit: ${label}`);
    relabel(soundButton, app.settings.muted ? 'mute' : 'sound', app.settings.muted ? 'Ton einschalten' : 'Ton ausschalten');
  };
  const applyAudio = () => { const on = !app.settings.muted; app.audio.setMusic(on ? app.settings.music : 0); app.audio.setVolume(on ? app.settings.sound : 0); };

  // ── Navigation ──
  settleKeys(app.panels);
  let lastLook = -1;
  const waiting = (s) => sel.playerProperties(s).reduce((a, p) => a + (p.applicants?.length ?? 0) + (p.sale?.offers?.length ?? 0), 0);
  /** Zähler je Fenster: [Anzahl, Erklärung] */
  const BADGES = {
    market: (s) => { const n = (s.listings ?? []).filter((l) => l.since > lastLook && !l.private && !l.closed).length; return [n, `${plural(n, 'neues Angebot', 'neue Angebote')} seit deinem letzten Blick`]; },
    objects: (s) => { const n = waiting(s); return [n, `${plural(n, 'Bewerbung oder Kaufangebot wartet', 'Bewerbungen und Kaufangebote warten')} auf deine Antwort`]; },
    auctions: (s) => { const list = (s.auctions ?? []).filter((a) => a.status !== 'done'), mine = list.filter((a) => a.registered).length; return [list.length, `${plural(list.length, 'Termin steht', 'Termine stehen')} an${mine ? `, bei ${mine} bist du angemeldet` : ''}`]; },
    bank: (s) => { const n = (s.deals ?? []).length; return [n, `${plural(n, 'Kauf ist', 'Käufe sind')} noch nicht finanziert`]; },
  };
  const dock = Object.entries(app.panels).sort(([, a], [, b]) => (a.order ?? 99) - (b.order ?? 99)).map(([name, def]) => {
    const badge = h('span.dock-badge'), el = h('button.dock-item', { type: 'button', 'aria-label': def.title, onclick: () => app.togglePanel(name) }, def.key ? h('kbd', def.key.toUpperCase()) : null, icon(def.icon), h('span', def.short ?? def.title), badge);
    return { name, el, badge };
  });
  const updateDock = (s) => {
    const open = app.panel?.name; if (open === 'market' && s) lastLook = s.month;
    for (const d of dock) {
      d.el.setAttribute('aria-pressed', String(d.name === open));
      const [n, text] = s && BADGES[d.name] ? BADGES[d.name](s) : [0, ''];
      d.badge.textContent = n ? (n > 99 ? '99+' : n) : ''; if (n) d.el.dataset.tip = text; else delete d.el.dataset.tip;
    }
  };

  // ── Offene Punkte unter den Kennzahlen ──
  const alerts = h('div.hud-alerts', { 'aria-live': 'polite' }), ready = new Map(); let alertKey = '', unfold = false, held = false; // ready: fertige Baustellen, die der Spieler noch nicht angesehen hat; held: von selbst angehalten
  const updateAlerts = (s) => {
    const list = [], pl = s.player, limit = sel.overdraftLimit(s), at = (id) => s.properties[id]?.address ?? '', go = (id) => () => app.select(id, { focus: true });
    if (pl.cash < 0) list.push(['bad', 'warn', pl.cash < -limit ? `Kontorahmen um ${eur(-limit - pl.cash)} überschritten. Noch ${plural(Math.max(1, 3 - pl.missed), 'Monat', 'Monate')}, ${sel.playerProperties(s).length ? 'dann verkauft die Bank' : 'dann ist Schluss'}.` : `Konto im Minus. Noch ${eur(limit + pl.cash)} bis zum Limit.`, () => openPanel('bank')]);
    const calls = callsOf(s), called = calls.reduce((a, c) => a + c.amount, 0);
    if (calls.length) list.push(['bad', 'bank', `Nachschuss ${eur(called)} bis Ende ${dateLabel(calls[0].month - 1)}${pl.cash < called ? `, dir fehlen ${eur(called - pl.cash)}` : ''}`, () => (canOpen('bank') ? app.openPanel('bank', { tab: 'loans' }) : null), `${calls.map((c) => `${c.bank}, ${at(c.propertyId)}: ${eur(c.amount)}`).join('. ')}. Das Haus ist weniger wert als der Kredit darauf. Die Bank bucht den Betrag ab, ob er da ist oder nicht.`]);
    for (const d of s.deals ?? []) list.push(['deal', 'doc', `Kauf finanzieren: ${at(d.propertyId)}`, () => openScene('finance', { dealId: d.id }), `Angebot gilt bis ${dateLabel(d.until)}. Danach platzt der Kauf${d.vadium ? ' und das Vadium ist weg' : ''}.`, d.id]);
    for (const a of (s.auctions ?? []).filter((x) => x.status === 'ready' || x.status === 'live')) list.push(['deal', 'gavel', `Zur Versteigerung: ${at(a.propertyId)}`, () => openScene('auction', { auctionId: a.id }), null, a.id]);
    const dates = (s.auctions ?? []).filter((x) => x.status === 'announced').sort((a, b) => a.month - b.month), soon = (a) => a.month - s.month <= 1;
    for (const a of dates.filter((x) => x.registered)) list.push([soon(a) ? 'deal' : '', 'gavel', `Versteigerung ${soon(a) ? 'nächsten Monat' : `im ${dateLabel(a.month)}`}: ${at(a.propertyId)}`, go(a.propertyId), `Du bist angemeldet. Geboten wird ab ${eur(a.minBid)}, du kannst derzeit bis ${eur(sel.auctionMaxBid(s, a))} gehen.`, a.id]);
    for (const [id, f] of ready) { const p = s.properties[id]; if (p?.owner !== 'player' || s.month - f.month > 5) { ready.delete(id); continue; } list.push(['done', 'check', `${f.build ? 'Neubau' : 'Baustelle'} fertig: ${p.address}`, go(id), idle(p) ? 'Jetzt fehlt nur noch ein Mieter. Das Inserat ist gratis.' : 'Schau dir an, was dabei herausgekommen ist.', id]); }
    for (const e of s.events?.active ?? []) { const d = sel.describeEvent(s, e); if (d) list.push(['', 'info', `Entscheidung offen: ${d.title}`, () => openScene('event', { uid: e.uid }), `Antworte bis ${dateLabel(e.month + 2)}, sonst wird ohne dich entschieden.`, e.uid]); }
    const empty = sel.played(s) ? sel.playerProperties(s).filter((p) => idle(p) && !ready.has(p.id)) : [];
    if (empty.length) list.push(['', 'key', empty.length === 1 ? `Leer ohne Inserat: ${empty[0].address}` : `${empty.length} Objekte stehen leer, ohne Inserat`, empty.length === 1 ? go(empty[0].id) : () => openPanel('objects'), `Solange niemand Mieter sucht, kostet dich das ${eur(empty.reduce((a, p) => a + sel.monthlyCosts(s, p), 0))} im Monat.`]);
    for (const a of dates.filter((x) => !x.registered && soon(x) && !auctionHurdle(s, x))) list.push(['', 'gavel', `Letzter Monat zum Anmelden: ${at(a.propertyId)}`, go(a.propertyId), `Wird nächsten Monat versteigert, ab ${eur(a.minBid)}. Zum Mitbieten hinterlegst du ${eur(a.vadium)} Vadium.`, a.id]);
    if ((held || !sel.played(s)) && !app.speed && !app.sceneStack.length) list.splice(held ? list.filter(([kind]) => kind === 'bad').length : list.length, 0, ['', 'play', `Die Zeit steht. Leertaste ${held ? 'setzt fort' : 'startet sie'}.`, () => app.setSpeed(app.lastSpeed), held ? 'Angehalten, weil etwas Wichtiges ansteht. Das lässt sich in den Einstellungen ausschalten.' : null]);
    const key = JSON.stringify([list, unfold]); if (key === alertKey) return; alertKey = key;
    const shown = unfold || list.length <= 4 ? list : list.slice(0, 3), more = list.length > 4 ? h('button.hud-alert.more', { type: 'button', onclick: () => { unfold = !unfold; updateAlerts(app.state); } }, unfold ? 'Weniger zeigen' : `${list.length - 3} weitere Hinweise`) : null;
    alerts.replaceChildren(...shown.map(([tone, name, text, run, tip]) => h(`button.hud-alert${tone ? '.' + tone : ''}`, { type: 'button', onclick: run, tip }, icon(name), h('span', text))), ...(more ? [more] : []));
  };

  // ── Aktuelles Ziel ──
  const goalBox = h('section.hud-goal.plate', { 'aria-label': 'Aktuelles Ziel' }), hiddenGoals = new Set(); let goalKey = '';
  const toMarket = ['Zum Markt', () => openPanel('market')];
  const show = (label, p) => [label, () => app.select(p.id, { focus: true })];
  /** Laufender Umbau, der auf dieses Ziel einzahlt. */
  const siteFor = (s, id) => (['fix-first', 'solid'].includes(id) ? sel.playerProperties(s).filter((p) => p.works).sort((a, b) => a.works.monthsTotal - a.works.monthsDone - b.works.monthsTotal + b.works.monthsDone)[0] ?? null : null);
  const goalStep = (s, id) => {
    const own = sel.playerProperties(s), first = (f) => own.find(f);
    if (id === 'fix-first' || id === 'solid') { const p = siteFor(s, id) ?? first((x) => x.type !== 'plot' && !x.works && !x.construction && (id === 'fix-first' || x.condition < 62)); return p ? show('Objekt zeigen', p) : toMarket; }
    if (id === 'first-tenant') { const a = first((x) => x.applicants.length), p = first((x) => sel.vacancy(x) > 0 && !x.works); return a ? ['Bewerbungen ansehen', () => openScene('applicants', { propertyId: a.id })] : p ? show('Leere Wohnung zeigen', p) : null; }
    if (id === 'buy-first' && s.deals[0]) return ['Kauf finanzieren', () => openScene('finance', { dealId: s.deals[0].id })];
    if (id === 'court') return ['Termine ansehen', () => openPanel('auctions')];
    if (id === 'helper') return ['Team ansehen', () => openPanel('team')];
    if (['inspect', 'haggle', 'haggle-five', 'buy-first', 'five', 'tenement'].includes(id)) return toMarket;
    if (id === 'hammer') return ['Termine ansehen', () => openPanel('auctions')];
    if (id === 'positive') return ['Objekte ansehen', () => openPanel('objects')];
    return ['Alle Ziele', () => openPanel('goals')];
  };
  const updateGoal = (s) => {
    const g = goalsNow(s)[0], off = !g || hiddenGoals.has(g.id) || app.settings.tutorial === false;
    const done = !off && (sel.goalDone ? sel.goalDone(s, g.id) : g.value[0] >= g.value[1]), site = off ? null : siteFor(s, g.id), ready = site ? dateLabel(s.month + Math.max(1, site.works.monthsTotal - site.works.monthsDone)) : '';
    const step = off || (done && !site) ? null : goalStep(s, g.id), key = off ? '' : `${g.id}|${g.value}|${step?.[0]}|${done}|${ready}`;
    root.classList.toggle('no-goal', off); if (key === goalKey) return; goalKey = key; if (off) { goalBox.replaceChildren(); return; }
    const [now, target] = g.value, fmt = target >= 1000 ? eurShort : num;
    const parts = [h('header', icon('goals'), h('h4', g.title), iconButton('close', 'Dieses Ziel ausblenden', () => { hiddenGoals.add(g.id); updateGoal(app.state); })),
      site ? h('p.hud-goal-state', icon('crane'), h('span', h('b', `Läuft, fertig im ${ready}.`), done ? ' Die Prämie kommt zum Monatswechsel.' : '')) : done ? h('p.hud-goal-state.good', icon('check'), h('span', h('b', 'Erledigt.'), ' Abgerechnet wird zum Monatswechsel.')) : h('p', g.text),
      target > 1 && !done ? h('div.hud-goal-meter', meter(now / target, 'sun'), h('span', `${fmt(now)} von ${fmt(target)}`)) : null,
      h('footer', g.reward && s.scenario !== 'sandbox' ? h('span', { tip: 'Wird dir gutgeschrieben, sobald du das Ziel erreichst.' }, `Prämie ${eur(g.reward)}`) : h('span'), step ? button(step[0], () => goalStep(app.state, g.id)?.[1](), { small: true, kind: 'quiet' }) : null)];
    goalBox.replaceChildren(...parts.filter(Boolean));
  };

  // ── Karten-Ebenen ──
  /** Beschriftung, Wert in der Legende, Wert am Haus, Erklärung */
  const word = (x) => capital(sel.conditionWord(x));
  const LAYERS = {
    price: ['Preis', eur, (x) => `${eur(x)} pro m²`, 'Kaufpreis pro m² für Wohnungen in gutem Zustand, je Bezirk.'],
    yield: ['Rendite', (x) => pct(x), (x) => pct(x), 'Jahresmiete geteilt durch geschätzten Wert. Je höher, desto eher trägt die Miete den Kredit.'],
    condition: ['Zustand', word, word, 'Nur eigene und besichtigte Häuser. Alle anderen bleiben grau.'],
    demand: ['Nachfrage', (x) => pct(x, 0), (x) => `${pct(x, 0)} vom Normalwert`, 'Wie rasch du Mieter und Käufer findest, je Bezirk. 100 % ist normal.'],
  };
  const layerSwitch = segmented(Object.entries(LAYERS).map(([k, v]) => [k, v[0]]), null, (key) => app.setOverlay(key), 'Karte einfärben nach');
  const ramp = app.world instanceof FlatMap ? [0, 0.25, 0.5, 0.75, 1].map((o) => `hsl(${215 - o * 175} 70% ${62 - o * 8}%)`) : OVERLAY_RAMP;
  const legend = h('div.hud-legend.plate', { style: { '--ramp': `linear-gradient(90deg, ${ramp.join(', ')})` } }); let layer = null;
  const updateLayer = (s) => {
    const def = LAYERS[app.overlay]; layer = def && s ? sel.overlay(s, app.overlay) : null;
    Object.keys(LAYERS).forEach((k, i) => layerSwitch.children[i].setAttribute('aria-pressed', String(k === app.overlay)));
    legend.classList.toggle('on', !!layer); if (!layer) return;
    legend.replaceChildren(h('div.hud-legend-scale', h('span', def[1](layer.low)), h('i'), h('span', def[1](layer.high))), h('p', def[3]));
  };

  /** Was Schilder, Punkte und Rahmen in der Stadt bedeuten. Karte und 3D-Stadt zeichnen verschieden. */
  const flat = app.world instanceof FlatMap, sample = (cls, style, name) => h(`i.key-${cls}`, { style }, name ? icon(name) : null);
  const rivalKeys = Object.values(RIVALS).map((r) => [sample(flat ? 'frame' : 'flag', { '--c': r.color }), r.name]);
  const KEYS = flat ? [[sample('dot', { '--c': '#1f4fa3' }), 'zu verkaufen'], [sample('dot', { '--c': '#b93a2b' }), 'wird versteigert'], [sample('frame', { '--c': '#f4bd38' }), 'gerade gewählt'], [sample('lot', {}), 'Baugrund'], [sample('frame', { '--c': '#1f4fa3' }), 'gehört dir'], [sample('star', {}, 'star'), 'beobachtest du'], ...rivalKeys]
    : [[sample('sign', { '--c': '#1f4fa3', '--i': '#fff' }, 'coin'), 'zu verkaufen'], [sample('sign', { '--c': '#b93a2b', '--i': '#fff' }, 'gavel'), 'wird versteigert'], [sample('sign', { '--c': '#f4bd38', '--i': '#14203a' }, 'people'), 'wartet auf deine Antwort'], [sample('sign', { '--c': '#fff', '--i': '#1f7d66' }, 'coin'), 'verkaufst du gerade'], [sample('sign', { '--c': '#fff', '--i': '#1f4fa3' }, 'hammer'), 'deine Baustelle'], [sample('sign', { '--c': '#fff', '--i': '#1f4fa3' }, 'crane'), 'Neubau'], [sample('star', {}, 'star'), 'beobachtest du'], [sample('flag', { '--c': '#1f4fa3' }), 'gehört dir'], ...rivalKeys];
  const mapKey = h('div.hud-key.plate', { 'aria-label': 'Legende' }, h('header', h('h4', 'Legende'), iconButton('close', 'Legende schließen (I)', () => toggleKey(false))), h('ul', KEYS.map(([mark, text]) => h('li', mark, h('span', text)))));
  const keyButton = iconButton('info', 'Legende: Was Punkte, Rahmen und Schilder bedeuten (I)', () => toggleKey());
  function toggleKey(on = !mapKey.classList.contains('on')) { mapKey.classList.toggle('on', on); keyButton.setAttribute('aria-expanded', String(on)); }

  // ── Schlagzeile und Meldungen ──
  const headline = h('span'), headIcon = h('span.hud-news-icon'), news = h('button.hud-news', { type: 'button', tip: 'Zeitung öffnen', onclick: () => openPanel('news') }, headIcon, headline); let newsId = null;
  const updateNews = (s) => {
    const n = s.news?.[0]; if (!n || n.id === newsId) return; newsId = n.id;
    headline.textContent = n.headline; headIcon.replaceChildren(icon({ up: 'up', down: 'down' }[n.tone] ?? 'news')); headIcon.dataset.tone = n.tone;
    headline.classList.remove('new'); void headline.offsetWidth; headline.classList.add('new');
  };
  const log = h('section.hud-log.plate', { 'aria-label': 'Meldungen' }), logCount = h('span.dock-badge'); let unread = 0;
  const logButton = iconButton('bell', 'Alle Meldungen', () => toggleLog()); logButton.append(logCount);
  const updateLog = () => { logCount.textContent = unread ? Math.min(99, unread) : ''; };
  function toggleLog(on = !log.classList.contains('on')) {
    log.classList.toggle('on', on); logButton.setAttribute('aria-expanded', String(on)); if (!on || !app.state) return;
    unread = 0; updateLog();
    const list = [...(app.state.notices ?? [])].sort((a, b) => b.month - a.month || weight(a) - weight(b));
    log.replaceChildren(h('header', h('h3', 'Meldungen'), iconButton('close', 'Schließen', () => toggleLog(false))), list.length ? h('ul.scroll', list.slice(0, 40).map((n) => h('li', h('button', { type: 'button', disabled: !n.propertyId, onclick: () => { toggleLog(false); app.select(n.propertyId, { focus: true }); } },
      h(`span.${n.tone === 'info' ? 'muted' : n.tone}`, icon(n.tone === 'good' ? 'check' : n.tone === 'bad' ? 'warn' : 'info')), h('span', n.text), h('small', dateLabel(n.month)))))) : h('p.empty', 'Noch nichts passiert. Das ändert sich.'));
  }
  document.addEventListener('pointerdown', (e) => { if (!log.contains(e.target) && !logButton.contains(e.target)) toggleLog(false); });

  // ── Schild am Mauszeiger ──
  const hover = h('div.hud-hover.plate'), mouse = { x: 0, y: 0, city: false }; let hoverId = null;
  const updateHover = () => {
    const s = app.state, p = app.mode === 'play' && mouse.city && !app.sceneStack.length && hoverId !== app.selected ? s?.properties[hoverId] : null;
    hover.classList.toggle('on', !!p); if (!p) return;
    const l = sel.listingFor(s, p.id), a = sel.auctionFor(s, p.id), mine = p.owner === 'player', value = layer?.values[p.id];
    const facts = [['Eigentümer', mine ? 'du' : sel.ownerName(s, p)]];
    if (mine) facts.push(p.construction ? ['Baustelle', p.construction.name] : p.type === 'plot' ? ['Kosten im Monat', eur(sel.monthlyCosts(s, p))] : p.works ? ['Baustelle', p.works.name] : ['Bleibt im Monat', eurSigned(sel.netRent(s, p)), { tone: sel.netRent(s, p) < 0 ? 'bad' : 'good' }]);
    if (mine && p.applicants.length) facts.push(['Bewerbungen', p.applicants.length]);
    if (mine && p.sale?.offers.length) facts.push(['Kaufangebote', p.sale.offers.length]);
    if (l) facts.push(['Kaufpreis', eur(l.ask)]);
    if (a) facts.push(['Versteigerung', `ab ${eur(a.minBid)}`]);
    if (layer) facts.push([LAYERS[layer.key][0], value == null ? 'unbekannt' : LAYERS[layer.key][2](layer.low + value * (layer.high - layer.low))]);
    hover.replaceChildren(sign(p.address, true), h('p', `${sel.typeName(p)} im Bezirk ${DISTRICTS[p.district].name}`), rows(facts), h('p.small', 'Klicken für Details'));
    placeHover();
  };
  const placeHover = () => {
    const w = hover.offsetWidth, t = hover.offsetHeight;
    hover.style.transform = `translate(${mouse.x + 22 + w > innerWidth - 8 ? mouse.x - w - 16 : mouse.x + 22}px, ${Math.max(8, Math.min(innerHeight - t - 8, mouse.y + 18))}px)`;
  };
  document.addEventListener('pointermove', (e) => {
    const city = e.target.id === 'city' && !e.buttons, was = mouse.city; Object.assign(mouse, { x: e.clientX, y: e.clientY, city });
    if (city !== was) updateHover(); else if (city && hover.classList.contains('on')) placeHover();
  });
  app.world.on('hover', (id) => { hoverId = id; updateHover(); });

  // ── Aufbau ──
  const root = h('div.hud', { hidden: true },
    h('div.hud-top', firm, h('div.hud-figures.plate', figures.map((f) => f.el)), time),
    dock.length ? h('nav.hud-dock.plate', { 'aria-label': 'Fenster' }, dock.map((d) => d.el)) : null, alerts,
    h('div.hud-bottom', h('div.hud-bottom-row', goalBox, h('div.hud-strip-wrap', h('div.hud-strip.plate', h('div.hud-keys', mapKey, legend), log, keyButton, layerSwitch, news, logButton)))));
  ui.append(root, pop, hover);

  const updateAll = () => {
    const s = app.state; root.hidden = app.mode !== 'play' || !s;
    if (root.hidden) { showPop(null); updateHover(); return; }
    dateMonth.textContent = monthName(s.month); dateYear.textContent = yearOf(s.month);
    updateFirm(s); updateFigures(s); updateDock(s); updateAlerts(s); updateGoal(s); updateLayer(s); updateNews(s); updateLog(); updateHover();
  };

  /** Wie wichtig ist eine Meldung? Geld vor Gericht vor fertigen Baustellen vor allem anderen. */
  const weight = (n) => (/Konto|Notverkauf|Nachschuss|geplatzt|gedeckt|fällig/.test(n.text) && n.tone !== 'good' ? 0 : /ersteigerung|Vadium/.test(n.text) ? 1 : /fertig/.test(n.text) ? 2 : n.tone === 'bad' ? 3 : /ewerbung|Kaufangebot/.test(n.text) ? 4 : n.tone === 'good' ? 5 : 6);

  // ── Nach jedem Monat: eins nach dem anderen ──
  const queue = [], asked = new Set(); let busy = false;
  const pump = async () => {
    if (busy) return; busy = true;
    while (queue.length && app.mode === 'play') try { await queue.shift()(); } catch (e) { console.error('Dialog fehlgeschlagen', e); app.sceneStack.at(-1)?.close(null); }
    busy = false;
  };
  const later = (name, params) => queue.push(() => openScene(name, params));
  const showNotices = (report) => {
    const list = report.notices.filter((n) => !(report.levelUp && n.text.startsWith('Stufe '))).sort((a, b) => weight(a) - weight(b)), show = (some) => some.reverse().forEach((n) => app.toast(n.tone, n.text, n.propertyId)); // zuletzt gezeigt steht ganz oben
    if (list.length <= 3) { show(list); return; }
    const single = list.filter((n) => weight(n) < 4).slice(0, 2), rest = list.slice(single.length);
    app.toast(rest[0].tone, `${single.length ? `${rest.length} weitere` : rest.length} Meldungen, darunter: ${rest[0].text}`);
    $('toasts').lastElementChild?.addEventListener('click', () => toggleLog(true));
    show(single);
  };
  /** Neubau fertig, Termin vor Gericht oder ein Nachschuss, der nicht gedeckt ist: Da soll niemand mit dreifacher Geschwindigkeit vorbeilaufen. */
  const holdOn = (s, report) => {
    if (!app.settings.pauseOnNews || !app.speed || !(report.finished.some((f) => f.kind === 'construction') || s.auctions.some((a) => a.registered && a.status === 'announced' && a.month === s.month + 1) || callsOf(s).reduce((a, c) => a + c.amount, 0) > Math.max(0, s.player.cash))) return;
    app.setSpeed(0); held = true;
  };
  app.on('month', (report) => {
    const s = app.state;
    unread += report.notices.length;
    for (const f of report.finished) { app.world.burst(f.propertyId, 'done'); if (f.propertyId !== app.selected) ready.set(f.propertyId, { build: f.kind === 'construction', month: s.month }); }
    holdOn(s, report);
    if (report.over) { queue.length = 0; later('gameover'); showNotices(report); pump(); return; }
    if (report.yearReport) later('year', { report: report.yearReport });
    if (report.levelUp) later('levelup', { level: report.levelUp });
    if (s.flags.won === report.month) later('victory');
    for (const auctionId of report.liveAuctions) later('auction', { auctionId });
    for (const { uid } of s.events.active) {
      if (asked.has(uid)) continue; asked.add(uid);
      if (app.settings.pauseOnEvent) queue.push(() => (s.events.active.some((e) => e.uid === uid) ? openScene('event', { uid }) : null));
      else { const d = sel.describeEvent(s, s.events.active.find((e) => e.uid === uid)); if (d) app.toast('info', `${d.title}: Das musst du entscheiden.`); }
    }
    // Hinweise erst zeigen, wenn kein Dialog mehr darüber liegt
    if (queue.length || busy) { queue.push(() => showNotices(report)); pump(); } else showNotices(report);
  });

  app.on('game', (s) => {
    app.world.setOverlay(null); $('toasts').replaceChildren(); queue.length = 0; ready.clear(); held = unfold = false; asked.clear(); s.events.active.forEach((e) => asked.add(e.uid)); hiddenGoals.clear(); unread = 0; newsId = null; goalKey = alertKey = '-'; hoverId = null;
    lastLook = sel.played(s) ? s.month : -1; figures.forEach((f) => f.reset()); toggleLog(false); ui.classList.remove('bare');
    if (s.over) { later('gameover'); queueMicrotask(pump); }
  });
  app.on('menu', () => { if (app.overlay) app.setOverlay(app.overlay); queue.length = 0; $('toasts').replaceChildren(); ui.classList.remove('bare'); toggleLog(false); updateAll(); });
  app.on('change', updateAll);
  app.on('speed', () => { updateSpeed(); if (app.speed) held = false; if (app.state && app.mode === 'play') updateAlerts(app.state); });
  app.on('overlay', () => { updateLayer(app.state); updateHover(); });
  // Freier Platz zwischen den Seitenfenstern, für alles, was mittig steht
  const measure = () => {
    const play = app.mode === 'play' && !ui.classList.contains('bare'), shown = (q) => { const el = ui.querySelector(q); return el?.offsetWidth ? el : null; }, left = shown('.panel.left'), right = shown('.panel.right'), low = (right ?? left)?.offsetTop > innerHeight * 0.4;
    // Die Stadt rückt ins Freie: zwischen die Fenster, in schmalen Rahmen darüber
    const side = (el, x) => (play && el && !low ? x : 0), under = play && low ? innerHeight - (right ?? left).offsetTop : 0;
    app.world.setInsets?.(side(left, left ? left.offsetLeft + left.offsetWidth : 0), side(right, right ? innerWidth - right.offsetLeft : 0), under ? root.firstChild.offsetHeight : 0, under);
    // Liegt das Fenster unten, ist oben die ganze Breite frei
    root.classList.toggle('low', under > 0); ui.style.setProperty('--toast-bottom', `${under ? under + 10 : 82}px`);
    ui.style.setProperty('--free-left', `${left && !low ? left.offsetLeft + left.offsetWidth + 12 : 108}px`); ui.style.setProperty('--free-right', `${right && !low ? innerWidth - right.offsetLeft + 12 : 14}px`);
  };
  app.on('panel', () => { measure(); updateDock(app.state); });
  app.on('select', (id) => { measure(); updateHover(); if (ready.delete(id)) updateAlerts(app.state); });
  app.on('game', measure); app.on('menu', measure); app.on('change', measure);
  addEventListener('resize', measure); measure();
  app.on('settings', () => { updateSettings(); applyAudio(); if (app.state && app.mode === 'play') updateGoal(app.state); });
  updateSpeed(); updateSettings(); applyAudio();

  let share = -1;
  const frame = (now) => {
    if (app.mode === 'play') {
      if (app.progress !== share) { share = app.progress; dateBar.style.transform = `scaleX(${share.toFixed(3)})`; }
      for (const f of running) f.step(now);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // ── Tastatur ──
  // Nach einem Mausklick soll die Leertaste die Zeit steuern und nicht den zuletzt geklickten Knopf
  root.addEventListener('click', (e) => { if (e.detail) document.activeElement?.blur(); });
  const typing = (el) => /^(TEXTAREA|SELECT)$/.test(el?.tagName) || (el?.tagName === 'INPUT' && !/^(range|checkbox|radio|button|file)$/.test(el.type));
  const trapFocus = (e) => {
    const list = [...app.sceneStack.at(-1).wrap.querySelectorAll('button:not(:disabled), input, select, textarea, a[href], [tabindex="0"]')].filter((x) => x.offsetParent); if (!list.length) return;
    const i = list.indexOf(document.activeElement), next = e.shiftKey ? (i <= 0 ? list.length - 1 : null) : i === list.length - 1 || i < 0 ? 0 : null;
    if (next !== null) { e.preventDefault(); list[next].focus(); }
  };
  const escape = () => {
    if (app.sceneStack.length) app.closeScene();
    else if (app.mode !== 'play') return false;
    else if (ui.classList.contains('bare')) { ui.classList.remove('bare'); measure(); }
    else if (log.classList.contains('on')) toggleLog(false);
    else if (app.panel) app.closePanel();
    else if (app.selected) app.select(null);
    else openScene('pause');
    return true;
  };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (e.key === 'Escape') { if (escape()) e.preventDefault(); return; }
    if (e.key === 'Tab' && app.sceneStack.length) { trapFocus(e); return; }
    if (app.mode !== 'play' || app.sceneStack.length || typing(e.target)) return;
    if (e.code === 'Space') { if (e.target.matches?.('button:focus-visible')) return; e.preventDefault(); if (!e.repeat) app.togglePause(); return; }
    if (e.repeat) return;
    if (/^[123]$/.test(e.key)) { app.setSpeed(Number(e.key)); return; }
    const key = e.key.toLowerCase();
    if (key === 'h') { ui.classList.toggle('bare'); measure(); return; }
    if (key === 'i') { toggleKey(); return; }
    const panel = Object.entries(app.panels).find(([, def]) => def.key?.toLowerCase() === key); if (panel) app.togglePanel(panel[0]);
  });
}

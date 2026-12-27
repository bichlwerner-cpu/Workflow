/** Zwangsversteigerung live: Einlass, Saal, Bieten im Takt der Richterin, Zuschlag oder Vadium zurück. */
import { h } from './dom.js';
import { button, note, segmented, slider, tag } from './components.js';
import { buyingCostRate } from '../sim/bank.js';
import { eur, eurShort, pct } from '../sim/format.js';
import { createCourt } from './scenes-deals-court.js';
import { TERMS, conditionText, facts, field, figure, gone, head, keyed, lines, liveButton, moneyField, monthsDative, niceStep, redraw, snap, stamp, until } from './scenes-deals-common.js';

let running = false, pace = 'calm';
const PACE = { calm: 1.55, brisk: 1 };

export const auction = {
  width: 1200,
  /** Während geboten wird, lässt sich der Saal nicht wegklicken. */
  get dismissable() { return !running; },
  render(root, app, { auctionId }, close) {
    const { state, sel } = app, a = state.auctions.find((x) => x.id === auctionId);
    if (!a) return gone(root, close, 'Dieser Termin ist vorbei', 'Das Gericht hat die Versteigerung schon abgeschlossen.');
    if (a.status === 'announced') return waiting(root, app, a, close);
    if (a.status === 'done') return gone(root, close, 'Der Hammer ist gefallen', a.result?.winner ? a.result.winner === 'player' ? `Du hast den Zuschlag bei ${eur(a.result.price)} bekommen.` : `Ersteigert von ${a.result.by ?? a.result.winner}, um ${eur(a.result.price)}.` : 'Es gab kein Gebot.');

    const p = state.properties[a.propertyId], est = sel.estimate(state, p), costRate = buyingCostRate(state, 'auction');
    const max = () => sel.auctionMaxBid(state, a), court = createCourt(), live = () => a.live;
    let timer = 0, alive = true, quitting = false, fair = snap(est.mid / (1 + costRate), 1000), limit = Math.max(a.minBid, Math.min(max(), fair));
    const proposal = limit;
    let shown = 0;
    /** Wer nach einem Sprunggebot sichtbar aufgegeben hat. Stilles Aussteigen bleibt unsichtbar. */
    const gaveUp = new Set();
    root.classList.add('deal', 'deal-auction');
    const desk = h('div.deal-desk'), voice = h('p.deal-voice', { 'aria-live': 'polite' }), picture = h('div.deal-court-box', court.svg);
    const say = (t) => { court.say(t); voice.textContent = t; };
    root.append(head('Versteigerung im Bezirksgericht', p, null, h('span.muted', a.reason)), picture, voice, desk);

    // ── Limit: gilt vor und während der Versteigerung ──
    const limitOut = h('b.deal-limit-value'), limitText = h('small');
    const limitRange = slider({ min: a.minBid, max: Math.max(a.minBid + 1000, limit, Math.min(max(), snap(a.appraisal * 1.4, 1000))), step: Math.min(5000, niceStep(a.appraisal)), value: limit, label: 'Dein Limit', oninput: (v) => { limit = v; drawLimit(); if (running) drawDesk(); } });
    const limitBox = h('div.deal-limit', field('Dein Limit', limitOut, keyed(limitRange, 'limit'), 'Nur für dich. Über diesen Betrag lässt dich das Spiel nicht bieten, außer du schiebst ihn selbst hinauf.'), limitText);
    function drawLimit() {
      const total = limit * (1 + costRate), over = total > est.high;
      limitOut.textContent = eur(limit); limitText.className = over ? 'bad' : '';
      limitText.textContent = `Mit Nebenkosten ${eur(snap(total, 1000))}. ${over ? 'Das ist mehr als dein Schätzwert.' : total < est.low ? 'Das wäre ein gutes Geschäft.' : 'Das liegt im Rahmen deiner Schätzung.'}`;
    }
    drawLimit();

    // ── Einlass ──
    function drawEntry() {
      court.board('Geringstes Gebot', eur(a.minBid), 'die Hälfte des Schätzwerts'); court.lamps(0); court.countdown(0);
      const can = max() >= a.minBid;
      desk.replaceChildren(
        h('section', h('h3', 'Worum es geht'), lines([
          ['Objekt', facts(p)], ['Zustand', conditionText(p)], p.type !== 'plot' ? ['Vermietung', p.units > 1 ? `${p.occupied} von ${p.units} vermietet` : p.occupied ? 'vermietet' : 'leer'] : null,
          ['Schätzwert des Gerichts', eur(a.appraisal), { tip: TERMS.schaetz }], ['Deine Schätzung', `${eurShort(est.low)} bis ${eurShort(est.high)}`],
        ])),
        h('section', h('h3', 'Dein Rahmen'), limitBox, lines([['Höchstens finanzierbar', eur(max()), { tip: 'Aus deinem Konto, dem Vadium und dem höchsten Kredit, den dir derzeit eine Bank gibt.' }], ['Hinterlegtes Vadium', eur(a.vadium), { tip: TERMS.vadium }]]), h('p.muted.deal-limit-note', limit >= max() ? 'Weiter reicht dein Geld derzeit nicht. Mit etwas Glück genügt es, sicher ist hier nichts.' : proposal > fair ? 'Schon das geringste Gebot kostet mit Nebenkosten mehr, als das Haus nach deiner Schätzung wert ist. Zuschauen ist hier keine Schande.' : `Bei ${eur(proposal)} zahlst du mit Nebenkosten ungefähr, was das Haus nach deiner Schätzung wert ist. Oft bietet jemand mehr.`), p.inspected < 2 ? tag('Mängel sind möglich, es gibt kein Gutachten', 'sun', 'warn') : null),
        h('section.deal-entry-go', h('p', 'Geboten wird laut und schnell. Nach dem dritten Aufruf ohne neues Gebot fällt der Hammer. Jedes Gebot ist bindend.'),
          keyed(button('Saal betreten', enter, { icon: 'gavel', wide: true, reason: can ? null : `Du kannst derzeit nur ${eur(max())} finanzieren, das geringste Gebot ist ${eur(a.minBid)}.` }), 'enter'),
          can ? null : button('Zuschauen und Vadium zurückholen', () => { enter(); quit(); }, { kind: 'quiet', wide: true }),
          button('Noch einmal hinaus', () => { close(null); app.select(p.id, { focus: true }); }, { kind: 'quiet', wide: true, tip: 'Der Termin ist noch diesen Monat. Kommst du nicht, versteigert das Gericht ohne dich und gibt das Vadium zurück.' })));
    }

    // ── Im Saal ──
    const status = h('p.deal-status'), hint = h('p.deal-bid-hint'), history = h('ol.deal-bids'), min = () => (live().leader ? live().price + live().step : live().price);
    const main = liveButton(() => bid(min()), { guard: 260 }), jumps = [liveButton(() => bid(jump(0.06)), { kind: 'quiet', guard: 260 }), liveButton(() => bid(jump(0.13)), { kind: 'quiet', guard: 260 })];
    let own = 0; const ownField = moneyField({ value: 0, step: 5000, label: 'Eigenes Gebot in Euro', oninput: (v) => { own = v; drawDesk(); }, onenter: () => bid(own) }), ownGo = liveButton(() => bid(own), { kind: 'quiet', guard: 0 });
    const leave = liveButton(() => quit(), { kind: 'quiet', small: true });
    // Aufrunden: Erst über 5 % Aufschlag erschrickt jemand
    const jump = (share) => Math.ceil((min() + live().price * share) / live().step) * live().step;
    const nameOf = (id) => live().bidders.find((b) => b.id === id)?.name;
    function blocked(x) {
      if (quitting) return 'Du hast den Saal verlassen.';
      if (live().leader === 'player') return 'Du führst bereits. Gegen dich selbst bieten bringt nichts.';
      if (x > max()) return `Mehr als ${eur(max())} kannst du nicht finanzieren.`;
      if (x > limit) return `Das ist über deinem Limit von ${eur(limit)}. Du kannst es links hinaufschieben.`;
      return x < min() ? `Mindestens ${eur(min())}.` : null;
    }
    function drawHall() {
      const paceSeg = segmented([['calm', 'Ruhig'], ['brisk', 'Flott']], pace, (v) => { pace = v; drawHall(); }, 'Tempo der Versteigerung');
      [...paceSeg.children].forEach((b, i) => keyed(b, `pace-${i}`));
      redraw(desk, h('section', limitBox, h('div.deal-hall-facts', figure('Schätzwert', eurShort(a.appraisal), 'laut Gericht'), figure('Finanzierbar', eurShort(max()), 'höchstens')), h('div.row', h('small', 'Tempo'), paceSeg)),
        h('section.deal-bidding', status, main, h('div.deal-jumps', jumps), h('div.deal-own', ownField, ownGo), hint), h('section', h('div.row.between', h('h3', 'Gebote'), leave), history));
      drawDesk();
    }
    function drawDesk() {
      const l = live(), leads = l.leader === 'player', m = min();
      if (own < m) { own = m; ownField.set(m); } ownField.limit(m, 1e9);
      status.replaceChildren(...(leads ? [h('b.good', 'Du führst'), ` mit ${eur(l.price)}. Jetzt heißt es warten.`] : l.leader ? [h('b', nameOf(l.leader)), ` führt mit ${eur(l.price)}.`] : ['Noch hat niemand geboten.']));
      main.set(leads ? { label: 'Höchstgebot liegt bei dir', blocked: true } : { label: `${eur(m)} bieten`, reason: blocked(m) });
      jumps.forEach((b, i) => { const x = jump([0.06, 0.13][i]); b.set({ label: eur(x), sub: i ? 'großer Sprung' : 'Sprung', reason: leads ? null : blocked(x), blocked: leads, tip: leads ? null : 'Ein Sprung von mehr als 5 % kann nervöse Bieter vertreiben. Den Aufschlag zahlst du aber selbst.' }); });
      ownGo.set({ label: 'bieten', reason: leads ? null : blocked(own), blocked: leads });
      leave.set({ label: 'Aussteigen', reason: leads ? 'Dein Gebot ist bindend. Aussteigen geht erst, wenn dich jemand überbietet.' : quitting ? 'Du bist schon draußen.' : null, tip: 'Du bietest nicht mehr mit und bekommst dein Vadium zurück.' });
      if (l.log.length !== shown) { shown = l.log.length; history.replaceChildren(...l.log.slice(-5).reverse().map((x) => h(`li${x.who === 'player' ? '.me' : ''}`, h('span', x.name), h('b', eur(x.amount))))); }
      if (!l.log.length) history.replaceChildren(h('li.none', 'Noch keine Gebote'));
      court.board(l.leader ? 'Höchstgebot' : 'Geringstes Gebot', eur(l.price), leads ? 'Nummer 7, das bist du' : l.leader ? nameOf(l.leader) : 'Wer beginnt?');
      for (const b of l.bidders) {
        const has = l.log.some((x) => x.who === b.id), scared = gaveUp.has(b.id);
        court.state(b.id, b.id === l.leader ? 'führt' : scared ? 'legt die Tafel weg' : has ? 'bietet mit' : 'wartet ab', { up: b.id === l.leader, out: scared });
        court.mood(b.id, b.id === l.leader ? 78 : scared ? 18 : has ? 48 : 55);
      }
      court.mine(leads);
    }

    function enter() {
      if (running || a.status === 'live') return;
      const r = app.act('openAuction', { auctionId }, { silent: true });
      if (!r.ok || !r.live) { app.toast('bad', r.error ?? 'Der Saal ist noch geschlossen.'); return; }
      begin();
    }
    function begin() {
      running = true; court.seat(live().bidders); own = min(); ownField.set(own); drawHall(); app.audio.setMood('auction'); app.audio.play('hammer'); court.hammer(2);
      say(live().leader ? `${eur(live().price)} sind geboten. Wir setzen fort.` : `Geringstes Gebot ${eur(a.minBid)}. Wer beginnt?`);
      hint.textContent = 'Die Leiste auf der Tafel zeigt, wie lange du noch Zeit hast.';
      schedule(2600); if (!main.hasAttribute('aria-disabled')) main.focus({ preventScroll: true });
    }
    /** Unten im Preis geht es flott, nah am Schätzwert wird jeder Schritt zäh. */
    const rush = () => Math.min(1, Math.max(0.55, 0.55 + (live().price / a.appraisal - 0.5) * 1.3));
    function schedule(ms) {
      clearTimeout(timer); if (!alive) return;
      const going = live().going, wait = quitting ? 260 : ms ?? (going ? 1500 + Math.random() * 500 : (1000 + Math.random() * 700) * rush()) * PACE[pace];
      court.countdown(wait); timer = setTimeout(tick, wait);
    }
    function tick() {
      if (!alive) return;
      if (document.hidden) { timer = setTimeout(tick, 500); return; }
      // Wer ausgestiegen ist, sieht nur noch den Zeitraffer.
      let r, rounds = quitting ? 5 : 1; do r = app.act('auctionTick', { auctionId }, { silent: true }); while (--rounds && (r.type === 'bid' || r.type === 'going'));
      if (r.type === 'bid') {
        app.audio.play('bid'); court.lamps(0);
        say(Math.random() < 0.5 ? `${r.name} bietet ${eur(r.amount)}.` : `${eur(r.amount)} sind geboten. Wer bietet mehr?`);
      } else if (r.type === 'going') {
        app.audio.play('tick'); court.lamps(r.n);
        say(!live().leader ? (r.n === 1 ? 'Kein Gebot? Zum Ersten …' : '… und zum Zweiten …') : r.n === 1 ? `${eur(live().price)} zum Ersten …` : '… und zum Zweiten …');
      } else { finish(r); return; }
      drawDesk(); schedule();
    }
    function bid(amount) {
      if (!running || blocked(amount)) return;
      const active = live().bidders.filter((b) => b.active).map((b) => b.id), r = app.act('bid', { auctionId, amount }, { silent: true });
      if (!r.ok) { if (live().leader !== 'player') hint.textContent = r.error; return; }
      const scared = live().bidders.filter((b) => active.includes(b.id) && !b.active);
      scared.forEach((b) => { gaveUp.add(b.id); });
      app.audio.play('bid'); court.lamps(0);
      say(scared.length ? `${eur(amount)} von Nummer 7! Da wird es still im Saal.` : `${eur(amount)} von Nummer 7. Wer bietet mehr?`);
      hint.textContent = scared.length ? `Dein Sprung hat gewirkt: ${scared.map((b) => b.name).join(' und ')} ${scared.length > 1 ? 'legen' : 'legt'} die Tafel weg.` : '';
      drawDesk(); schedule(1700 * rush() * PACE[pace]);
    }
    function quit() { if (!running || live().leader === 'player') return; quitting = true; hint.textContent = 'Du schaust von der Tür aus zu, das Vadium kommt gleich zurück.'; drawDesk(); schedule(); }

    // ── Zuschlag ──
    function finish(r) {
      running = false; clearTimeout(timer); drawDesk();
      if (live().leader) for (const b of live().bidders) b.id === live().leader ? court.state(b.id, 'bekommt es', { up: true }) : court.state(b.id, 'geht leer aus', { out: true });
      court.countdown(0); court.lamps(3); court.hammer(1); app.audio.play('hammer');
      const won = r.type === 'sold' && r.who === 'player', deal = won ? r.deal : null;
      say(r.type === 'unsold' ? 'Kein Gebot. Die Versteigerung ist gescheitert.' : won ? 'Und zum Dritten! Zuschlag an Nummer 7.' : `Und zum Dritten! Zuschlag bei ${eur(r.amount)}.`);
      court.board(r.type === 'unsold' ? 'Kein Zuschlag' : 'Zuschlag bei', r.type === 'unsold' ? '–' : eur(r.amount), won ? 'Nummer 7, das bist du' : r.name ?? 'niemand hat geboten');
      setTimeout(() => app.audio.play(won ? 'win' : 'lose'), 420);
      root.classList.add('over');
      const total = won ? sel.dealQuote(state, deal).costSum + r.amount : 0, gap = r.amount - limit;
      desk.className = 'deal-ending';
      desk.replaceChildren(...(won ? [stamp('Zuschlag', 'good'),
        h('div.deal-ending-text', h('h3', `Ersteigert um ${eur(r.amount)}`), h('p', `Das sind ${pct(r.amount / a.appraisal, 0)} des Schätzwerts. Mit Nebenkosten zahlst du ${eur(total)}, dein Vadium von ${eur(a.vadium)} wird angerechnet.`), h('p.muted', `Zahl bis ${until(deal.until)}, sonst verfällt das Vadium.`)),
        h('div.deal-ending-go', keyed(button('Jetzt finanzieren', () => { close({ dealId: deal.id }); app.openScene('finance', { dealId: deal.id }); }, { icon: 'bank' }), 'go'), button('Später', () => close({ dealId: deal.id }), { kind: 'quiet' }))]
        : [h('div.deal-ending-text', h('h3', r.type === 'unsold' ? 'Niemand hat geboten' : `${r.name} bekommt den Zuschlag`), h('p', `Dein Vadium von ${eur(a.vadium)} ist wieder auf deinem Konto.`), r.type === 'unsold' ? null : h('p', gap >= 0 ? `${eur(r.amount)} waren ${gap < 1000 ? 'genau an deinem Limit' : `${eur(gap)} über deinem Limit`}. Richtig, dass du dort aufgehört hast.` : r.amount + (live().step ?? 0) <= limit ? `Bis zu deinem Limit wären noch ${eur(-gap)} Luft gewesen.` : 'Der nächste Schritt wäre schon über deinem Limit gewesen. Knapp daneben, aber richtig aufgehört.')),
          h('div.deal-ending-go', keyed(button('Zurück zur Stadt', () => close({ lost: true })), 'go'))]));
      desk.querySelector('[data-k=go]').focus({ preventScroll: true }); app.shield();
    }

    /** Nach einem Klick ins Leere soll Enter trotzdem mitbieten. */
    const onKey = (e) => { if (running && e.key === 'Enter' && document.activeElement === document.body) { main.focus({ preventScroll: true }); e.preventDefault(); bid(min()); } };
    document.addEventListener('keydown', onKey);
    if (a.status === 'live') begin(); else { drawEntry(); requestAnimationFrame(() => court.say(`Aufgerufen wird: ${p.address}.`)); }
    const quiet = { boom: 'boom', crisis: 'crisis' }[state.market.phase] ?? 'calm';
    return () => { alive = false; running = false; app.audio.setMood(quiet); clearTimeout(timer); document.removeEventListener('keydown', onKey); };
  },
};

/** Termin steht erst bevor: Eckdaten und Anmeldung. */
function waiting(root, app, a, close) {
  const { state, sel } = app, p = state.properties[a.propertyId], est = sel.estimate(state, p), left = Math.max(1, a.month - state.month);
  const hurdle = a.registered ? null : state.player.cash < a.vadium ? `Für das Vadium fehlen dir ${eur(a.vadium - state.player.cash)}.` : sel.auctionHurdle?.(state, a) ?? null;
  root.classList.add('deal', 'deal-gone'); root.style.setProperty('--scene-w', '640px');
  root.append(head('Zwangsversteigerung', p, () => close(null), h('span.muted', a.reason)), h('div.body.stack', lines([['Objekt', facts(p)], ['Zustand', conditionText(p)], ['Termin', `in ${monthsDative(left)}`], ['Schätzwert des Gerichts', eur(a.appraisal), { tip: TERMS.schaetz }], ['Geringstes Gebot', eur(a.minBid)], ['Deine Schätzung', `${eurShort(est.low)} bis ${eurShort(est.high)}`], ['Vadium', eur(a.vadium), { tip: TERMS.vadium }], ['Du kannst bieten bis', eur(sel.auctionMaxBid(state, a)), { tone: sel.auctionMaxBid(state, a) < a.minBid ? 'bad' : null, tip: 'Aus deinem Konto und dem höchsten Kredit, den dir derzeit eine Bank gibt. Nebenkosten sind schon abgezogen.' }]])),
    h('p', a.registered ? 'Du bist angemeldet. Das Gericht ruft dich, sobald der Termin da ist.' : 'Wer mitbieten will, hinterlegt vorher das Vadium. Wer nicht gewinnt, bekommt es zurück.'), hurdle ? note(hurdle, 'bad') : '',
    h('footer', button('Schließen', () => close(null), { kind: 'quiet' }), a.registered ? null : Object.assign(button(`${eur(a.vadium)} Vadium hinterlegen`, () => { if (app.act('registerAuction', { auctionId: a.id }).ok) close({ registered: true }); }, { reason: hurdle }), { autofocus: !hurdle })));
}

/** Verhandlung mit dem Verkäufer: Gespräch, Argumente, Preislineal, Handschlag oder Abgang. */
import { h, icon } from './dom.js';
import { button, meter, slider, tag } from './components.js';
import { portrait } from './portrait.js';
import { ARGUMENTS, MOTIVES, PHASES } from '../sim/constants.js';
import { defectName } from '../sim/property.js';
import { eur, eurShort, num, pct } from '../sim/format.js';
import { facts, figure, gone, head, keyed, liveButton, moneyField, niceStep, outlook, redraw, snap, stamp, until } from './scenes-deals-common.js';

/** Was du sagst, bei wem es zieht und was zurückkommt. Zahlen verrät das Spiel nicht, die Richtung schon. */
const ARGS = {
  defects: { icon: 'doc', say: (p) => { const d = p.defects.filter((x) => x.known); return `Im Gutachten steht: ${d.map(defectName).join(', ')}. Das kostet mich rund ${eur(d.reduce((a, x) => a + x.cost, 0))}.`; }, hint: 'Je teurer die Mängel, desto besser. Wer am Haus hängt, ist gekränkt.', yes: 'Das hab ich befürchtet. Gut, da müssen wir reden.', no: 'Jedes Haus hat seine Macken. Das ist schon eingerechnet.' },
  fast: { icon: 'clock', say: () => 'Wir könnten noch diese Woche beim Notar sitzen.', hint: 'Für alle, die es eilig haben: Geldnot, Erbschaft, Bankakt.', yes: 'Diese Woche noch? Das würde einiges leichter machen.', no: 'Mir pressiert es nicht.' },
  cash: { icon: 'wallet', say: () => 'Ich zahle ohne Bank. Das Geld liegt am Konto.', hint: 'Zieht fast überall. Du darfst dann aber keinen Kredit nehmen.', yes: 'Ohne Bank? Das hör ich gern.', no: 'Geld ist Geld. Woher es kommt, ist mir gleich.' },
  personal: { icon: 'heart', say: () => 'Erzählen Sie mir ein bisserl was über das Haus?', hint: 'Für Menschen mit Erinnerungen. Firmen finden es peinlich.', yes: 'Danke, dass Sie fragen. Im Hof haben wir jeden Sommer Marillen eingekocht.', no: 'Das steht alles im Exposé.' },
  market: { icon: 'chart', say: () => 'Schauen Sie sich die Zinsen an. Und was in der Gegend alles leer steht.', hint: 'Für kühle Rechner. Im Boom geht es nach hinten los.', yes: 'Ja, ich les auch Zeitung. Es war schon einmal leichter zu verkaufen.', no: 'In dieser Lage? Da findet sich immer wer.' },
};
const MOODS = [[75, 'bestens gelaunt', 'good'], [55, 'freundlich', 'good'], [38, 'reserviert', ''], [20, 'gereizt', 'bad'], [-1, 'kurz vorm Gehen', 'bad']];
const moodOf = (m) => MOODS.find(([min]) => m >= min);

/** Merkt sich je Gesprächszeile, was sie bewirkt hat (nur Anzeige, nicht Teil des Spielstands). */
const notes = new Map();

export const negotiate = {
  width: 1160,
  render(root, app, { listingId }, close) {
    const { state, sel } = app, listing = state.listings.find((l) => l.id === listingId);
    if (!listing || (listing.closed && !listing.talk)) return gone(root, close, 'Inserat nicht mehr da', 'Dieses Objekt ist inzwischen verkauft oder vom Markt genommen.');
    const p = state.properties[listing.propertyId], source = listing.private ? 'direct' : 'listing', motive = MOTIVES[listing.motive];
    const talk = app.act('openTalk', { listingId }, { silent: true }).talk, est = sel.estimate(state, p), step = niceStep(listing.firstAsk);
    const note = (i) => notes.get(`${state.seed}:${listingId}:${i}`);
    const snapshot = () => ({ ask: talk.ask, mood: talk.mood, patience: Math.max(0, talk.patience), log: talk.log.length, over: talk.over });
    let view = snapshot(), busy = false, timer = 0, reaction = null;
    let draft = talk.offers.at(-1) ?? Math.min(talk.ask, snap(talk.ask * 0.9, step));
    root.classList.add('deal', 'deal-negotiate');

    // ── Person ──
    const face = h('div.deal-face'), mood = h('div.deal-mood'), cups = h('div.deal-cups');
    const person = h('aside.deal-person', face, h('div', h('h3', listing.seller), h('p.deal-motive', motive.text)), mood, cups);
    function drawPerson() {
      const [, word, tone] = moodOf(view.mood), left = view.over ? 0 : view.patience;
      face.replaceChildren(portrait(listing.portrait, { size: 148, mood: view.mood, role: 'seller', name: listing.seller }));
      mood.replaceChildren(h('div.deal-pair', h('span', 'Stimmung'), h(`b${tone ? `.${tone}` : ''}`, word)), meter(view.mood / 100, tone));
      cups.replaceChildren(h('div.deal-pair', h('span.deal-term', { tip: 'Jede Runde kostet Geduld. Ein beleidigendes Angebot kostet zwei Häferl, ein Argument nur, wenn es danebengeht.' }, 'Geduld'), h('b', view.over ? 'Gespräch beendet' : left === 1 ? 'letzte Runde' : `noch ${left} Runden`)),
        h('div.deal-cup-row', { 'aria-hidden': 'true' }, Array.from({ length: Math.max(listing.patience, left) }, (_, i) => h(`span${i < left ? '.on' : ''}`, icon('cup')))));
    }

    // ── Gespräch ──
    const log = h('div.deal-log.scroll', { role: 'log', 'aria-label': 'Gespräch', tabIndex: 0 });
    function bubble(e, i) {
      const n = note(i);
      if (e.who === 'you') return h('div.deal-bubble.you', e.argument ? h('p', ARGS[e.argument].say(p)) : h('p', e.final ? 'Mein letztes Angebot: ' : i > 1 ? 'Ich biete ' : 'Ich biete Ihnen ', h('strong', eur(e.price)), e.final ? '. Ja oder nein?' : '.'));
      const asked = talk.log[i - 1]?.argument;
      return h('div.deal-bubble', h('p', asked ? ARGS[asked][e.good ? 'yes' : 'no'] : e.text), e.price ? h('p.deal-ask', 'Ich will ', h('strong', eur(e.price)), '.') : null, n ? h(`small${n.tone ? `.${n.tone}` : ''}`, n.text) : null);
    }
    function drawLog(typing) {
      log.replaceChildren(h('div.deal-bubble', h('p', talk.log[0].text), h('p.deal-ask', 'Der Preis ist ', h('strong', eur(listing.firstAsk)), '.')), ...talk.log.slice(1, view.log).map((e, i) => bubble(e, i + 1)), typing ? h('div.deal-bubble.typing', { 'aria-label': `${listing.seller} überlegt` }, h('i'), h('i'), h('i')) : '');
      log.scrollTop = log.scrollHeight;
    }

    // ── Argumente ──
    const cards = h('div.deal-args');
    function drawArgs() {
      const known = p.defects.filter((d) => d.known), need = sel.dealQuote(state, { propertyId: p.id, price: Math.max(draft, talk.ask * 0.9), source, cashOnly: true }).equity;
      const reasonFor = { defects: known.length ? null : p.inspected === 2 ? 'Das Gutachten hat keine Mängel gefunden.' : 'Du kennst keine Mängel. Ein Gutachten findet sie.', cash: state.player.cash < need ? `Ein Barkauf kostet mit Nebenkosten rund ${eur(snap(need, 1000))}, am Konto sind ${eur(state.player.cash)}.` : null };
      redraw(cards, Object.entries(ARGS).map(([key, a]) => {
        const used = talk.used.includes(key), reason = used ? 'Schon gesagt' : reasonFor[key], off = used || !!reason || view.over;
        return keyed(h(`button.deal-arg${used ? '.used' : ''}`, { type: 'button', 'aria-disabled': off || busy ? 'true' : null, tip: reason && !used ? reason : ARGUMENTS[key].text, onclick: () => !off && !busy && argue(key) },
          icon(used ? 'check' : reason ? 'lock' : a.icon), h('span', h('b', ARGUMENTS[key].name), h('small', used ? 'Schon gesagt' : reason ?? (key === 'market' ? `${a.hint} Derzeit: ${PHASES[state.market.phase].name}.` : a.hint)))), key);
      }));
    }

    // ── Preislineal ──
    const lo = snap(Math.min(est.low, listing.firstAsk) * 0.72, step), hi = snap(Math.max(est.high, listing.firstAsk) * 1.04, step);
    const at = (v) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
    const flag = h('div.deal-flag', h('span'), h('i')), ticks = h('div.deal-ticks');
    const range = slider({ min: lo, max: hi, step: 500, value: draft, label: 'Dein Angebot', oninput: (v) => setDraft(v) });
    const ruler = h('div.deal-ruler', h('div.deal-ruler-marks', { 'aria-hidden': 'true' }, h('div.deal-band', { style: { left: at(est.low), right: `${100 - parseFloat(at(est.high))}%` } }, h('span', `Geschätzter Wert ${eurShort(est.low)} bis ${eurShort(est.high)}`)), ticks, flag), range);
    const lowest = () => Math.max(1000, talk.offers.at(-1) ?? 0);
    const money = moneyField({ value: draft, step, label: 'Dein Angebot in Euro', big: true, oninput: (v) => setDraft(v), onenter: () => offer(false) });
    const steps = h('div.deal-steps', [[-5, 'quiet'], [-1, 'quiet'], [1, 'quiet'], [5, 'quiet']].map(([n]) => button(`${n < 0 ? '−' : '+'} ${num(Math.abs(n) * step)}`, () => setDraft(draft + n * step), { kind: 'quiet', small: true })),
      button('In der Mitte treffen', () => setDraft(snap(((talk.offers.at(-1) ?? draft) + talk.ask) / 2, 500)), { kind: 'quiet', small: true, tip: 'Genau zwischen deinem letzten Angebot und der Forderung.' }));
    function setDraft(v) { draft = Math.round(Math.min(talk.ask, Math.max(lowest(), v))); range.setValue(draft); money.set(draft); drawOffer(); }

    const meaning = h('div.deal-meaning'), gut = h('p.deal-gut'), actions = h('div.deal-actions');
    const bid = liveButton(() => offer(false), { autofocus: true }), last = liveButton(() => ultimatum(), { kind: 'quiet' }), take = liveButton(() => offer(false, talk.ask), { kind: 'quiet' });
    actions.append(bid, last, take);
    /** Einschätzung nur aus dem, was am Tisch liegt: Forderung, Schätzwert, bisherige Reaktionen. */
    function gutFeeling() {
      const r = draft / listing.firstAsk, previous = talk.offers.at(-1);
      if (draft >= talk.ask) return 'Das ist genau die Forderung. Damit ist der Handel fix.';
      if (previous && draft === previous) return 'Dasselbe Angebot noch einmal. Das kostet Geduld und bringt selten etwas.';
      if (reaction?.insult && draft < reaction.insult * 1.04) return `${eur(reaction.insult)} war schon eine Beleidigung. Da musst du deutlicher hinauf.`;
      if (r < 0.74) return 'Das wird als Beleidigung ankommen.';
      if (r < 0.82) return 'Frech. Kann klappen, wenn es jemand eilig hat, sonst kippt die Stimmung.';
      if (r < 0.9) return 'Ein harter, aber üblicher Einstieg.';
      return draft > est.high ? 'Du zahlst mehr, als das Objekt nach deiner Schätzung wert ist.' : 'Ein ernsthaftes Angebot. Damit redet man gern weiter.';
    }
    function drawOffer() {
      const o = outlook(app, { propertyId: p.id, price: draft, source, cashOnly: talk.cashOnly }), off = listing.firstAsk - draft;
      const place = draft < est.low ? ['darunter', 'good', `${eurShort(est.low - draft)} unter der Spanne`] : draft > est.high ? ['darüber', 'bad', `${eurShort(draft - est.high)} über der Spanne`] : ['im Rahmen', null, draft < est.mid ? 'in der unteren Hälfte' : 'in der oberen Hälfte'];
      flag.style.left = at(view.ask); flag.firstChild.textContent = `Forderung ${eur(view.ask)}`; flag.dataset.side = parseFloat(at(view.ask)) > 60 ? 'left' : 'right';
      ticks.replaceChildren(...(view.ask < listing.firstAsk ? [h('i.ask', { style: { left: at(listing.firstAsk) } })] : []), ...talk.offers.map((x) => h('i', { style: { left: at(x) } })));
      meaning.replaceChildren(
        figure('Nachlass', off > 0 ? pct(off / listing.firstAsk) : 'keiner', off > 0 ? `${eur(off)} gespart` : `voller Preis ${eur(listing.firstAsk)}`),
        figure('Zum Schätzwert', place[0], place[2], { tone: place[1], tip: est.exact ? 'Aus dem Gutachten. Genauer geht es nicht.' : p.inspected ? 'Nach der Besichtigung. Versteckte Mängel sind nicht eingerechnet.' : 'Nur von außen geschätzt. Eine Besichtigung macht die Spanne enger.' }),
        figure('Kostet insgesamt', eur(o.price + o.costSum), `samt ${eur(o.costSum)} Nebenkosten`, { tip: o.costs.map((c) => `${c.name} ${eur(c.amount)}`).join(', ') }),
        figure('Eigenes Geld nötig', eur(o.equityMin), o.short ? `Dir fehlen ${eur(o.short)}` : talk.cashOnly ? 'Barzahlung zugesagt' : o.bank ? `Rest über ${o.bank.short}` : 'Keine Bank geht mit', { tone: o.short ? 'bad' : null, tip: 'So viel muss mindestens am Konto liegen, wenn dir die Bank den höchstmöglichen Kredit gibt.' }));
      gut.replaceChildren(h('b', 'Bauchgefühl: '), gutFeeling());
      const wait = busy ? `${listing.seller} überlegt noch.` : null;
      bid.set({ label: `${eur(draft)} anbieten`, reason: wait, tip: o.short ? 'Vorsicht: Diesen Preis kannst du derzeit nicht finanzieren.' : null });
      last.set({ label: 'Letztes Angebot', reason: wait ?? (draft >= talk.ask ? 'Das ist schon die volle Forderung.' : null), tip: 'Annehmen oder das Gespräch ist vorbei. Macht manche weich, andere gehen.' });
      take.set({ label: `${eur(busy ? view.ask : talk.ask)} annehmen`, reason: wait, tip: 'Du nimmst die aktuelle Forderung an. Der Kauf ist damit vereinbart.' });
    }

    // ── Spielzüge ──
    function play(run) {
      if (busy || talk.over) return;
      const before = snapshot(), r = run();
      if (!r.ok) { app.toast('bad', r.error); return; }
      const dAsk = before.ask - talk.ask, lost = before.patience - Math.max(0, talk.patience), dMood = talk.mood - before.mood, i = before.log + 1;
      const mine = talk.log[before.log], insult = r.status !== 'accepted' && mine.price && !mine.final && dMood < -6 ? mine.price : null;
      if (insult) reaction = { insult };
      const text = r.status === 'accepted' || mine.final ? null : mine.argument
        ? (dAsk > 0 ? `Das hat gezogen: ${eur(dAsk)} weniger.` : lost > 0 ? 'Daneben. Das hat Geduld gekostet.' : 'Zustimmung, aber der Preis bleibt.')
        : insult ? 'Zu tief. Stimmung weg, zwei Runden weg.' : dAsk > 0 ? `${eur(dAsk)} heruntergegangen.` : 'Bewegt sich nicht.';
      if (text) notes.set(`${state.seed}:${listingId}:${i}`, { text, tone: dAsk > 0 ? 'good' : insult || lost > 0 && mine.argument ? 'bad' : null });
      busy = true; view = { ...before, log: before.log + 1 };
      drawLog(true); drawArgs(); drawOffer();
      timer = setTimeout(() => { busy = false; view = snapshot(); app.audio.play(talk.over && !sel.dealFor(state, p.id) ? 'lose' : talk.over ? 'win' : dMood < -8 ? 'error' : 'select'); draft = Math.max(lowest(), draft < talk.ask * 0.98 ? draft : snap(talk.ask * (talk.offers.length ? 0.97 : 0.92), 500)); drawAll(); }, 620);
    }
    const argue = (argument) => play(() => app.act('argue', { listingId, argument }, { silent: true }));
    const offer = (final, price = draft) => play(() => app.act('offer', { listingId, price, final }, { silent: true }));
    async function ultimatum() {
      const price = draft, yes = await app.confirm({ title: `${eur(price)} als letztes Angebot?`, text: `Sagt ${listing.seller} Nein, ist das Gespräch vorbei und das Objekt für dich weg.`, ok: 'Letztes Angebot machen', cancel: 'Weiterreden' });
      if (yes) offer(true, price);
      bid.focus({ preventScroll: true });
    }

    // ── Ausgang ──
    const table = h('section.deal-table'), ending = h('section.deal-ending');
    function drawEnding() {
      const deal = sel.dealFor(state, p.id), won = !!deal;
      root.classList.add('over'); table.remove(); cards.parentNode.classList.add('done');
      if (won) {
        const saved = listing.firstAsk - deal.price, o = outlook(app, deal);
        ending.replaceChildren(stamp('Handschlag', 'good'), h('div.deal-ending-text', h('h3', `Einig bei ${eur(deal.price)}`), h('p', saved > 0 ? `Das sind ${eur(saved)} oder ${pct(saved / listing.firstAsk)} weniger als der erste Preis.` : 'Du hast den vollen Preis bezahlt. Dafür ging es schnell.', ` Mit Nebenkosten kommst du auf ${eur(deal.price + o.costSum)}.`), h('p.muted', `Bis ${until(deal.until)} muss die Finanzierung stehen, sonst platzt der Kauf.`)),
          h('div.deal-ending-go', keyed(button('Jetzt finanzieren', () => { close({ dealId: deal.id }); app.openScene('finance', { dealId: deal.id }); }, { icon: 'bank' }), 'go'), button('Später', () => close({ dealId: deal.id }), { kind: 'quiet' })));
      } else ending.replaceChildren(h('div.deal-ending-text', h('h3', `${listing.seller} verkauft nicht an dich`), h('p', whyLost())), h('div.deal-ending-go', keyed(button('Zurück zur Stadt', () => close({ lost: true })), 'go')));
      if (!ending.isConnected) { root.append(ending); ending.querySelector('[data-k=go]').focus({ preventScroll: true }); }
    }
    function whyLost() {
      const lastYou = [...talk.log].reverse().find((e) => e.who === 'you'), insulted = talk.log.some((e, i) => note(i)?.text.startsWith('Zu tief'));
      if (lastYou?.final) return `${eur(lastYou.price)} war als letztes Wort zu wenig. Ein Ultimatum wirkt besser, wenn die Stimmung gut ist und du schon nah dran bist.`;
      if (insulted) return 'Dein zu tiefes Angebot hat Geduld und Stimmung verbraucht. Steig beim nächsten Mal höher ein und geh in kleinen Schritten hinauf.';
      if (talk.mood <= 20) return 'Die Stimmung war im Keller. Schau dir an, wer dir gegenübersitzt, und wähl die Argumente danach aus.';
      return 'Die Geduld war aufgebraucht, bevor ihr euch getroffen habt. Größere Schritte sparen Runden.';
    }

    // ── Aufbau ──
    root.append(
      head(listing.private ? 'Anfrage beim Eigentümer' : 'Kaufverhandlung', p, () => close(null), [h('span.muted', facts(p)), p.inspected < 1 ? tag('noch nicht besichtigt', 'sun', 'eye') : null, listing.rival?.seen ? tag(`${listing.rival.name} bietet mit, nächsten Monat kann es weg sein`, 'sun', 'warn') : null]),
      h('div.deal-room', person, log, h('div.deal-args-wrap', h('div.deal-args-head', h('h3', 'Argumente'), h('small', 'Ein gutes senkt den Preis, ein falsches kostet Geduld. Jedes weitere zieht schwächer.')), cards)), table);
    table.append(ruler, h('div.deal-offer-row', h('div.deal-offer-input', money, steps), meaning), h('div.deal-offer-foot', gut, actions));
    function drawAll() { drawPerson(); drawLog(); drawArgs(); if (view.over) drawEnding(); else setDraft(draft); }
    drawAll();
    return () => clearTimeout(timer);
  },
};

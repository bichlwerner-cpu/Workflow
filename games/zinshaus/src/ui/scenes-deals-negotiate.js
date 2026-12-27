/** Verhandlung mit dem Verkäufer: Gespräch, Argumente, Preislineal, Handschlag oder Abgang. */
import { h, icon } from './dom.js';
import { button, meter, slider, tag } from './components.js';
import { portrait } from './portrait.js';
import { ARGUMENTS, MOTIVES, PHASES } from '../sim/constants.js';
import { defectName } from '../sim/property.js';
import { eur, eurShort, num, pct } from '../sim/format.js';
import { bankCase, facts, figure, gone, head, keyed, liveButton, moneyField, niceStep, outlook, redraw, snap, stamp, until } from './scenes-deals-common.js';

/** Was du sagst, bei wem es zieht und was zurückkommt. Zahlen verrät das Spiel nicht, die Richtung schon. plot: Fassung für Baugrund. */
const ARGS = {
  defects: { icon: 'doc', say: (p) => { const d = p.defects.filter((x) => x.known); return `Im Gutachten steht: ${d.map(defectName).join(', ')}. Das kostet mich rund ${eur(d.reduce((a, x) => a + x.cost, 0))}.`; }, short: 'Zieht umso mehr, je teurer sie sind', hint: 'Je teurer die Mängel, desto besser. Wer am Haus hängt, ist gekränkt.', yes: 'Das hab ich befürchtet. Gut, da müssen wir reden.', no: 'Jedes Haus hat seine Macken. Das ist schon eingerechnet.' },
  fast: { icon: 'clock', say: () => 'Wir könnten noch diese Woche beim Notar sitzen.', short: 'Für alle, die es eilig haben', hint: 'Geldnot, Erbschaft, Bankakt: Da zählt jede Woche. Alle anderen zucken mit den Schultern.', yes: 'Diese Woche noch? Das würde einiges leichter machen.', no: 'Mir pressiert es nicht.' },
  cash: { icon: 'wallet', say: () => 'Ich zahle ohne Bank. Das Geld liegt am Konto.', short: 'Zieht fast überall, bindet dich aber', hint: 'Zieht fast überall. Du darfst dann aber keinen Kredit nehmen.', yes: 'Ohne Bank? Das hör ich gern.', no: 'Geld ist Geld. Woher es kommt, ist mir gleich.' },
  personal: { icon: 'heart', say: () => 'Erzählen Sie mir ein bisserl was über das Haus?', short: 'Für Menschen mit Erinnerungen', hint: 'Wer am Haus hängt, taut auf. Firmen finden es peinlich.', yes: 'Danke, dass Sie fragen. Im Hof haben wir jeden Sommer Marillen eingekocht.', no: 'Das steht alles im Exposé.', plot: { say: () => 'Was war denn früher auf dem Grund?', yes: 'Danke, dass Sie fragen. Da sind einmal drei Marillenbäume gestanden.' } },
  market: { icon: 'chart', say: () => 'Schauen Sie sich die Zinsen an. Und was in der Gegend alles leer steht.', short: 'Für kühle Rechner', hint: 'Für kühle Rechner. Im Boom glaubt dir das kaum jemand.', yes: 'Ja, ich les auch Zeitung. Es war schon einmal leichter zu verkaufen.', no: 'In dieser Lage? Da findet sich immer wer.' },
};
const argFor = (p, key) => (p.type === 'plot' ? { ...ARGS[key], ...ARGS[key].plot } : ARGS[key]);
const MOODS = [[75, 'bestens gelaunt', 'good'], [55, 'freundlich', 'good'], [38, 'reserviert', ''], [20, 'gereizt', 'bad'], [-1, 'kurz vorm Gehen', 'bad']];
const moodOf = (m) => MOODS.find(([min]) => m >= min);

/** Merkt sich je Gesprächszeile, was sie bewirkt hat (nur Anzeige, nicht Teil des Spielstands): { chips: [[text, tone]], insult }. */
const notes = new WeakMap();
const rounds = (n) => (n === 1 ? 'eine Runde' : `${n} Runden`);

export const negotiate = {
  width: 1160,
  render(root, app, { listingId }, close) {
    const { state, sel } = app, listing = state.listings.find((l) => l.id === listingId);
    if (!listing || (listing.closed && !listing.talk)) return gone(root, close, 'Inserat nicht mehr da', 'Dieses Objekt ist inzwischen verkauft oder vom Markt genommen.');
    const p = state.properties[listing.propertyId], source = listing.private ? 'direct' : 'listing', motive = MOTIVES[listing.motive];
    const talk = app.act('openTalk', { listingId }, { silent: true }).talk, est = sel.estimate(state, p);
    // Erster Preis dieses Gesprächs. Frühere Preissenkungen im Inserat zählen nicht als dein Erfolg.
    const start = talk.startAsk ?? listing.ask, reduced = Math.max(0, 1 - start / listing.firstAsk), step = niceStep(start);
    const snapshot = () => ({ ask: talk.ask, mood: talk.mood, patience: Math.max(0, talk.patience), log: talk.log.length, over: talk.over });
    let view = snapshot(), busy = false, timer = 0, moment = null;
    /** Tiefstes Angebot, das hier schon beleidigt hat. */
    let insulted = 0;
    talk.log.forEach((e, i) => { if (notes.get(e)?.insult) insulted = Math.max(insulted, talk.log[i - 1].price); });
    let draft = suggest();
    root.classList.add('deal', 'deal-negotiate');

    /** Vorschlag im Betragsfeld: beim ersten Mal zehn Prozent darunter, danach ein Stück auf die Forderung zu. */
    function suggest() {
      const previous = talk.offers.at(-1);
      const sane = Math.max(snap(start * (0.8 + reduced * 0.8), 500), insulted ? Math.ceil(Math.max(start * (0.825 + reduced * 0.8), insulted * 1.045) / 500) * 500 : 0); // darunter wird es frech, nach einer Beleidigung reicht nur ein übliches Gebot
      return Math.min(talk.ask, previous ? Math.max(Math.ceil(previous * 1.012 / 500) * 500, snap(previous + (talk.ask - previous) * 0.25, 500), sane) : Math.max(snap(talk.ask * 0.9, step), sane));
    }

    // ── Person ──
    const face = h('div.deal-face'), feel = h('div.deal-react', { 'aria-live': 'polite' }), mood = h('div.deal-mood'), cups = h('div.deal-cups');
    const person = h('aside.deal-person', h('div.deal-face-box', face, feel), h('div', h('h3', listing.seller), h('p.deal-motive', p.type === 'plot' ? motive.text.replace('ein Haus', 'ein Grundstück') : motive.text)), mood, cups);
    function drawPerson() {
      const [, word, tone] = moodOf(view.mood), left = view.over ? 0 : view.patience, m = moment;
      face.replaceChildren(portrait(listing.portrait, { size: 148, mood: view.mood, role: 'seller', name: listing.seller }));
      face.className = 'deal-face'; if (m) { void face.offsetWidth; face.classList.add(m.good ? 'nod' : 'shake'); }
      feel.className = `deal-react${m ? ` on ${m.good ? 'good' : 'bad'}` : ''}`; feel.textContent = m?.word ?? '';
      const shift = m && Math.abs(m.mood) >= 1 ? h(`i.${m.mood > 0 ? 'up' : 'down'}`, { 'aria-label': m.mood > 0 ? 'gestiegen' : 'gesunken' }, icon(m.mood > 0 ? 'up' : 'down')) : null;
      mood.replaceChildren(h('div.deal-pair', h('span.deal-term', { tip: 'Wer gut gelaunt ist, geht weiter herunter und sagt früher Ja. Ist die Stimmung ganz unten, steht dein Gegenüber auf.' }, 'Stimmung'), h(`b${tone ? `.${tone}` : ''}`, shift, word)), meter(view.mood / 100, tone));
      cups.replaceChildren(h('div.deal-pair', h('span.deal-term', { tip: 'Jede Runde kostet ein Häferl. Eine Beleidigung oder zweimal dasselbe Angebot kosten zwei, ein Argument nur, wenn es danebengeht. Sind alle leer, ist das Gespräch vorbei.' }, 'Geduld'), h(`b${left === 1 ? '.bad' : ''}`, view.over ? 'Gespräch beendet' : left === 1 ? 'letzte Runde' : `noch ${left} Runden`)),
        h(`div.deal-cup-row${left === 1 ? '.last' : ''}`, { 'aria-hidden': 'true' }, Array.from({ length: Math.max(listing.patience, left) }, (_, i) => h(`span${i < left ? '.on' : m && i < left + m.lost ? '.gone' : ''}`, icon('cup')))));
      drawStakes();
    }
    /** Häferl, die der nächste Zug kosten kann, sind markiert. */
    function drawStakes() { const n = view.over || busy ? 0 : risk(); cups.querySelectorAll('.on').forEach((c, i, all) => c.classList.toggle('stake', i >= all.length - n)); }

    // ── Gespräch ──
    const log = h('div.deal-log.scroll', { role: 'log', 'aria-label': 'Gespräch', tabIndex: 0 }), distance = h('div.deal-gap');
    function bubble(e, i) {
      const n = notes.get(e);
      if (e.who === 'you') return h('div.deal-bubble.you', e.argument ? h('p', argFor(p, e.argument).say(p)) : h('p', e.final ? 'Mein letztes Angebot: ' : e.price === lastPrice(i) ? 'Ich bleibe bei ' : i > 1 ? 'Ich biete ' : 'Ich biete Ihnen ', h('strong', eur(e.price)), e.final ? '. Ja oder nein?' : '.'));
      const asked = talk.log[i - 1]?.argument;
      return h('div.deal-bubble', h('p', asked ? argFor(p, asked)[e.good ? 'yes' : 'no'] : e.text), e.price ? h('p.deal-ask', 'Ich will ', h('strong', eur(e.price)), '.') : null, n ? h('div.deal-chips', n.chips.map(([text, tone]) => h(`span${tone ? `.${tone}` : ''}`, text))) : null);
    }
    const lastPrice = (i) => talk.log.slice(0, i).reverse().find((e) => e.who === 'you' && e.price)?.price;
    function drawLog(typing) {
      log.replaceChildren(h('div.deal-bubble', h('p', talk.log[0].text), h('p.deal-ask', 'Der Preis ist ', h('strong', eur(start)), '.')), ...talk.log.slice(1, view.log).map((e, i) => bubble(e, i + 1)), typing ? h('div.deal-bubble.typing', { 'aria-label': `${listing.seller} überlegt` }, h('i'), h('i'), h('i')) : '');
      log.scrollTop = log.scrollHeight;
      // Was euch noch trennt, zählt mehr als jede Einzelzahl
      const offer = talk.offers.at(-1), gap = offer ? view.ask - offer : 0;
      distance.replaceChildren(...(view.over ? [h('b', 'Gespräch beendet')] : typing ? [h('b', `${listing.seller} überlegt …`)] : !offer ? [h('span', 'Verlangt werden'), h('b', eur(view.ask)), h('span', 'Du bist am Zug.')] : gap <= 0 ? [h('b.good', 'Die Forderung liegt nicht mehr über deinem Angebot.')] : [h('span', 'Euch trennen noch'), h(`b${gap < start * 0.03 ? '.good' : ''}`, eur(gap)), h('span', view.patience === 1 ? 'und es ist die letzte Runde.' : `bei ${rounds(view.patience)}.`)]));
    }

    // ── Argumente ──
    const cards = h('div.deal-args'), usable = Object.keys(ARGS).filter((k) => k !== 'defects' || p.type !== 'plot');
    function drawArgs() {
      const known = p.defects.filter((d) => d.known), need = sel.dealQuote(state, { propertyId: p.id, price: Math.max(draft, talk.ask * 0.9), source, cashOnly: true }).equity;
      const reasonFor = {
        defects: known.length ? null : p.inspected === 2 ? ['Das Gutachten hat keine gefunden', 'Ohne Mängel kein Argument. Gut für dich, wenn du kaufst.'] : ['Du kennst keine. Ein Gutachten hilft', 'Ein Gutachten findet jeden Mangel samt Kosten. Du beauftragst es beim Objekt.'],
        cash: state.player.cash < need ? ['Dafür reicht das Konto nicht', `Ein Barkauf kostet mit Nebenkosten rund ${eur(snap(need, 1000))}, am Konto sind ${eur(state.player.cash)}.`] : null,
      };
      redraw(cards, usable.map((key) => {
        const a = ARGS[key], used = talk.used.includes(key), reason = used ? ['Schon gesagt'] : reasonFor[key], off = !!reason || view.over;
        const boom = key === 'market' && !reason ? `${a.short} (${PHASES[state.market.phase].name})` : null;
        return keyed(h(`button.deal-arg${used ? '.used' : ''}`, { type: 'button', 'aria-disabled': off || busy ? 'true' : null, tip: used ? null : reason ? reason[1] : `${a.hint} Zieht es, kostet es keine Runde. Geht es daneben, ist ein Häferl weg.`, onclick: () => !off && !busy && argue(key) },
          icon(used ? 'check' : reason ? 'lock' : a.icon), h('span', h('b', ARGUMENTS[key].name), h('small', reason ? reason[0] : boom ?? a.short))), key);
      }));
    }

    // ── Preislineal ──
    const lo = snap(Math.min(est.low, start) * 0.72, step), hi = snap(Math.max(est.high, start) * 1.04, step);
    const at = (v) => `${Math.min(100, Math.max(0, ((v - lo) / (hi - lo)) * 100))}%`;
    const flag = h('div.deal-flag', h('span'), h('i')), ticks = h('div.deal-ticks'), between = h('div.deal-between');
    const range = slider({ min: lo, max: hi, step: 500, value: draft, label: 'Dein Angebot', oninput: (v) => setDraft(v) });
    const ruler = h('div.deal-ruler', h('div.deal-ruler-marks', { 'aria-hidden': 'true' }, h('div.deal-band', { style: { left: at(est.low), right: `${100 - parseFloat(at(est.high))}%` } }, h('span', `Geschätzter Wert ${eurShort(est.low)} bis ${eurShort(est.high)}`)), between, ticks, flag), range);
    const lowest = () => Math.max(1000, talk.offers.at(-1) ?? 0);
    const money = moneyField({ value: draft, step, label: 'Dein Angebot in Euro', big: true, oninput: (v) => setDraft(v), onenter: () => offer(false) });
    const steps = h('div.deal-steps', [[-5, 'quiet'], [-1, 'quiet'], [1, 'quiet'], [5, 'quiet']].map(([n]) => button(`${n < 0 ? '−' : '+'} ${num(Math.abs(n) * step)}`, () => setDraft(draft + n * step), { kind: 'quiet', small: true })),
      button('In der Mitte treffen', () => setDraft(snap(((talk.offers.at(-1) ?? draft) + talk.ask) / 2, 500)), { kind: 'quiet', small: true, tip: 'Genau zwischen deinem letzten Angebot und der Forderung.' }));
    function setDraft(v) { money.limit(Math.min(lowest(), talk.ask), talk.ask); draft = Math.round(Math.min(talk.ask, Math.max(lowest(), v))); range.setValue(draft); money.set(draft); drawOffer(); drawStakes(); }

    const meaning = h('div.deal-meaning'), gut = h('p.deal-gut'), actions = h('div.deal-actions');
    const bid = liveButton(() => offer(false), { autofocus: true }), last = liveButton(() => ultimatum(), { kind: 'quiet' }), take = liveButton(() => offer(false, talk.ask), { kind: 'quiet' });
    actions.append(bid, last, take);
    /** Wie frech ist das Angebot? Nur aus dem, was am Tisch liegt. Ein schon gesenkter Preis hat weniger Luft. */
    const nerve = () => { const r = draft / start - reduced * 0.8; return r < 0.75 || (insulted && draft < insulted * 1.04) ? 'insult' : r < 0.82 ? 'bold' : r < 0.9 ? 'firm' : 'fair'; };
    const repeats = () => talk.offers.length > 0 && draft < talk.ask && draft < talk.offers.at(-1) + 1;
    /** Unter einem Prozent mehr zählt am Tisch nicht als Bewegung. */
    const stingy = () => talk.offers.length > 0 && draft < talk.ask && draft < talk.offers.at(-1) * 1.01;
    const risk = () => (draft >= talk.ask ? 0 : repeats() || nerve() === 'insult' ? 2 : 1);
    function gutFeeling() {
      if (draft >= talk.ask) return ['Das ist genau die Forderung. Damit ist der Handel fix.', 'good'];
      if (repeats()) return ['Dasselbe Angebot noch einmal wirkt stur. Meist kommt ein Nein, und zwei Runden sind weg. Leg etwas drauf oder bring ein Argument.', 'bad'];
      if (view.patience <= risk() && view.patience > 1) return ['Geht das daneben, ist die Geduld aus und das Gespräch vorbei.', 'bad'];
      if (stingy()) return ['Das ist kaum mehr als vorher. Wegen ein paar Euro steht niemand vom Sessel auf.', 'bad'];
      if (view.patience === 1) return ['Danach ist die Geduld aus. Kommt jetzt kein Ja, ist das Gespräch vorbei.', 'bad'];
      if (insulted && draft < insulted * 1.04) return [`${eur(insulted)} war schon eine Beleidigung. Da musst du deutlicher hinauf.`, 'bad'];
      const n = nerve(), cut = reduced > 0.01 ? ' Der Preis im Inserat ist schon einmal gesenkt worden, viel Luft ist da nicht mehr.' : '';
      if (n === 'insult') return [`Das wird als Beleidigung ankommen und zwei Runden kosten.${cut}`, 'bad'];
      if (n === 'bold') return [`Frech. Kann klappen, wenn es jemand eilig hat, sonst kippt die Stimmung.${cut}`];
      if (n === 'firm') return [`Ein harter, aber üblicher Einstieg.${cut}`];
      return draft > est.high ? ['Du zahlst mehr, als das Objekt nach deiner Schätzung wert ist.', 'bad'] : ['Ein ernsthaftes Angebot. Damit redet man gern weiter.'];
    }
    function drawOffer() {
      const o = outlook(app, { propertyId: p.id, price: draft, source, cashOnly: talk.cashOnly }), off = start - draft, given = talk.offers.at(-1);
      const place = draft < est.low ? ['darunter', 'good', `${eurShort(est.low - draft)} unter der Spanne`] : draft > est.high ? ['darüber', 'bad', `${eurShort(draft - est.high)} über der Spanne`] : ['im Rahmen', null, draft < est.mid ? 'in der unteren Hälfte' : 'in der oberen Hälfte'];
      flag.style.left = at(view.ask); flag.firstChild.textContent = `Forderung ${eur(view.ask)}`; flag.dataset.side = parseFloat(at(view.ask)) > 60 ? 'left' : 'right';
      ticks.replaceChildren(...(view.ask < start ? [h('i.ask', { style: { left: at(start) } })] : []), ...talk.offers.map((x) => h('i', { style: { left: at(x) } })));
      Object.assign(between.style, { display: given ? '' : 'none', left: at(given ?? 0), right: `${100 - parseFloat(at(view.ask))}%` });
      meaning.replaceChildren(
        figure('Nachlass', off > 0 ? pct(off / start) : 'keiner', off > 0 ? `${eur(off)} gespart` : `voller Preis ${eur(start)}`),
        figure('Zum Schätzwert', place[0], place[2], { tone: place[1], tip: est.exact ? 'Aus dem Gutachten. Genauer geht es nicht.' : p.inspected ? p.type === 'plot' ? 'Nach der Besichtigung. Mehr verrät ein leerer Grund nicht.' : 'Nach der Besichtigung. Versteckte Mängel sind nicht eingerechnet.' : 'Nur von außen geschätzt. Eine Besichtigung macht die Spanne enger.' }),
        figure('Kostet insgesamt', eur(o.price + o.costSum), `samt ${eur(o.costSum)} Nebenkosten`, { tip: o.costs.map((c) => `${c.name} ${eur(c.amount)}`).join(', ') }),
        figure('Eigenes Geld nötig', eur(o.equityMin), o.short ? `Dir fehlen ${eur(o.short)}` : talk.cashOnly ? 'Barzahlung zugesagt' : o.bank ? `Rest ${bankCase(o.bankId, 'from')}` : 'Keine Bank geht mit', { tone: o.short ? 'bad' : null, tip: 'So viel muss mindestens am Konto liegen, wenn dir die Bank den höchstmöglichen Kredit gibt.' }));
      const [feeling, tone] = gutFeeling(), again = repeats(), n = risk(), wait = busy ? `${listing.seller} überlegt noch.` : null;
      gut.className = `deal-gut${tone ? ` ${tone}` : ''}`; gut.replaceChildren(h('b', tone === 'bad' ? 'Vorsicht: ' : 'Bauchgefühl: '), feeling);
      bid.classList.toggle('sun', again && !busy);
      bid.set({ label: again ? `Bei ${eur(draft)} bleiben` : `${eur(draft)} anbieten`, sub: !n ? 'damit seid ihr einig' : view.patience <= n ? 'Kein Ja heißt: Gespräch vorbei' : again ? 'kostet meist zwei Runden' : n === 2 ? 'riskiert zwei Runden' : 'kostet eine Runde', reason: wait, tip: o.short ? 'Vorsicht: Diesen Preis kannst du derzeit nicht finanzieren.' : null });
      last.set({ label: 'Letztes Angebot', sub: 'Ja oder aus', reason: wait ?? (draft >= talk.ask ? 'Das ist schon die volle Forderung.' : null), tip: 'Annehmen oder das Gespräch ist vorbei. Macht manche weich, andere gehen.' });
      take.set({ label: `${eur(busy ? view.ask : talk.ask)} annehmen`, sub: 'sofort einig', reason: wait, tip: 'Du nimmst die aktuelle Forderung an. Der Kauf ist damit vereinbart.' });
    }

    // ── Spielzüge ──
    function play(run) {
      if (busy || talk.over) return;
      const before = snapshot(), r = run();
      if (!r.ok) { app.toast('bad', r.error); drawAll(); return; }
      const dAsk = before.ask - talk.ask, lost = before.patience - Math.max(0, talk.patience), dMood = talk.mood - before.mood;
      const mine = talk.log[before.log], reply = talk.log[before.log + 1], done = r.status === 'accepted', again = !!mine.price && mine.price === lastPrice(before.log), insult = !done && !again && !!mine.price && !mine.final && lost > 1;
      if (insult) insulted = Math.max(insulted, mine.price);
      const good = done || (mine.argument ? !!r.good : !insult && !mine.final && (dAsk > 0 || dMood > 0));
      const word = done ? 'schlägt ein' : mine.final ? 'steht auf' : mine.argument ? (dAsk > 0 ? 'gibt nach' : r.good ? 'hört zu' : 'winkt ab') : insult ? 'ist beleidigt' : dAsk > 0 ? (dMood > 0 ? 'lenkt ein' : 'gibt nach') : again ? 'ist genervt' : 'bleibt hart';
      if (reply && !done && !mine.final) notes.set(reply, { insult, chips: [
        dAsk > 0 ? [`Preis −${eur(dAsk)}`, 'good'] : ['Preis bleibt', null],
        lost > 0 ? [`Geduld −${lost}`, lost > 1 || mine.argument || again ? 'bad' : null] : ['kostet keine Runde', 'good'],
        dMood >= 1 ? ['Stimmung steigt', 'good'] : dMood <= -15 ? ['Stimmung kippt', 'bad'] : dMood <= -1 ? ['Stimmung sinkt', 'bad'] : null,
      ].filter(Boolean) });
      busy = true; moment = null; view = { ...before, log: before.log + 1 };
      drawLog(true); drawArgs(); drawOffer(); drawStakes();
      // Je mehr dranhängt, desto länger wird überlegt
      timer = setTimeout(() => {
        busy = false; view = snapshot(); moment = { good, word, mood: dMood, lost };
        app.audio.play(view.over ? (sel.dealFor(state, p.id) ? 'win' : 'lose') : insult || again || lost > 0 && mine.argument ? 'error' : dAsk > 0 ? 'cash' : 'select');
        if (draft <= (talk.offers.at(-1) ?? 0) || (!talk.offers.length && draft > talk.ask * 0.98)) draft = suggest();
        drawAll();
      }, mine.final ? 1500 : mine.price && before.ask - mine.price < start * 0.04 ? 1050 : 700);
    }
    const argue = (argument) => play(() => app.act('argue', { listingId, argument }, { silent: true }));
    // Ein Argument kann die Forderung unter dein letztes Gebot drücken: Dann gilt der tiefere Preis, der Kern will nur kein kleineres Gebot sehen
    const say = (final, price) => play(() => app.act('offer', { listingId, price: Math.max(price, talk.offers.at(-1) ?? 0), final }, { silent: true }));
    const offer = async (final, price = draft) => {
      if (busy || talk.over) return;
      // Ohne ein einziges Angebot gleich den vollen Preis zu nehmen ist selten Absicht
      if (!final && price >= talk.ask && !talk.offers.length && !await app.confirm({ title: `Gleich ${eur(talk.ask)} zahlen?`, text: 'Das ist die volle Forderung, und du hast noch kein Angebot gemacht. Ein paar Prozent gehen fast immer. Nimmst du an, ist der Kauf vereinbart.', ok: 'Annehmen', cancel: 'Weiterreden' })) { bid.focus({ preventScroll: true }); return; }
      say(final, price);
    };
    async function ultimatum() {
      const price = draft, yes = await app.confirm({ title: `${eur(price)} als letztes Angebot?`, text: `Sagt ${listing.seller} Nein, ist das Gespräch vorbei und das Objekt für dich weg.`, ok: 'Letztes Angebot machen', cancel: 'Weiterreden' });
      if (yes) offer(true, price);
      bid.focus({ preventScroll: true });
    }

    // ── Ausgang ──
    const table = h('section.deal-table'), ending = h('section.deal-ending');
    function drawEnding() {
      const deal = sel.dealFor(state, p.id), won = !!deal;
      root.classList.add('over'); table.remove(); cards.parentNode.classList.add('done'); drawArgs();
      if (won) {
        const saved = start - deal.price, o = outlook(app, deal);
        ending.replaceChildren(stamp('Handschlag', 'good'), h('div.deal-ending-text', h('h3', `Einig bei ${eur(deal.price)}`), h('p', saved > 0 ? `Das sind ${eur(saved)} oder ${pct(saved / start)} weniger als verlangt.` : 'Du hast den vollen Preis bezahlt. Dafür ging es schnell.', ` Mit Nebenkosten kommst du auf ${eur(deal.price + o.costSum)}.`), h('p.muted', `Bis ${until(deal.until)} muss die Finanzierung stehen, sonst platzt der Kauf.`)),
          h('div.deal-ending-go', keyed(button('Jetzt finanzieren', () => { close({ dealId: deal.id }); app.openScene('finance', { dealId: deal.id }); }, { icon: 'bank' }), 'go'), button('Später', () => close({ dealId: deal.id }), { kind: 'quiet' })));
      } else ending.replaceChildren(h('div.deal-ending-text', h('h3', `${listing.seller} verkauft nicht an dich`), h('p', whyLost())), h('div.deal-ending-go', keyed(button('Zurück zur Stadt', () => close({ lost: true })), 'go')));
      if (!ending.isConnected) { root.append(ending); ending.querySelector('[data-k=go]').focus({ preventScroll: true }); app.shield(); }
    }
    function whyLost() {
      const lastYou = [...talk.log].reverse().find((e) => e.who === 'you');
      if (lastYou?.final) return `${eur(lastYou.price)} war als letztes Wort zu wenig. Ein Ultimatum wirkt besser, wenn die Stimmung gut ist und du schon nah dran bist.`;
      if (insulted) return 'Dein zu tiefes Angebot hat Geduld und Stimmung verbraucht. Steig beim nächsten Mal höher ein und geh in kleinen Schritten hinauf.';
      if (talk.mood <= 20) return 'Die Stimmung war im Keller. Schau dir an, wer dir gegenübersitzt, und wähl die Argumente danach aus.';
      return 'Die Geduld war aufgebraucht, bevor ihr euch getroffen habt. Größere Schritte sparen Runden.';
    }

    // ── Aufbau ──
    root.append(
      head(listing.private ? 'Anfrage beim Eigentümer' : 'Kaufverhandlung', p, () => close(null), [h('span.muted', facts(p)), p.inspected < 1 ? tag('noch nicht besichtigt', 'sun', 'eye') : null, listing.rival?.seen ? tag(`${listing.rival.name} bietet mit, nächsten Monat kann es weg sein`, 'sun', 'warn') : null]),
      h('div.deal-room', person, h('div.deal-talk', distance, log), h('div.deal-args-wrap', h('div.deal-args-head', h('h3', 'Argumente'), h('small', 'Ein gutes senkt den Preis, ein falsches kostet Geduld.')), cards)), table);
    table.append(ruler, h('div.deal-offer-row', h('div.deal-offer-input', money, steps), meaning), h('div.deal-offer-foot', gut, actions));
    function drawAll() { drawPerson(); drawLog(); drawArgs(); if (view.over) drawEnding(); else setDraft(draft); }
    drawAll();
    return () => clearTimeout(timer);
  },
};

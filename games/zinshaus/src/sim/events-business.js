/** Ereignisse aus Markt, Bank, Büro und Konkurrenz. Aufbau siehe events.js, Werkzeug siehe events-kit.js. */
import { pick, range, clamp } from './rng.js';
import { annuity, loanRate, netWorth, totalDebt, repayLoan, assetValue } from './bank.js';
import { valueOf, monthlyRent, estimate } from './property.js';
import { worksQuote } from './works.js';
import { createListing, forecast, marketIndex } from './market.js';
import { sellProperty } from './deals.js';
import { eur, num, pct, monthsDative } from './format.js';
import { addNews } from './news.js';
import { DISTRICTS, PHASES, START_YEAR, TYPES, WORKS } from './constants.js';
import { props, one, P, whole, isHome, where, Where, firm, small, pay, gain, canPay, canSell, rep, credit, mood, cond, leave, later, raise, luck, odds, legal, legalHint } from './events-kit.js';

const seen = (s, p) => valueOf(s, p, { known: false });
const rival = (s, id) => { const r = s.rivals.find((x) => x.id === id); return r && !r.bankrupt ? r : null; };
const like = (s, id, d) => { const r = rival(s, id); if (r) r.regard = clamp(r.regard + d, -50, 50); };
/** Steckt das Haus schon in einem Inserat, einer Versteigerung oder einem offenen Kauf? */
const taken = (s, p) => [...s.listings, ...s.deals, ...s.auctions.filter((a) => a.status !== 'done')].some((x) => x.propertyId === p.id);
/** Private Häuser, die gerade in keinem Verfahren stecken und zum Spieler passen. */
function quietHouse(s, owner, lo, hi) {
  const worth = Math.max(80_000, netWorth(s)), busy = new Set([...s.listings, ...s.auctions, ...s.deals].map((x) => x.propertyId));
  const l = Object.values(s.properties).filter((p) => p.owner === owner && p.type !== 'plot' && !p.works && !p.construction && !busy.has(p.id) && s.month - p.soldAt > 24).filter((p) => { const v = seen(s, p); return v > worth * lo && v < worth * hi; });
  return l.length ? pick(s, l) : null;
}
/** Stellt einen Kredit für höchstens zehn Jahre auf Fixzins um, die Rate zieht gleich mit. */
const fixLoan = (s, l, rate) => Object.assign(l, { kind: 'fix', rate, fixUntil: s.month + Math.min(120, l.left), payment: annuity(l.balance, rate, Math.max(1, l.left)) });
/** Stilles Inserat: kein Mitbewerb, fester Zeitraum, Preis relativ zum Schätzwert. */
function quietOffer(s, p, ask, reserve, seller, motive = 'heirs') {
  const l = createListing(s, p, motive, 2), v = seen(s, p);
  Object.assign(l, { ask: Math.round(v * ask / 1000) * 1000, private: true, heat: 0.05 });
  l.firstAsk = l.ask; l.reserve = Math.min(l.ask, v * reserve); if (seller) l.seller = seller;
  s.listings.push(l);
}

/** Restposten je Maßnahme: So sieht das Lager aus. */
const STOCK = {
  bath: { title: 'Ein Lager voller Badewannen', text: 'Badewannen, Becken, Armaturen, alles in einer Farbe, die im Katalog „Champagner“ heißt.', light: 'In Tageslicht ist Champagner beige.', dream: 'Badewannen' },
  heating: { title: 'Dreißig Wärmepumpen, leicht verstaubt', text: 'Wärmepumpen, Regler und Rohre, originalverpackt, mit einer Anleitung auf Finnisch.', light: 'Eine davon brummt schon, obwohl sie nirgends angesteckt ist.', dream: 'finnischen Anleitungen' },
  insulation: { title: 'Dämmplatten bis unter die Decke', text: 'Dämmplatten und Fenster, gestapelt wie Tortenstücke, dazwischen ein schmaler Gang für schlanke Kundschaft.', light: 'Es ist die wärmste der Stadt.', dream: 'einem sehr leisen Haus' },
  facade: { title: 'Zwölf Paletten Fassadenfarbe', text: 'Putz, Farbe und Gerüstnetze. Der Farbton heißt „Kaisergelb“, der Kaiser wurde nicht gefragt.', light: 'Ein Kübel ist ausgelaufen. Die Einfahrt ist jetzt auch Kaisergelb.', dream: 'gelben Häusern' },
};
/** Hat der Spieler ein Objekt, bei dem diese Arbeit bald möglich ist und etwas bringt? Baustelle und Verkaufsinserat gehen vorbei, alles andere nicht. */
const useful = (s, kind) => props(s, (p) => kind !== 'bath' || isHome(p)).some((p) => { const q = worksQuote(s, { ...p, works: null, sale: null }, kind); return !q.blocked.length && q.valueAfter - q.valueNow + (q.rentAfter - q.rentNow) * 60 > q.net * 0.3; });

/** Kredite, die gerade am Leitzins hängen. */
const floating = (s) => s.player.loans.filter((x) => x.type === 'annuity' && (x.kind === 'variable' || s.month >= x.fixUntil));
/** Was davon heute offen ist und im Schnitt kostet. Das Angebot liegt bis zu drei Monate am Tisch, inzwischen kann getilgt worden sein. */
const hanging = (s) => { const l = floating(s), sum = l.reduce((a, x) => a + x.balance, 0); return { n: l.length, sum: Math.round(sum), now: l.reduce((a, x) => a + loanRate(s, x) * x.balance, 0) / Math.max(1, sum) }; };
/** Krall Capital gehört dem Spieler. Kann auch passieren, während die Abrechnung der Wette schon am Tisch liegt. */
const krallMine = (s) => !!s.rivals.find((x) => x.id === 'krall')?.taken;

const MARKET_EVENTS = [
  {
    id: 'bank-fix', title: 'Die Bank bietet Ruhe an', category: 'market', weight: 2.2, cooldown: 24,
    when: (s) => (floating(s).some((x) => x.balance > 20_000 && x.left > 36) ? { fix: +(s.market.rate * 0.55 + 0.026 * 0.45 + 0.017 + 0.007).toFixed(4) } : null),
    text(s, c) { const { n, sum, now } = hanging(s); return `Greta Aigner vom Sparverein hat gerechnet, auf Papier. ${n ? `${n > 1 ? `Deine variablen Kredite über ${eur(sum)} kosten im Schnitt ${pct(now, 2)}. Sie könnte alles` : `Dein variabler Kredit über ${eur(sum)} kostet ${pct(now, 2)}. Sie könnte ihn`} auf zehn Jahre fixieren, um ${pct(c.fix, 2)}. „Man schläft halt anders“, sagt sie.` : 'Umsonst, denn bei dir hängt kein Kredit mehr am variablen Zins. Sie streicht die Rechnung durch, mit Lineal.'}`; },
    choices: [
      { label: (s) => (floating(s).length > 1 ? 'Alles fixieren' : 'Fixieren'), show: (s) => floating(s).length > 0, detail: (s, c) => `${pct(c.fix, 2)} bis ${START_YEAR + Math.floor((s.month + 120) / 12)}, egal was kommt`, run(s, c) { const l = floating(s); for (const x of l) fixLoan(s, x, c.fix); credit(s, 3); return `${l.length > 1 ? 'Eine Unterschrift pro Kredit' : 'Eine Unterschrift, zweimal kontrolliert'}. Danach verfolgst du die Zinsnachrichten wie Wetter in Portugal.`; } },
      { label: 'Nur den größten', show: (s) => floating(s).length > 1, detail: () => 'halb Netz, halb Seil', run(s, c) { const l = floating(s).sort((a, b) => b.balance - a.balance)[0]; if (l) fixLoan(s, l, c.fix); return 'Greta Aigner nickt. „Das machen die meisten, die es ernst meinen.“'; } },
      { label: 'Variabel bleiben', show: (s) => floating(s).length > 0, detail: (s) => `der Leitzins steht bei ${pct(s.market.rate, 2)}`, run() { return '„Dann bleiben wir gespannt“, sagt sie. Sie meint: du.'; } },
      { label: 'Den Zettel behalten', show: (s) => !floating(s).length, detail: () => 'es gibt nichts zu fixieren', run() { return 'Auf der Rückseite steht ihre Einkaufsliste. Butter, Milch, Radiergummi.'; } },
    ],
  },
  {
    id: 'notary-tip', title: 'Eine Verlassenschaft, noch warm', category: 'market', weight: 2.2, cooldown: 20,
    when(s) { const p = quietHouse(s, 'private', 0.3, s.player.level < 3 ? 1.6 : 2.4); return p && { propertyId: p.id, foreign: true, cost: small(s, 600) }; },
    text: (s, c) => { const p = P(s, c); return `Notarin Dr. Theresa Lechner ruft an, bevor sie den Makler anruft. Für ${p.address} gibt es Erben in drei Ländern, die sich nur in einem einig sind: Es soll schnell gehen. ${TYPES[p.type].name} ${DISTRICTS[p.district].in}, ${num(p.area)} m², grob geschätzt ${eur(Math.round(estimate(s, p).mid / 5000) * 5000)}.`; },
    choices: [
      { label: 'Vor allen anderen besichtigen', detail: (s, c) => `${eur(c.cost)} für die Akte, zwei Monate Vorsprung`, run(s, c) { const p = P(s, c); if (p.owner !== 'private' || taken(s, p)) return 'Du bist zu spät. Der dritte Erbe hat einen Schwager.'; pay(s, c.cost); p.inspected = Math.max(1, p.inspected); quietOffer(s, p, 0.95, 0.82, 'Erbengemeinschaft Lechner'); return { propertyId: p.id, text: `Das Inserat für ${p.address} siehst nur du, zwei Monate lang. Verlangt wird weniger als der Schätzwert, und es ist noch Luft.` }; } },
      { label: 'Diesmal nicht', run() { return 'Sie legt auf und wählt schon die nächste Nummer. Du hörst es piepsen.'; } },
    ],
  },
  {
    id: 'contractor-surplus', title: (s, c) => STOCK[c.kind].title, category: 'market', weight: 1.8, cooldown: 34, minLevel: 2,
    when(s) { if (s.flags.materials) return null; const kinds = Object.keys(STOCK).filter((k) => useful(s, k)); return kinds.length ? { kind: pick(s, kinds), cost: firm(s, 0.006, 1800, 40_000) } : null; },
    text: (s, c) => `Ein Großhändler sperrt zu und verkauft sein Lager palettenweise. ${STOCK[c.kind].text} Für „${WORKS[c.kind].name}“ wäre alles da.`,
    choices: [
      { label: 'Die ganze Palette', detail: (s, c) => `${eur(c.cost)}, dreimal 30 % Rabatt auf „${WORKS[c.kind].name}“`, need: canPay(), run(s, c) { pay(s, c.cost); s.flags.materials = { kind: c.kind, uses: 3, off: 0.3 }; return `Es steht jetzt alles in einer Garage. ${STOCK[c.kind].light}`; } },
      { label: 'Nur was in den Bus passt', detail: (s, c) => `${eur(c.cost * 0.35)}, einmal 25 % Rabatt`, need: canPay('cost', 0.35), run(s, c) { pay(s, c.cost * 0.35); s.flags.materials = { kind: c.kind, uses: 1, off: 0.25 }; return 'Der Bus fährt mit dem Heck fast am Boden. Der Händler winkt sehr lange.'; } },
      { label: 'Kein Bedarf', run(s, c) { return `Am Abend träumst du von ${STOCK[c.kind].dream}.`; } },
    ],
  },
  {
    id: 'subsidy-letter', title: 'Fördertopf, solange der Vorrat reicht', category: 'market', weight: 1.7, cooldown: 48,
    when(s) { return !(s.flags.subsidyUntil > s.month) && one(s, (p) => p.energy >= 2) ? { cost: small(s, 900) } : null; },
    text: () => 'Das Land legt bei Dämmung, Heizungstausch und Photovoltaik noch etwas drauf, für ein Jahr. Der Antrag hat 34 Seiten. Auf Seite 12 wird nach der Kopfzahl der Nutztiere gefragt.',
    choices: [
      { label: 'Energieberaterin beauftragen', detail: (s, c) => `${eur(c.cost)}, Förderungen steigen zwölf Monate lang um 60 %`, need: canPay(), run(s, c) { pay(s, c.cost); s.flags.subsidyUntil = s.month + 12; return 'Sie füllt alles in einer Stunde aus. Nutztiere: keine.'; } },
      { label: 'Selbst ausfüllen', detail: () => `gratis, ${odds(0.5)}`, run(s) { if (luck(s, 0.5)) { s.flags.subsidyUntil = s.month + 12; return 'Beim dritten Versuch nimmt das Portal die Datei an. Zwölf Monate lang gibt es um 60 % mehr Förderung.'; } return 'Das Portal meldet „Fehler 0“. Beim Rückruf ist der Topf leer.'; } },
      { label: 'Ohne mich', run() { return 'Seite 12 geht dir trotzdem nicht aus dem Kopf.'; } },
    ],
  },
  {
    id: 'tax-audit', title: 'Zwei Damen vom Finanzamt', category: 'market', weight: 1.7, cooldown: 60, minLevel: 2,
    when: (s) => ({ risk: s.flags.taxTrick ? 0.75 : 0.35, cost: firm(s, 0.012, 1500, 250_000) }),
    text: (s) => `Betriebsprüfung. Zwei freundliche Damen sitzen seit Montag in deinem Besprechungszimmer und trinken nur Wasser. ${s.player.team.tax ? 'Mag. Zangerl trägt seinen Prüfungspullover.' : 'Deine Belege liegen in einem Schuhkarton. Die Damen haben den Schuhkarton fotografiert.'}`,
    choices: [
      { label: 'Alles auf den Tisch', detail: (s, c) => `kostet Zeit, höchstens ${eur(c.cost * 0.5)}`, run(s, c) { if (s.player.team.tax && !s.flags.taxTrick) { credit(s, 4); return 'Keine Feststellung. Eine der Damen lobt die Ablage. Mag. Zangerl muss sich kurz setzen.'; } pay(s, c.cost * 0.5); return `Ein paar Rechnungen waren „eher privat“. Nachzahlung: ${eur(c.cost * 0.5)}.`; } },
      { label: 'Um jeden Beleg kämpfen', detail: (s, c) => odds(1 - c.risk + (s.player.team.tax ? 0.15 : 0)), run(s, c) { if (luck(s, 1 - c.risk + (s.player.team.tax ? 0.15 : 0))) return 'Nach zwei Wochen geben sie bei der Espressomaschine auf. Sie ist jetzt amtlich ein Betriebsmittel.'; pay(s, c.cost * 1.5); credit(s, -4); return `Sie hatten mehr Geduld als du. Nachzahlung mit Zuschlag: ${eur(c.cost * 1.5)}.`; } },
    ],
  },
  {
    id: 'press-forecast', title: 'Eine Zahl für die Wochenendausgabe', category: 'market', weight: 1.4, cooldown: 40, minLevel: 2,
    when: (s) => ({ index: +marketIndex(s).toFixed(4) }),
    text: () => 'Miriam Popescu vom Marienbrucker Boten schreibt über den Immobilienmarkt und braucht jemanden mit Meinung. „Wo stehen die Preise in einem Jahr? Ein Satz reicht. Wir drucken ihn dann noch einmal, wenn es so weit ist.“',
    choices: [
      { label: '„Höher. Deutlich.“', detail: () => 'über 4 % Plus, sonst wird es peinlich', run(s, c) { later(s, 12, 12, 'press-forecast-check', { index: c.index, call: 'up' }); return 'Neben dem Zitat ist ein Foto, auf dem du nach oben zeigst. Du erinnerst dich nicht, nach oben gezeigt zu haben.'; } },
      { label: '„Da kommt nicht mehr viel.“', detail: () => 'unter 4 % Plus, sonst wird es peinlich', run(s, c) { later(s, 12, 12, 'press-forecast-check', { index: c.index, call: 'down' }); return 'Drei Makler rufen an. Keiner sagt Guten Tag.'; } },
      { label: '„Ich sage nichts.“', run() { return 'Sie druckt: „Ich sage nichts.“ Mit deinem Namen. Es wirkt sehr souverän.'; } },
    ],
  },
  {
    id: 'press-forecast-check', title: 'Vor einem Jahr sagten Sie', category: 'market', weight: 0,
    when(s, c) { const now = marketIndex(s) / c.index - 1; return { ...c, change: +now.toFixed(4), right: (now > 0.04) === (c.call === 'up') }; },
    text: (s, c) => `Miriam Popescu hat sich einen Zettel aufgehoben. Die Preise haben sich seither um ${pct(c.change)} verändert. ${c.right ? '„Sie hatten recht“, sagt sie, und es klingt wie ein Vorwurf.' : '„Sie lagen daneben“, sagt sie, und es klingt wie ein Geschenk.'}`,
    choices: [
      { label: (s, c) => (c.right ? 'Bescheiden bleiben' : 'Zugeben'), run(s, c) { rep(s, c.right ? 6 : -1); credit(s, c.right ? 3 : 0); return c.right ? 'Die Überschrift lautet „Die Stimme der Vernunft“. Emir Halilović von der Donau-Hypo ruft an, einfach so.' : '„Prognosen sind schwierig“, sagst du. Sie druckt es, mit Quellenangabe: ein Bauernkalender.'; } },
      { label: (s, c) => (c.right ? 'Gleich die nächste Prognose' : 'Der Weltlage die Schuld geben'), detail: () => odds(0.5), run(s, c) { if (luck(s, 0.5)) { rep(s, c.right ? 8 : 2); return c.right ? 'Du bekommst eine Kolumne. Erscheint jeden zweiten Mittwoch, neben dem Sudoku.' : 'Es klappt. Die Weltlage hat ja wirklich viel gemacht.'; } rep(s, -4); return 'Der Artikel heißt „Im Gespräch mit einem Orakel“. Es ist nicht nett gemeint.'; } },
    ],
  },
  {
    id: 'seminar-guru', title: 'In neunzig Tagen finanziell frei', category: 'market', weight: 1.8, cooldown: 80, maxLevel: 3, once: true,
    when: (s) => ({ cost: small(s, 1490) }),
    text: () => 'Ein Mann mit sehr weißen Zähnen lädt in den Festsaal vom Hotel Central: „Immobilien ohne Eigenkapital, das System, das dir deine Bank verschweigt“. Parkplatz und Obstkorb sind inkludiert.',
    choices: [
      { label: 'Buchen', detail: (s, c) => `${eur(c.cost)}, vielleicht lernt man ja etwas`, need: canPay(), run(s, c) { pay(s, c.cost); if (luck(s, 0.35)) { const f = forecast(s); return `Das System war Unsinn. Aber in der Pause sagt eine alte Bankerin beim Obstkorb: „${PHASES[f.next].name}, in etwa ${monthsDative(f.months)}. Und nehmen Sie eine Banane, die sind bezahlt.“`; } return 'Das System lautet: anderen Leuten Seminare verkaufen. Immerhin ist es ehrlich gemeint.'; } },
      { label: 'Nur zum Buffet', detail: () => odds(0.7), run(s) { if (luck(s, 0.7)) return 'Drei Lachsbrötchen und ein Gespräch mit einem Tischler, der gut und günstig ist. Mehr hat das Seminar auch nicht gebracht.'; rep(s, -1); return 'Du wirst als „erster Mutiger“ auf die Bühne geholt. Mit Lachs in der Hand.'; } },
      { label: 'Dem Konsumentenschutz melden', detail: () => 'gut für den Ruf', run(s) { rep(s, 3); addNews(s, ['Weiße Zähne, leere Versprechen', 'Der Konsumentenschutz stoppt ein Immobilienseminar. Der Veranstalter ist jetzt Atemtrainer.', 'neutral']); return 'Zwei Wochen später ist die Webseite weg und der Mann ist Atemtrainer.'; } },
    ],
  },
  {
    id: 'bank-review', title: 'Leopold Adler lädt zum Mittagessen', category: 'market', weight: 1.4, cooldown: 60, minLevel: 4,
    when(s) { const debt = totalDebt(s), ltv = debt / Math.max(1, assetValue(s)); return debt > 500_000 ? { ltv: +ltv.toFixed(3), cut: Math.round(debt * 0.05 / 1000) * 1000 } : null; },
    text: (s, c) => `Tafelspitz, Leinenserviette, dann die Mappe. Der Direktor der Privatbank hat deine Zahlen angesehen: ${pct(c.ltv, 0)} Verschuldung. ${c.ltv > 0.6 ? '„Mutig“, sagt er. Er meint etwas anderes.' : '„Solide“, sagt er. Er meint: langweilig.'}`,
    choices: [
      { label: 'Fünf Prozent der Schulden sofort tilgen', detail: (s, c) => `${eur(c.cut)}, Bonität steigt stark`, need: (s, c) => (totalDebt(s) < c.cut ? 'So viel Schulden hast du gar nicht mehr' : canPay('cut')(s, c)), run(s, c) { let rest = c.cut; for (const l of [...s.player.loans].sort((a, b) => loanRate(s, b) - loanRate(s, a))) { if (rest < 1000) break; const part = Math.min(rest, l.balance); repayLoan(s, l, part, { free: true }); rest -= part; } credit(s, 14); return 'Er bestellt noch einen Kaffee. Bei Adler & Söhne ist das eine Gefühlsäußerung.'; } },
      { label: 'Vom Boom schwärmen', detail: (s) => odds(['boom', 'recovery'].includes(s.market.phase) ? 0.7 : 0.35), run(s) { if (luck(s, ['boom', 'recovery'].includes(s.market.phase) ? 0.7 : 0.35)) { credit(s, 6); return 'Er lächelt. Am Nebentisch notiert jemand mit.'; } credit(s, -5); return 'Er zerteilt eine Kartoffel in acht gleich große Teile. „Interessant“, sagt er.'; } },
      { label: 'Nur essen', run(s) { credit(s, 1); return 'Der Kren war ausgezeichnet.'; } },
    ],
  },
];

const OFFICE_EVENTS = [
  {
    id: 'poach-ivana', title: 'Krall Capital ruft im Büro an', category: 'office', weight: 1.8, cooldown: 40,
    when: (s) => (s.player.team.manager && rival(s, 'krall') ? { rival: 'krall' } : null),
    text: () => 'Ivana Petrović macht die Tür zu, das macht sie sonst nie. Valentina Krall hat ihr ein Drittel mehr geboten, einen Parkplatz und ein Büro mit Tür. „Eine Tür hätte ich hier ja auch“, sagt Ivana. „Wenn jemand sie zumacht.“',
    choices: [
      { label: 'Fünfzehn Prozent mehr Gehalt', detail: () => 'sie bleibt, dauerhaft teurer', run(s) { raise(s, 'manager', 0.15); return 'Sie nickt, geht hinaus, kommt zurück und nimmt sich auch noch den Parkplatz.'; } },
      { label: 'Vier-Tage-Woche und Vertrauen', detail: (s) => odds(0.45 + s.player.reputation / 400), run(s) { if (luck(s, 0.45 + s.player.reputation / 400)) { rep(s, 2); return '„Krall wollte wissen, ob ich diskret bin“, sagt sie. „Ich hab gesagt, das kann ich ihr nicht sagen.“'; } delete s.player.team.manager; return 'Sie geht am Monatsletzten. Der Schlüsselbund am Tisch ist beschriftet, nach Farben. Du brauchst eine neue Hausverwaltung.'; } },
      { label: 'Reisende soll man nicht aufhalten', detail: () => 'die Stelle wird frei', run(s) { delete s.player.team.manager; return 'Erst nach drei Tagen merkst du, was sie alles nicht erwähnt hat.'; } },
    ],
  },
  {
    id: 'contractor-concrete', title: 'Vier Kubik Beton zu viel', category: 'office', weight: 1.7, cooldown: 36,
    when(s) { const p = s.player.team.builder && one(s, (x) => whole(x) || x.type === 'house'); return p ? { propertyId: p.id, sum: small(s, 700) } : null; },
    text: (s, c) => `Sepp Kogler jun. steht mit laufendem Mischwagen vor deinem Büro. Der Polier hat sich verrechnet, in 90 Minuten wird der Beton hart. „Ich sag nur“, sagt Sepp, „${where(P(s, c))} ist der Kellerboden aus Lehm.“`,
    choices: [
      { label: 'Hinein in den Keller', detail: () => 'gratis, schnell, solide', run(s, c) { cond(P(s, c), 5); mood(P(s, c), 2); return 'In der Ecke hat jemand einen Pfotenabdruck hinterlassen. Sepp behauptet, das sei die Abnahme.'; } },
      { label: 'Eine Bank für den Hof gießen', detail: () => odds(0.6), run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), 9); return 'Sie wiegt zwei Tonnen und hat die Form einer Welle. Um sieben sitzt schon jemand darauf.'; } mood(P(s, c), -2); return 'Es ist ein Klotz. Man sagt jetzt „der Klotz“, und jeder weiß, was gemeint ist.'; } },
      { label: 'Einem Bauern verkaufen', detail: (s, c) => `bringt ${eur(c.sum)}`, run(s, c) { gain(s, c.sum); return 'Er betoniert damit einen Hendlstall. Sepp sagt, es sei der stabilste im ganzen Land.'; } },
    ],
  },
  {
    id: 'offer-suitcase', title: 'Der Herr mit dem Koffer', category: 'office', weight: 1.4, cooldown: 60,
    when(s) { const p = s.player.team.broker && one(s, (x) => !x.works && !x.sale); return p ? { propertyId: p.id, price: Math.round(seen(s, p) * range(s, 1.22, 1.3) / 1000) * 1000 } : null; },
    text: (s, c) => `Nadja Winter hat einen Käufer für ${P(s, c).address}: ${eur(c.price)}, Schätzwert ${eur(seen(s, P(s, c)))}. Er zahlt bar. Nicht wie Leute, die „bar“ sagen. Bar. Der Koffer steht am Gang, und Nadja sieht ihn nicht gern an.`,
    choices: [
      { label: 'Verkaufen und nichts fragen', detail: () => `weit über Wert, später vielleicht Fragen: ${odds(0.55)}`, need: canSell(), run(s, c) { const r = sellProperty(s, P(s, c), c.price); if (!r.ok) return r.error; if (luck(s, 0.45)) later(s, 5, 14, 'offer-suitcase-court', { sum: Math.round(c.price * 0.2 / 1000) * 1000 }); return `Gewinn vor Steuer: ${eur(r.gain)}. Der Herr verlangt keine Rechnung. Das ist selten ein gutes Zeichen.`; } },
      { label: 'Meldung machen', detail: () => 'Verkauf platzt, Ruf und Bonität steigen', run(s) { rep(s, 4); credit(s, 6); return 'Die Meldestelle bedankt sich mit einem Formular. Zwei Monate später steht der Koffer in der Zeitung.'; } },
      { label: 'Höflich ablehnen', run() { return 'Er nimmt den Koffer, nickt und fragt nach dem Weg zu Krall Capital.'; } },
    ],
  },
  {
    id: 'offer-suitcase-court', title: 'Woher war das Geld?', category: 'office', weight: 0, when: (s, c) => c,
    text: (s, c) => `Die Staatsanwaltschaft hat den Herrn mit dem Koffer, den Koffer und eine Liste. Du stehst darauf, zwischen einem Yachthafen und einem Pferd. Im Raum stehen ${eur(c.sum)}.`,
    choices: [
      { label: 'Kooperieren und zahlen', detail: (s, c) => eur(c.sum * 0.6), run(s, c) { pay(s, c.sum * 0.6); credit(s, -4); rep(s, -3); return 'Du unterschreibst jede Seite einzeln. Das Pferd hat angeblich auch kooperiert.'; } },
      { label: 'Vor Gericht', detail: (s) => legalHint(s, 0.42), run(s, c) { if (luck(s, legal(s, 0.42))) { return 'Freispruch: Du hättest es ahnen können, nicht müssen. Der Unterschied kostet nur Nerven.'; } pay(s, c.sum * 1.3); credit(s, -12); rep(s, -9); return `Verurteilt wegen Wegschauens. ${eur(c.sum * 1.3)}, und Greta Aigner grüßt nur noch mit dem Kinn.`; } },
    ],
  },
  {
    id: 'tax-trick', title: 'Mag. Zangerl hat eine Idee', category: 'office', weight: 1.5, cooldown: 60, once: true,
    when: (s) => (s.player.team.tax && s.player.level >= 3 ? { save: firm(s, 0.02, 8000, 500_000) } : null),
    text: (s, c) => `Otto Zangerl zeichnet ein Diagramm mit einer Stiftung, einem Bootshaus und vier Pfeilen. Einer der Pfeile führt zurück zu dir. „Es ist nicht verboten“, sagt er. „Es ist nur noch nicht verboten.“ Es ginge um ${eur(c.save)} weniger steuerpflichtigen Gewinn, drei Jahre lang.`,
    choices: [
      { label: 'Machen wir', detail: () => 'spart sicher, zieht aber Prüfer an', run(s, c) { s.player.lossCarry += c.save * 3; s.flags.taxTrick = s.month; if (luck(s, 0.5)) later(s, 14, 30, 'tax-audit', {}); return 'Das Bootshaus gibt es wirklich. Ein Boot gibt es nicht.'; } },
      { label: 'Ohne Bootshaus', detail: () => 'nur die harmlosen Pfeile', run(s, c) { s.player.lossCarry += c.save * 0.7; return 'Zwei Pfeile bleiben übrig. Otto wirkt erleichtert, er segelt nicht gern.'; } },
      { label: 'Wir zahlen, was wir schulden', run(s) { rep(s, 1); credit(s, 2); return 'Er faltet das Diagramm zu einem Flieger. Er fliegt gut.'; } },
    ],
  },
  {
    id: 'law-path', title: 'Ein Weg aus dem Jahr 1891', category: 'office', weight: 1.4, cooldown: 60,
    when(s) { const p = s.player.team.lawyer && one(s, (x) => whole(x) && !x.works); return p ? { propertyId: p.id, sum: firm(s, 0.006, 6000, 90_000) } : null; },
    text: (s, c) => `Dr. Selin Aydın hat im Grundbuch geblättert, zum Vergnügen. Ein Gehrecht von 1891 führt vom Haus ${P(s, c).address} quer durch das neue Glasfoyer des Nachbarn. „Für Mensch, Karren und Ziege“, liest sie vor.`,
    choices: [
      { label: 'Das Recht teuer verkaufen', detail: (s, c) => `bis ${eur(c.sum)}, ${odds(0.7)}`, run(s, c) { like(s, 'krall', -2); if (luck(s, 0.7)) { gain(s, c.sum, c.propertyId); return 'Der Nachbar zahlt, bevor Selin zur Ziege kommt.'; } pay(s, c.sum * 0.15, c.propertyId); return 'Der Nachbar hat auch eine Anwältin. Sie hat auch geblättert. Unentschieden, beide zahlen.'; } },
      { label: 'Einmal im Jahr mit einer Ziege durchgehen', detail: () => 'aus Prinzip', run(s, c) { rep(s, 5); mood(P(s, c), 6); addNews(s, ['Erste Marienbrucker Ziegenprozession', 'Ein Gehrecht von 1891 führt durch ein Bürofoyer. Die Ziege benahm sich tadellos, die Drehtür nicht.', 'neutral'], P(s, c).district); return 'Zwölf Leute, ein Karren, eine Ziege. Der Portier hält die Tür auf.'; } },
      { label: 'Löschen lassen, geschenkt', detail: () => 'der Nachbar merkt sich das', run(s) { rep(s, 3); credit(s, 2); return 'Eine Flasche Veltliner und eine Zusage: Wenn er einmal verkauft, ruft er zuerst dich an.'; } },
    ],
  },
  {
    id: 'forecast-model', title: 'Das Modell braucht einen Namen', category: 'office', weight: 1.8, cooldown: 40,
    when: (s) => (s.player.team.analyst ? { cost: firm(s, 0.002, 3000, 40_000) } : null),
    text: () => 'Jonas Riedl hat zwei Nächte nicht geschlafen und ein Modell gebaut, das den Markt vorhersagt. Es sagt „Orangensaft“. Jonas meint, es brauche nur bessere Daten. Und Orangensaft, für ihn.',
    choices: [
      { label: 'Daten kaufen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost); const f = forecast(s), best = s.market.projects.some((p) => p.stage === 'rumor'); return `Das Modell hustet und wird konkret: „${PHASES[f.next].name} in etwa ${monthsDative(f.months)}. Leitzins dann eher ${pct(f.rateTarget, 1)}.“${best ? ' Außerdem empfiehlt es, die Gerüchte aus dem Rathaus ernst zu nehmen.' : ''}`; } },
      { label: 'Jonas heimschicken', detail: () => 'schlafen hilft', run(s) { raise(s, 'analyst', -0.03); return 'Am nächsten Tag findet er den Fehler: eine Einkaufsliste in Zeile vier.'; } },
    ],
  },
  {
    id: 'new-rooms', title: 'Das Büro ist eine Küche', category: 'office', weight: 1.6, once: true, minLevel: 3,
    when: (s) => (Object.keys(s.player.team).length >= 2 ? { cost: firm(s, 0.025, 18_000, 160_000) } : null),
    text: () => 'Eure Besprechungen finden am Herd statt, und der Notar hat sich beim letzten Mal in die Butter gesetzt. Es gibt zwei Angebote: eine Beletage in der Altstadt mit Stuck und ein Souterrain im Südfeld mit Heizkörper.',
    choices: [
      { label: 'Die Beletage', detail: (s, c) => `${eur(c.cost)}, macht Eindruck bei Banken und Verkäufern`, need: canPay(), run(s, c) { pay(s, c.cost); rep(s, 6); credit(s, 7); return 'Der Stuck zeigt vier Engel und einen Heizungsbauer. Bankdirektoren schauen hinauf und werden milder.'; } },
      { label: 'Das Souterrain', detail: (s, c) => `${eur(c.cost * 0.2)}, ehrlich und trocken`, run(s, c) { pay(s, c.cost * 0.2); rep(s, 2); for (const t of Object.values(s.player.team)) t.raise = (t.raise ?? 0) - 0.03; return 'Man sieht nur Schuhe vorbeigehen. Ivana würde sagen, das sei Marktforschung.'; } },
      { label: 'Die Küche reicht', run(s) { rep(s, -1); return 'Ihr kauft eine zweite Butterdose. Mit Deckel.'; } },
    ],
  },
  {
    id: 'trainee-fatma', title: 'Bewerbung mit Kaffeefleck', category: 'office', weight: 1.7, once: true, minLevel: 2, maxLevel: 5,
    when: (s) => ({ cost: small(s, 5200) }),
    text: () => 'Fatma Yılmaz ist siebzehn, möchte Immobilienkauffrau lernen und hat dir statt eines Lebenslaufs eine Liste mit elf Fehlern in deinen Inseraten geschickt. Zwei davon waren dir neu. Der Kaffeefleck, schreibt sie, sei Fehler zwölf.',
    choices: [
      { label: 'Lehrstelle anbieten', detail: (s, c) => `${eur(c.cost)} für drei Jahre Ausbildung`, need: canPay(), run(s, c) { pay(s, c.cost); rep(s, 4); later(s, 34, 42, 'trainee-returns', {}); return 'Am ersten Tag sortiert sie die Schlüssel. Am zweiten weiß sie, wofür sie sind.'; } },
      { label: 'Ein Praktikum, zwei Wochen', detail: () => 'kostet nichts', run(s) { rep(s, 1); return 'Danach stimmen alle Inserate. Sie geht zu Heimbau, dort nimmt man sie sofort.'; } },
      { label: 'Fehler korrigieren und nicht antworten', run(s) { rep(s, -2); return 'Sie schickt eine zweite Liste. Sie enthält nur einen Punkt: „Manieren“.'; } },
    ],
  },
  {
    id: 'trainee-returns', title: 'Fatma macht einen Vorschlag', category: 'office', weight: 0, when: () => ({}),
    text: () => 'Lehrabschluss mit Auszeichnung. Fatma Yılmaz legt dir drei Mappen auf den Tisch: ein Haus, das niemand am Radar hat, eine Liste zu teurer Verträge und eine Kündigung, noch ohne Datum. „Eine davon dürfen Sie behalten“, sagt sie.',
    choices: [
      { label: 'Das Haus', detail: () => 'ein stilles Angebot unter Schätzwert', run(s) { const p = quietHouse(s, 'private', 0.35, 2.4); if (!p) { gain(s, firm(s, 0.01, 6000, 80_000)); return 'Der Eigentümer hat es sich anders überlegt. Dafür verrechnet Fatma die Vorarbeit an die Konkurrenz weiter, mit Gewinn.'; } p.inspected = 2; p.defects.forEach((d) => { d.known = true; }); quietOffer(s, p, 0.88, 0.76, 'Kontakt von Fatma Yılmaz'); return { propertyId: p.id, text: `${p.address}, ${DISTRICTS[p.district].name}. Sie hat auch schon das Gutachten. Das Inserat siehst nur du, zwei Monate lang.` }; } },
      { label: 'Die Verträge', detail: () => 'dein Team kostet dauerhaft weniger', run(s) { for (const t of Object.values(s.player.team)) t.raise = (t.raise ?? 0) - 0.1; gain(s, firm(s, 0.006, 3000, 60_000)); return 'Versicherung, Wartung, Kopierer. Der Kopierer wurde jahrelang doppelt bezahlt. Von beiden Seiten.'; } },
      { label: 'Die Kündigung, mit gutem Zeugnis', detail: () => 'dein Ruf reist mit ihr', run(s) { rep(s, 9); return 'Sie gründet eine eigene Hausverwaltung. Auf ihrer Webseite steht, wo sie gelernt hat. In Fettdruck.'; } },
    ],
  },
];

const RIVAL_EVENTS = [
  {
    id: 'rival-offer', title: (s, c) => `${s.rivals.find((r) => r.id === c.rival).person} will kaufen`, category: 'rival', weight: 1.8, cooldown: 16, minLevel: 2,
    when(s) {
      const r = s.rivals.filter((x) => !x.bankrupt && x.cash > 400_000 && x.stress < 0.5); if (!r.length) return null;
      const who = pick(s, r), p = one(s, (x) => !x.works && !x.sale && seen(s, x) < who.cash * 2);
      return p && { propertyId: p.id, rival: who.id, price: Math.round((seen(s, p) * range(s, 1.02, 1.17)) / 1000) * 1000 };
    },
    text: (s, c) => { const p = P(s, c), v = eur(seen(s, p)); return { hofstetter: `Ein Brief, mit der Hand geschrieben: ${eur(c.price)} für ${p.address}. „Mein Großvater hat dort Karten gespielt.“ Dein Schätzwert: ${v}.`, krall: `Ein Anruf ohne Begrüßung: ${eur(c.price)} für ${p.address}. „Ich brauch die Antwort, bevor der Lift da ist.“ Dein Schätzwert: ${v}.`, heimbau: `Renate Moser kommt persönlich, mit Thermoskanne: ${eur(c.price)} für ${p.address}, damit es leistbar bleibt. Dein Schätzwert: ${v}.` }[c.rival]; },
    choices: [
      { label: 'Verkaufen', detail: () => 'ein Kredit wird abgelöst', need: (s, c) => (rival(s, c.rival) ? canSell()(s, c) : 'Die Firma gibt es nicht mehr'), run(s, c) { const r = sellProperty(s, P(s, c), c.price, c.rival); if (!r.ok) return r.error; like(s, c.rival, 12); return `Verkauft. Gewinn vor Steuer: ${eur(r.gain)}.`; } },
      { label: 'Acht Prozent mehr verlangen', detail: () => odds(0.4), need: (s, c) => (rival(s, c.rival) ? canSell(1.08)(s, c) : 'Die Firma gibt es nicht mehr'), run(s, c) { if (luck(s, 0.4)) { const r = sellProperty(s, P(s, c), c.price * 1.08, c.rival); return r.ok ? `Eine Pause, dann ein Ja. Gewinn vor Steuer: ${eur(r.gain)}.` : r.error; } like(s, c.rival, -3); return { hofstetter: '„Mein Großvater hat dort auch verloren“, sagt er und steckt den Brief wieder ein.', krall: 'Der Lift ist da.', heimbau: 'Sie schraubt die Thermoskanne zu. „Um das Geld bauen wir zwei Spielplätze.“' }[c.rival]; } },
      { label: 'Ablehnen', run(s, c) { return { hofstetter: '„Behalten Sie es. Aber behalten Sie es ordentlich.“', krall: '„Sie melden sich schon wieder“, sagt die Stimme und legt auf.', heimbau: '„Dann eben ohne uns“, sagt sie. „Aber die Fenster gehören gemacht.“' }[c.rival]; } },
    ],
  },
  {
    id: 'krall-bet', title: 'Eine Wette, vor Zeugen', category: 'rival', weight: 1.5, cooldown: 60, minLevel: 3,
    when(s) { const r = rival(s, 'krall'); return r ? { rival: 'krall', stake: firm(s, 0.012, 8000, 250_000), mine: Math.round(netWorth(s)), theirs: r.history.at(-1) ?? 1 } : null; },
    text: (s, c) => `Beim Maklerempfang stellt sich Valentina Krall neben dich ans Buffet. „Zwei Jahre“, sagt sie. „Wer prozentuell mehr zulegt. Der andere zahlt ${eur(c.stake)}, an die Tafel für Bedürftige oder an mich, je nachdem.“ Es wird still. Sogar die Brötchen warten.`,
    choices: [
      { label: 'Einschlagen', detail: (s, c) => `um ${eur(c.stake)}, Abrechnung in 24 Monaten`, run(s, c) { later(s, 24, 24, 'krall-bet-result', c); return 'Drei Leute filmen den Handschlag. Ihre Hand ist kalt vom Sektglas. Hoffentlich.'; } },
      { label: 'Um die Ehre', detail: () => 'ohne Geld, mit Ruf', run(s, c) { later(s, 24, 24, 'krall-bet-result', { ...c, stake: 0 }); return '„Die Ehre“, wiederholt sie, als müsste sie das Wort nachschlagen.'; } },
      { label: 'Ein Brötchen nehmen', run(s) { rep(s, -1); return 'Mit Ei. Es war das letzte.'; } },
    ],
  },
  {
    id: 'krall-bet-result', title: 'Abgerechnet wird zum Schluss', category: 'rival', weight: 0,
    when(s, c) { const r = s.rivals.find((x) => x.id === 'krall'), mine = netWorth(s) / Math.max(1, c.mine) - 1, theirs = r.bankrupt ? -1 : (r.history.at(-1) ?? 0) / Math.max(1, c.theirs) - 1; return { ...c, won: mine > theirs, up: +mine.toFixed(3), other: +theirs.toFixed(3) }; },
    text: (s, c) => (krallMine(s) ? 'Zwei Jahre sind um, dasselbe Buffet, dieselben Zeugen. Nur gehört Krall Capital inzwischen dir. Wettschulden bei sich selbst einzutreiben, davon rät sogar Valentina Krall ab. Die Wette ist hinfällig.' : `Zwei Jahre sind um, dasselbe Buffet, dieselben Zeugen. Du: ${pct(c.up, 0)}. Valentina Krall: ${c.other <= -1 ? 'insolvent, aber pünktlich' : pct(c.other, 0)}. ${c.won ? 'Sie hat das Kuvert schon in der Hand.' : c.stake ? 'Sie hält die Hand schon auf.' : 'Sie richtet sich schon die Frisur fürs Foto.'}`),
    choices: [
      { label: 'Ein Brötchen auf alte Zeiten', show: krallMine, detail: () => 'niemand zahlt, niemand gewinnt', run() { return 'Sie nimmt das mit Ei. Es war wieder das letzte.'; } },
      { label: (s, c) => (c.won ? (c.stake ? 'Der Tafel spenden lassen' : 'Großzügig sein') : c.stake ? 'Zahlen und lächeln' : 'Gratulieren und lächeln'), show: (s) => !krallMine(s), detail: (s, c) => (c.won ? 'dein Ruf steigt deutlich' : c.stake ? eur(c.stake) : 'kostet nur Stolz'), run(s, c) { if (c.won) { rep(s, 8); like(s, 'krall', 4); return c.stake ? 'Die Tafel bekommt einen Kühlwagen. Auf dem Kühlwagen steht dein Name, ihrer steht am Reifen.' : '„Knapp war es“, sagst du laut. Es war nicht knapp. Sie weiß es, und sie weiß, dass du es weißt.'; } if (c.stake) pay(s, c.stake); rep(s, -1); like(s, 'krall', 6); return '„Revanche in zwei Jahren“, sagt sie. Es ist das Netteste, was sie je zu jemandem gesagt hat.'; } },
      { label: (s, c) => (c.won ? 'Das Kuvert nehmen' : 'Die Berechnung anzweifeln'), show: (s) => !krallMine(s), detail: (s, c) => (c.won ? (c.stake ? `bringt ${eur(c.stake)}` : 'leer, aber deins') : odds(0.3)), run(s, c) { if (c.won && !c.stake) { rep(s, 4); like(s, 'krall', -3); return 'Leer, wie vereinbart. Auf der Innenseite steht „Gratuliere“, zweimal durchgestrichen. Es hängt jetzt gerahmt im Büro.'; } if (c.won) { gain(s, c.stake); like(s, 'krall', -8); return 'Es ist in Zwanzigern. Sie hat an jeden einzelnen eine Büroklammer gehängt.'; } if (luck(s, 0.3)) return 'Du hast tatsächlich recht: Ihr Büro hat eine Halle doppelt gezählt. Unentschieden.'; if (c.stake) pay(s, c.stake * 1.2); rep(s, -5); return 'Du hast unrecht, vor allen. Es dauert zwölf Minuten.'; } },
    ],
  },
  {
    id: 'hofstetter-tarock', title: 'Tarock bei Hofstetter', category: 'rival', weight: 1.6, cooldown: 40, minLevel: 2,
    when: (s) => (rival(s, 'hofstetter') ? { rival: 'hofstetter', stake: firm(s, 0.002, 300, 12_000) } : null),
    text: () => 'Kommerzialrat Hofstetter braucht einen vierten Mann für Donnerstag, es darf auch eine Frau sein, er sei da modern. Gespielt wird um Geld, geredet wird über Häuser. Beides mit Stich.',
    choices: [
      { label: 'Spielen, um zu gewinnen', detail: (s, c) => `Einsatz ${eur(c.stake)}, ${odds(0.45)}`, run(s, c) { if (luck(s, 0.45)) { gain(s, c.stake * 2); like(s, 'hofstetter', -4); return 'Du stichst ihm den Mond ab. Er sagt eine Stunde lang nichts mehr.'; } pay(s, c.stake); like(s, 'hofstetter', 6); return 'Er zählt deine Scheine zweimal und schenkt dir vom guten Schnaps nach.'; } },
      { label: 'Verlieren und zuhören', detail: (s, c) => `${eur(c.stake)}, er wird redselig`, run(s, c) { pay(s, c.stake); like(s, 'hofstetter', 15); const p = quietHouse(s, 'hofstetter', 0.25, 2.6); if (p && luck(s, 0.6)) { quietOffer(s, p, 1, 0.9, 'KR Alois Hofstetter', 'sentimental'); return { propertyId: p.id, text: `Um Mitternacht sagt er: „${p.address}. Mir wird das zu viel. Aber nur an wen, der grüßt.“ Zwei Monate hast du Zeit.` }; } return 'Er erzählt von 1974. Alles davon. Dafür grüßt er dich jetzt zuerst.'; } },
      { label: 'Eine Ausrede erfinden', run(s) { like(s, 'hofstetter', -3); return 'Du sagst „Elternabend“. Er weiß, dass keine Schule am Donnerstag Elternabend hat.'; } },
    ],
  },
  {
    id: 'heimbau-joint', title: 'Renate Moser rechnet vor', category: 'rival', weight: 1.6, cooldown: 60, minLevel: 3,
    when: (s) => (rival(s, 'heimbau') ? { rival: 'heimbau', cost: firm(s, 0.05, 25_000, 1_200_000) } : null),
    text: (s, c) => `Die Obfrau von Heimbau plant vierzig leistbare Wohnungen und sucht jemanden, der mitgeht. Dein Anteil wäre ${eur(c.cost)}, zurück gibt es ihn in zwei bis drei Jahren mit Zinsen, „so sicher, wie Beton halt ist“. Reich werde man davon nicht, sagt sie. Schlafen könne man.`,
    choices: [
      { label: 'Beteiligen', detail: (s, c) => `${eur(c.cost)}, bescheidener Ertrag, Ruf steigt`, need: canPay(), run(s, c) { pay(s, c.cost); rep(s, 6); like(s, 'heimbau', 18); later(s, 26, 34, 'heimbau-dividend', { rival: 'heimbau', cost: c.cost, delay: luck(s, 0.25) }); return 'Der Vertrag hat zwei Seiten. Du suchst eine Stunde lang den Haken und findest eine Heftklammer.'; } },
      { label: 'Nur das Grundstück loben', run(s) { like(s, 'heimbau', -2); return '„Lob nehmen wir auch“, sagt sie. „Aber die Baufirma nimmt es nicht.“'; } },
    ],
  },
  {
    id: 'heimbau-dividend', title: 'Vierzig Klingelschilder', category: 'rival', weight: 0, when: (s, c) => c,
    text: (s, c) => (c.delay ? `Die Heimbau-Wohnungen sind fertig, später und teurer als geplant. Renate Moser legt dir die Abrechnung hin: ${eur(c.cost * 1.05)} statt der erhofften ${eur(c.cost * 1.18)}. Sie hat sie auf Recyclingpapier gedruckt.` : `Die Heimbau-Wohnungen sind bezogen, vierzig Klingelschilder, elf Alphabete. Renate Moser legt dir die Abrechnung hin: ${eur(c.cost * 1.18)}. „Auf den Cent“, sagt sie. „Wir haben zweimal gezählt.“`),
    choices: [
      { label: 'Auszahlen lassen', detail: (s, c) => `bringt ${eur(c.cost * (c.delay ? 1.05 : 1.18))}`, run(s, c) { gain(s, c.cost * (c.delay ? 1.05 : 1.18)); return 'Das Geld ist am selben Tag da. Genossenschaften überweisen offenbar noch von Hand, aber schnell.'; } },
      { label: 'Den Ertrag für einen Spielplatz lassen', detail: (s, c) => `bringt ${eur(c.cost)}, Ruf steigt deutlich`, run(s, c) { gain(s, c.cost); rep(s, 9); like(s, 'heimbau', 15); addNews(s, ['Spielplatz mit Bagger', `${s.player.companyName} verzichtet auf den Gewinn aus einem Heimbau-Projekt. Zur Eröffnung rutscht Obfrau Moser als Erste.`, 'up'], 'suedfeld'); return 'Es gibt eine Rutsche, ein Klettergerüst und einen echten Bagger ohne Motor. Dreißig Kinder haben ihn schon repariert.'; } },
    ],
  },
  {
    id: 'poach-tenants', title: 'Umzugshilfe von Krall Capital', category: 'rival', weight: 1.6, cooldown: 34, minLevel: 3,
    when(s) { const p = rival(s, 'krall') && one(s, (x) => whole(x) && x.occupied >= 4 && !isHome(x)) || rival(s, 'krall') && one(s, (x) => whole(x) && x.occupied >= 6); return p ? { propertyId: p.id, rival: 'krall', n: Math.max(1, Math.round(p.occupied * 0.2)), cost: Math.round(monthlyRent(s, p) * 0.9 / 100) * 100 } : null; },
    text: (s, c) => `${Where(P(s, c))} hängen seit heute Flyer: „Drei Monate mietfrei, Umzug geschenkt. Krall Capital.“ ${isHome(P(s, c)) ? 'Im Stiegenhaus' : 'In der Teeküche'} werden Quadratmeter verglichen. ${c.n === 1 ? 'Eine Partei hätte' : `${c.n} Parteien hätten`} angeblich schon Kartons.`,
    choices: [
      { label: 'Mitziehen: ein Monat gratis', detail: (s, c) => `${eur(c.cost)}, alle bleiben`, run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 9); return 'Die Kartons werden wieder flach gelegt. Einer wird Katzenhaus.'; } },
      { label: 'Kuchen und Argumente', detail: (s, c) => odds(0.3 + P(s, c).mood / 200), run(s, c) { if (luck(s, 0.3 + P(s, c).mood / 200)) { mood(P(s, c), 5); return 'Apfelstrudel, drei Bleche. Jemand hat Kralls Verträge gelesen, bis zum Kleingedruckten, laut.'; } leave(s, P(s, c), c.n, 'Abgeworben'); return `Der Strudel war gut. ${c.n === 1 ? 'Eine Partei geht' : `${c.n} Parteien gehen`} trotzdem, mit Strudel.`; } },
      { label: 'Reisende ziehen lassen', detail: () => 'neu vermieten, vielleicht teurer', run(s, c) { leave(s, P(s, c), c.n, 'Abgeworben'); return 'Der Lift riecht drei Tage nach Klebeband.'; } },
    ],
  },
  {
    id: 'rival-distress', title: (s, c) => `${s.rivals.find((r) => r.id === c.rival).person} klopft an`, category: 'rival', weight: 4, cooldown: 14, minLevel: 3, silence: 1,
    when(s) { const r = s.rivals.find((x) => !x.bankrupt && x.stress > 0.45), p = r && quietHouse(s, r.id, 0.2, 2.6); return p ? { propertyId: p.id, foreign: true, rival: r.id } : null; },
    text: (s, c) => { const p = P(s, c); return `Es ist halb neun am Abend, und es klopft hinten. „Ich verkaufe ${p.address}. Heute noch leise, nächste Woche vielleicht laut.“ Die Banken fragen nach, und zwar nicht mehr freundlich. Schätzwert: ${eur(seen(s, p))}.`; },
    choices: [
      { label: 'Ins Gespräch kommen', detail: () => 'stilles Angebot, deutlich unter Wert', run(s, c) { const p = P(s, c), r = rival(s, c.rival); if (p.owner !== c.rival || !r || taken(s, p)) return 'Zu spät. Die Bank war schneller.'; quietOffer(s, p, 0.86, 0.76, r.person, 'distress'); like(s, c.rival, 5); return { propertyId: p.id, text: 'Zwei Monate, kein Makler, kein Wort zu niemandem. Der Handschlag dauert etwas zu lang.' }; } },
      { label: 'Eine Suppe anbieten und ablehnen', detail: () => 'das vergisst man dir nicht', run(s, c) { like(s, c.rival, 12); return 'Die Suppe wird gegessen, bis auf den letzten Löffel. Über Häuser redet ihr nicht.'; } },
      { label: 'Dem Boten einen Hinweis geben', detail: () => 'der Druck auf die Firma steigt', run(s, c) { const r = rival(s, c.rival); if (r) { r.stress = Math.min(1, r.stress + 0.2); r.cash -= 300_000 * s.market.cpi; } like(s, c.rival, -30); rep(s, -3); addNews(s, [`${r?.name ?? 'Ein Mitbewerber'}: Banken werden nervös`, 'Der Redaktion liegt ein Hinweis aus der Branche vor. Die Branche schweigt und schaut auf ihre Schuhe.', 'down']); return 'Am Montag steht es drin. Am Dienstag weiß jeder, von wem.'; } },
    ],
  },
  {
    id: 'rival-press', title: 'Ein Leserbrief von R. Moser', category: 'rival', weight: 2.4, cooldown: 36, minLevel: 3,
    when(s) { const p = rival(s, 'heimbau') && one(s, (x) => isHome(x) && whole(x) && x.occupied && x.mood < 48); return p ? { propertyId: p.id, rival: 'heimbau', cost: firm(s, 0.004, 3000, 50_000) } : null; },
    text: (s, c) => `Im Boten steht heute ein Leserbrief über das Haus ${P(s, c).address}: Schimmel am Gang, Licht defekt, Vermieter unsichtbar. Unterschrieben hat Renate Moser, Heimbau, „ohne jede Schadenfreude, nur mit Fotos“.`,
    choices: [
      { label: 'Reparieren und sie zur Abnahme einladen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 14); cond(P(s, c), 3); rep(s, 4); like(s, 'heimbau', 10); return 'Sie kommt mit Taschenlampe, findet nichts und schreibt einen zweiten Brief. Er ist kürzer, aber freundlich.'; } },
      { label: 'Gegendarstellung', detail: () => odds(0.4), run(s) { if (luck(s, 0.4)) { rep(s, 1); return 'Der Gang war tatsächlich der vom Nebenhaus. Selten so über ein Nebenhaus gefreut.'; } rep(s, -5); return 'Sie hatte noch mehr Fotos.'; } },
      { label: 'Aussitzen', run(s, c) { rep(s, -4); mood(P(s, c), -4); return 'Der Brief hängt jetzt am Schwarzen Brett. Neben dem Waschküchenkalender.'; } },
    ],
  },
];

export const BUSINESS_EVENTS = [...MARKET_EVENTS, ...OFFICE_EVENTS, ...RIVAL_EVENTS];

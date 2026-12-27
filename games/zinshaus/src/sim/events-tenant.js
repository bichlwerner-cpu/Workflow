/** Ereignisse mit Mieterinnen, Mietern und Nachbarschaft. Aufbau siehe events.js, Werkzeug siehe events-kit.js. */
import { int, pick } from './rng.js';
import { monthlyRent, rentCeiling, valueOf } from './property.js';
import { sellProperty } from './deals.js';
import { eur } from './format.js';
import { addNews } from './news.js';
import { props, one, P, whole, isHome, isOld, where, Where, bill, small, pay, gain, canPay, canSell, rep, mood, cond, leave, later, luck, odds, legal, legalHint } from './events-kit.js';

/** Bewohntes Einzelobjekt mit passendem Mieter. */
const flat = (s, f = () => true) => one(s, (p) => p.units === 1 && p.tenant && isHome(p) && !p.works && f(p.tenant, p));
/** Der Mieter von damals ist noch da. */
const still = (s, c) => (P(s, c).tenant?.name === c.name ? c : null);

export const TENANT_EVENTS = [
  {
    id: 'tenant-union', title: 'Post von der Mieterberatung', category: 'tenant', weight: 2, cooldown: 22,
    when(s) { const p = one(s, (x) => x.regulated && x.occupied && x.rent > 0); return p && { propertyId: p.id, back: Math.round(monthlyRent(s, p) * 2.6 / 100) * 100 + 400 }; },
    text: (s, c) => `Für ${P(s, c).address} wird der Richtwert nachgerechnet. Angeblich fehlt ein Abschlag für „straßenseitig, laut“. Es geht um eine Rückzahlung von ${eur(c.back)}.`,
    choices: [
      { label: 'Vergleich anbieten', detail: (s, c) => eur(c.back * 0.55), run(s, c) { pay(s, c.back * 0.55, c.propertyId); mood(P(s, c), 6); return 'Handschlag am Gang. Die Sache ist vom Tisch, die Straße bleibt laut.'; } },
      { label: 'Zur Schlichtungsstelle', detail: (s) => legalHint(s, 0.48), run(s, c) { if (luck(s, legal(s, 0.48))) { mood(P(s, c), -7); return 'Du bekommst recht. Im Stiegenhaus grüßt dich trotzdem niemand.'; } pay(s, c.back * 1.35, c.propertyId); rep(s, -3); return 'Verloren. Rückzahlung samt Zinsen, und die Formulierung „laut“ bleibt im Akt.'; } },
    ],
  },
  {
    id: 'arrears-talk', title: 'Zwei Mieten und eine Topfpflanze', category: 'tenant', weight: 4, cooldown: 14,
    when(s) { const p = flat(s, (t) => t.arrears >= 2); return p && { propertyId: p.id, name: p.tenant.name, owed: Math.round(monthlyRent(s, p) * p.tenant.arrears), cost: small(s, 2200) }; },
    text: (s, c) => `${c.name} schuldet dir ${eur(c.owed)}. Beim Läuten macht jemand auf, bittet dich herein und erzählt von einem Arbeitgeber, der „umstrukturiert“. Auf dem Tisch liegen deine Mahnungen, nach Datum sortiert.`,
    choices: [
      { label: 'Ratenplan auf einem Blatt Papier', detail: () => `kostet nichts, ${odds(0.65)}`, run(s, c) { const t = P(s, c).tenant; if (luck(s, 0.65)) { gain(s, c.owed * 0.8, c.propertyId); t.arrears = 0; t.reliability = Math.min(1, t.reliability + 0.08); mood(P(s, c), 8); return `Es dauert, aber es kommt: ${eur(c.owed * 0.8)}. Den Rest erlässt du, gegen einen Ableger der Topfpflanze.`; } t.reliability = Math.max(0.55, t.reliability - 0.08); return 'Die erste Rate kommt. Die zweite kommt vom Konto der Schwester. Eine dritte gibt es nicht.'; } },
      { label: 'Räumungsklage', detail: (s, c) => `${eur(c.cost)}, dauert ein halbes Jahr`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); rep(s, -2); mood(P(s, c), -15); later(s, 5, 8, 'arrears-court', { propertyId: c.propertyId, name: c.name, owed: c.owed }); return 'Das Bezirksgericht vergibt eine Aktenzahl. Sie ist länger als der Mietvertrag.'; } },
      { label: 'Kontakte spielen lassen', detail: (s) => `du suchst einen Job, ${odds(0.35 + s.player.reputation / 300)}`, run(s, c) { const t = P(s, c).tenant; if (luck(s, 0.35 + s.player.reputation / 300)) { t.arrears = 0; t.reliability = 0.99; gain(s, c.owed, c.propertyId); rep(s, 3); return 'Eine Bekannte sucht jemanden für die Buchhaltung. Ausgerechnet. Drei Monate später ist alles bezahlt.'; } return 'Zwei Vorstellungsgespräche, beide „sehr interessant“. Geld gibt es keines.'; } },
    ],
  },
  {
    id: 'arrears-court', title: 'Räumungstermin', category: 'tenant', weight: 0, when: still,
    text: (s, c) => `Der Gerichtsvollzieher steht mit dir vor der Tür von ${P(s, c).address}. ${c.name} hat gepackt und hält dir einen Umschlag hin: die Hälfte. Und eine Bitte um drei Wochen.`,
    choices: [
      { label: 'Umschlag nehmen, drei Wochen geben', detail: (s, c) => `${eur(c.owed * 0.5)}, die Wohnung wird frei`, run(s, c) { gain(s, c.owed * 0.5, c.propertyId); rep(s, 2); leave(s, P(s, c), 1, `${c.name} zieht aus`); return 'Nach drei Wochen ist die Wohnung leer und gewischt. Die Topfpflanze steht am Fensterbrett.'; } },
      { label: 'Heute ist heute', detail: () => 'Schlüssel sofort, Kaution bleibt bei dir', run(s, c) { gain(s, c.owed * 0.9, c.propertyId); rep(s, -5); leave(s, P(s, c), 1, 'Räumung vollzogen'); return 'Um zehn ist das Schloss getauscht. Der Gerichtsvollzieher schaut dabei auf seine Schuhe.'; } },
      { label: 'Klage zurückziehen', detail: () => 'der Vertrag bleibt, die Schulden auch', run(s, c) { const t = P(s, c).tenant; t.reliability = Math.max(t.reliability, 0.93); t.arrears = Math.max(0, t.arrears - 1); mood(P(s, c), 22); rep(s, 1); return 'Stille. Dann eine sehr feste Umarmung. Ab jetzt wird am Zweiten bezahlt, fast immer.'; } },
    ],
  },
  {
    id: 'noise-night', title: 'Polka um halb drei', category: 'tenant', weight: 2.2, cooldown: 20,
    when(s) { const p = flat(s, (t) => ['party', 'student'].includes(t.trait)); return p && { propertyId: p.id, name: p.tenant.name, cost: small(s, 1700) }; },
    text: (s, c) => `Über ${c.name} (${P(s, c).address}) gibt es vier Beschwerden, zwei davon auf Notenpapier. Die Nachbarin darunter führt ein Protokoll. Letzter Eintrag: „02:31 Uhr, Polka. 02:40 Uhr, gute Polka.“`,
    choices: [
      { label: 'Teppiche und Türdichtungen zahlen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); P(s, c).tenant.wear = Math.max(0.8, P(s, c).tenant.wear - 0.5); return 'Man hört nur noch den Bass. Die Nachbarin findet, der fehle ihr jetzt fast.'; } },
      { label: 'Schriftlich abmahnen', detail: () => odds(0.6), run(s, c) { mood(P(s, c), -10); if (luck(s, 0.6)) { P(s, c).tenant.wear = Math.max(1, P(s, c).tenant.wear - 0.4); return 'Seither wird um zehn auf Kopfhörer umgestellt. Man sieht durchs Fenster lautlose Tänzer.'; } rep(s, -2); return 'Die Abmahnung hängt gerahmt im Vorzimmer. Man sieht sie auf den Fotos vom nächsten Fest.'; } },
      { label: 'Selbst hingehen, mit Bier', detail: () => odds(0.5), run(s, c) { pay(s, 40, c.propertyId); if (luck(s, 0.5)) { mood(P(s, c), 12); rep(s, 1); return 'Um eins ist Schluss, sie versprechen: einmal im Monat, mit Anmeldung. Die Nachbarin tanzt.'; } return 'Um vier gehst du heim. Vom Reden war keine Rede.'; } },
    ],
  },
  {
    id: 'minipig', title: 'Elfriede, 9 Kilo', category: 'tenant', weight: 1.6, cooldown: 80,
    when(s) { const p = flat(s, (t, x) => t.until - s.month > 14 && x.area > 40); return p && { propertyId: p.id, name: p.tenant.name, deposit: small(s, 1200) }; },
    text: (s, c) => `${c.name} fragt, ob ein Haustier erlaubt sei. „Ein Minischwein“, heißt es. „Sie bleibt klein, hat der Züchter gesagt.“ Beigelegt ist ein Foto. Elfriede trägt darauf eine Masche.`,
    choices: [
      { label: 'Elfriede ist willkommen', detail: () => 'der Züchter wird es wissen', run(s, c) { mood(P(s, c), 14); later(s, 7, 12, 'minipig-grown', { propertyId: c.propertyId, name: c.name }); return 'Sie quiekt, wenn der Postler kommt. Der Postler quiekt zurück.'; } },
      { label: 'Ja, mit zusätzlicher Kaution', detail: (s, c) => `${eur(c.deposit)} Sicherheit`, run(s, c) { gain(s, c.deposit, c.propertyId); mood(P(s, c), 4); later(s, 7, 12, 'minipig-grown', { propertyId: c.propertyId, name: c.name }); return 'Im Vertrag steht jetzt „1 Schwein (mini)“. Die Klammer war deine Idee.'; } },
      { label: 'Nein', run(s, c) { mood(P(s, c), -12); return 'Es wird ein Hamster. Er heißt auch Elfriede.'; } },
    ],
  },
  {
    id: 'minipig-grown', title: 'Elfriede, 94 Kilo', category: 'tenant', weight: 0, when: still,
    text: (s, c) => `Der Züchter hat sich geirrt. Elfriede passt nicht mehr in den Lift, das Parkett ${where(P(s, c))} hat Wellen, und unten wackelt der Luster, wenn sie sich umdreht.`,
    choices: [
      { label: 'Platz am Gnadenhof besorgen', detail: (s) => `${eur(small(s, 1500))} Patenschaft`, need: (s) => (s.player.cash < small(s, 1500) ? 'Dafür fehlt dir das Geld' : null), run(s, c) { pay(s, small(s, 1500), c.propertyId); mood(P(s, c), 10); rep(s, 4); addNews(s, ['Elfriede zieht aufs Land', 'Sechs Träger, ein Stiegenhaus voller Karotten. Das berühmteste Schwein der Stadt hat jetzt eine Wiese und zwölftausend Follower.', 'neutral'], P(s, c).district); return 'Das ganze Haus trägt. Beim Abschied weint auch der Postler.'; } },
      { label: 'Boden verstärken', detail: (s, c) => eur(bill(s, P(s, c), 1200, 28)), need: (s, c) => (s.player.cash < bill(s, P(s, c), 1200, 28) ? 'Dafür fehlt dir das Geld' : null), run(s, c) { const p = P(s, c); pay(s, bill(s, p, 1200, 28), c.propertyId); cond(p, 4); mood(p, 16); p.tenant.stay = (p.tenant.stay ?? 1) * 1.8; return `${c.name} will nie wieder ausziehen. Wohin auch.`; } },
      { label: 'Auf den Mietvertrag zeigen', detail: () => 'das Parkett leidet weiter', run(s, c) { mood(P(s, c), -14); cond(P(s, c), -9); return 'Man zeigt dir zurück: „1 Schwein“. Mehr steht da nicht.'; } },
    ],
  },
  {
    id: 'courtyard-garden', title: 'Paradeiser statt Parkplatz', category: 'tenant', weight: 1.7, cooldown: 60,
    when(s) { const p = one(s, (x) => isHome(x) && whole(x) && x.occupied >= 4); return p && { propertyId: p.id, cost: small(s, 3800), rent: small(s, 3 * 12 * 75) }; },
    text: (s, c) => `Die Hausgemeinschaft ${where(P(s, c))} will aus drei Hofparkplätzen einen Garten machen. Es gibt einen Plan auf Karopapier, eine Kompostbeauftragte und eine Gegenstimme mit Kombi.`,
    choices: [
      { label: 'Anlegen und zahlen', detail: (s, c) => `${eur(c.cost)}, das Haus dankt es`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 13); cond(P(s, c), 2); return 'Im August hängen Paradeiser über dem alten Halteverbotsschild. Der Mann mit dem Kombi gießt am meisten.'; } },
      { label: 'Erlauben, aber selber machen', detail: () => odds(0.6), run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), 9); return 'Ein Wochenende, zwanzig Schaufeln, ein Leiterwagen. Es wird erstaunlich schön.'; } mood(P(s, c), -3); return 'Die Hochbeete stehen halb, die Kompostbeauftragte ist zurückgetreten.'; } },
      { label: 'Parkplätze extern vermieten', detail: (s, c) => `bringt ${eur(c.rent)}`, run(s, c) { gain(s, c.rent, c.propertyId); mood(P(s, c), -8); return 'Drei Außendienstler parken jetzt im Hof. Sie grüßen nie.'; } },
    ],
  },
  {
    id: 'feast-hundred', title: 'Hundert Jahre, zweiter Stock', category: 'tenant', weight: 1.1, cooldown: 120, once: true,
    when(s) { const p = one(s, (x) => isHome(x) && whole(x) && isOld(x) && x.occupied >= 3); return p && { propertyId: p.id, cost: small(s, 900), lost: small(s, 5200) }; },
    text: (s, c) => `Hedwig Aichinger wird hundert. Sie wohnt ${where(P(s, c))}, seit sie laufen kann, und zahlt einen Zins, den man in alten Rechnungen nachschlagen muss. Die Hausbewohner fragen, ob du kommst.`,
    choices: [
      { label: 'Fest im Hof ausrichten', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 11); rep(s, 4); addNews(s, ['Hundert Jahre, eine Adresse', 'Hedwig Aichinger feierte im Hof ihres Hauses. Auf die Frage nach dem Geheimnis sagte sie: „Nie ausziehen.“', 'neutral'], P(s, c).district); return 'Sie tanzt mit dir. Sie führt.'; } },
      { label: 'Lebenslanges Wohnrecht schenken', detail: (s, c) => `kostet dich auf Dauer rund ${eur(c.lost)}`, need: canPay('lost'), run(s, c) { pay(s, c.lost, c.propertyId); mood(P(s, c), 14); rep(s, 8); return '„Auf Dauer“, liest sie laut vor und lacht so, dass die Brille beschlägt. Die halbe Stadt erzählt es weiter.'; } },
      { label: 'Blumen schicken', detail: (s) => eur(small(s, 60)), run(s, c) { pay(s, small(s, 60), c.propertyId); mood(P(s, c), 2); return 'Gladiolen. Sie sagt, ihr erster Vermieter hätte auch immer Gladiolen geschickt. 1948.'; } },
    ],
  },
  {
    id: 'sublet-suitcases', title: 'Jede Woche andere Koffer', category: 'tenant', weight: 1.8, cooldown: 36,
    when(s) { const p = flat(s, (t, x) => ['altstadt', 'josefigrund', 'donaulaende', 'bahnhof'].includes(x.district) && ['expat', 'quiet', 'party', 'late'].includes(t.trait)); return p && { propertyId: p.id, name: p.tenant.name, share: Math.round(monthlyRent(s, p) * 4 / 100) * 100 + 500 }; },
    text: (s, c) => `Die Wohnung ${P(s, c).address} steht im Internet: „Authentic Marienbruck, very quiet“. ${c.name} wohnt dort offiziell. Tatsächlich wohnen dort jede Woche andere Koffer.`,
    choices: [
      { label: 'Vertrag beenden', detail: () => 'die Wohnung steht dann leer', run(s, c) { rep(s, 1); leave(s, P(s, c), 1, 'Untervermietung beendet'); return 'Die Schlüsselbox an der Regenrinne lässt sich nicht entfernen. Sie bleibt als Denkmal.'; } },
      { label: 'Mitschneiden', detail: (s, c) => `${eur(c.share)}, wenn es keiner meldet: ${odds(0.55)}`, run(s, c) { if (luck(s, 0.55)) { gain(s, c.share, c.propertyId); mood(P(s, c), -4); return 'Ein Umschlag pro Saison. Im Bewertungsportal lobt jemand deine „lokale Diskretion“.'; } pay(s, c.share * 1.6, c.propertyId); rep(s, -7); return `Das Magistrat hat auch Internet. Strafe: ${eur(c.share * 1.6)}.`; } },
      { label: 'Einmal reden, dann Schluss', detail: () => odds(0.6), run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), -4); return 'Das Inserat verschwindet. Eine Familie aus Osaka läutet trotzdem noch, vier Tage lang.'; } mood(P(s, c), -4); rep(s, -2); return 'Das Inserat heißt jetzt „Very, very quiet“.'; } },
    ],
  },
  {
    id: 'savings-buyer', title: 'Eine Mappe mit Gummiband', category: 'tenant', weight: 1.7, cooldown: 40,
    when(s) { const p = flat(s, (t, x) => x.type === 'condo' && !x.sale && s.month - t.since > 10); return p && { propertyId: p.id, name: p.tenant.name, price: Math.round(valueOf(s, p, { known: false }) * 1.05 / 1000) * 1000 }; },
    text: (s, c) => `${c.name} möchte die Wohnung ${P(s, c).address} kaufen und bietet ${eur(c.price)}. Die Finanzierungszusage liegt in einer Mappe mit Gummiband, daneben ein Zettel: „Schätzwert ${eur(valueOf(s, P(s, c), { known: false }))}, bitte nicht nachverhandeln.“`,
    choices: [
      { label: 'Verkaufen', detail: () => 'über Schätzwert, ein Kredit wird abgelöst', need: canSell(), run(s, c) { const r = sellProperty(s, P(s, c), c.price); if (!r.ok) return r.error; rep(s, 3); return `Handschlag, Notar, Kaffee. Gewinn vor Steuer: ${eur(r.gain)}. Am nächsten Tag hängt ein neues Türschild.`; } },
      { label: 'Fünf Prozent mehr verlangen', detail: () => odds(0.45), need: canSell(1.05), run(s, c) { if (luck(s, 0.45)) { const r = sellProperty(s, P(s, c), c.price * 1.05); return r.ok ? `Die Mappe geht zu, geht auf, dann wird unterschrieben. Gewinn vor Steuer: ${eur(r.gain)}.` : r.error; } mood(P(s, c), -15); return 'Das Gummiband schnalzt. Im Haus grüßt man dich jetzt mit einer kleinen Pause.'; } },
      { label: 'Ich verkaufe nicht', run(s, c) { mood(P(s, c), -3); return '„Dann eben weiter Miete“, heißt es. Es klingt nicht wie eine Frage.'; } },
    ],
  },
  {
    id: 'cellist-upstairs', title: 'Bach, vierter Stock, täglich', category: 'tenant', weight: 1.5, cooldown: 60,
    when(s) { const p = one(s, (x) => isHome(x) && whole(x) && x.occupied >= 4); return p && { propertyId: p.id, cost: small(s, 4200) }; },
    text: (s, c) => `Zeynep Auer spielt Cello, sechs Stunden am Tag, weil sie im Herbst ein Probespiel hat. ${Where(P(s, c))} kennt inzwischen jeder die dritte Suite. Der Mann mit der Nachtschicht kennt sie am besten.`,
    choices: [
      { label: 'Proberaum im Keller ausbauen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); if (luck(s, 0.7)) later(s, 6, 10, 'cellist-concert', { propertyId: c.propertyId }); return 'Akustikplatten, eine Lampe, ein Sessel. Der Nachtschichtler schläft und vermisst ein bisschen die Gigue.'; } },
      { label: 'Übungszeiten festlegen', detail: () => odds(0.65), run(s, c) { if (luck(s, 0.65)) { mood(P(s, c), 2); return 'Zehn bis zwölf, drei bis sechs. Es hängt ein Zettel, er wird befolgt.'; } mood(P(s, c), -6); return 'Am ersten Tag diskutieren sieben Leute über Mittagsruhe. Am zweiten schreibt jemand „Dur!“ auf den Zettel.'; } },
      { label: 'Cello verbieten', detail: () => 'hält rechtlich kaum', run(s, c) { mood(P(s, c), -7); rep(s, -2); return 'Sie zieht zu einer Freundin zum Üben. Das Haus ist still und niemand findet es besser.'; } },
    ],
  },
  {
    id: 'cellist-concert', title: 'Eine Karte im Postkasten', category: 'tenant', weight: 0, when: (s, c) => (P(s, c).occupied ? c : null),
    text: (s, c) => `Zeynep Auer hat die Stelle beim Marienbrucker Orchester. Zum Dank will sie ${where(P(s, c))} ein Konzert im Hof geben, mit drei Kolleginnen. Ob du die Sessel übernimmst?`,
    choices: [
      { label: 'Sessel, Brötchen, Lampions', detail: (s) => eur(small(s, 700)), run(s, c) { pay(s, small(s, 700), c.propertyId); mood(P(s, c), 14); rep(s, 5); addNews(s, ['Kammermusik zwischen Wäscheleinen', 'Achtzig Leute im Hof, noch einmal so viele an den Fenstern. Der Mann aus der Nachtschicht hatte sich freigenommen.', 'up'], P(s, c).district); return 'Bei der Zugabe geht in jedem Stock ein Licht an. Zwei Leute fragen, ob im Haus etwas frei wird.'; } },
      { label: 'Klappsessel aus dem Keller reichen', detail: () => 'kostet nichts', run(s, c) { mood(P(s, c), 8); rep(s, 1); return 'Einer bricht zusammen, im Adagio. Es passt sogar.'; } },
    ],
  },
  {
    id: 'bakery-rent', title: 'Die Umsatzkurve ist ein Kipferl', category: 'tenant', weight: 2, cooldown: 26,
    when(s) { const p = ['crisis', 'cooling', 'recovery'].includes(s.market.phase) && one(s, (x) => x.type === 'shop' && x.tenant && !x.works); return p ? { propertyId: p.id, name: p.tenant.name, year: Math.round(monthlyRent(s, p) * 12 * 0.2 / 100) * 100 } : null; },
    text: (s, c) => `${c.name} (${P(s, c).address}) legt dir die Bücher auf den Tisch: minus dreißig Prozent. Gebeten wird um ein Jahr mit einem Fünftel weniger Miete. Das wären ${eur(c.year)}.`,
    choices: [
      { label: 'Nachlass gewähren', detail: (s, c) => `kostet ${eur(c.year)}, der Vertrag läuft dafür länger`, run(s, c) { pay(s, c.year, c.propertyId); const t = P(s, c).tenant; t.until = Math.max(t.until, s.month) + 36; t.reliability = Math.min(1, t.reliability + 0.03); mood(P(s, c), 16); rep(s, 3); return 'Drei Jahre Verlängerung, handschriftlich ergänzt. Du bekommst nie wieder ein Kipferl verrechnet.'; } },
      { label: 'Miete nach Umsatz', detail: () => 'halber Nachlass jetzt, der Rest ist Glück', run(s, c) { pay(s, c.year * 0.5, c.propertyId); const p = P(s, c), up = luck(s, 0.55); p.rent = +(p.rent * (up ? 1.08 : 0.95)).toFixed(2); mood(p, 8); return up ? 'Im Frühling läuft es wieder. Und du verdienst an jedem Kaffee ein bisschen mit.' : 'Es läuft nicht. Jetzt schlaft ihr beide schlecht, aber solidarisch.'; } },
      { label: 'Vertrag ist Vertrag', detail: () => `bleibt der Mieter? ${odds(0.55)}`, run(s, c) { if (luck(s, 0.55)) { mood(P(s, c), -12); return 'Die Miete kommt, auf den Cent. Mit dem Verwendungszweck „bitte“.'; } leave(s, P(s, c), 1, `${c.name} sperrt zu`); return 'Am Monatsletzten hängt ein Zettel im Fenster: „Danke für 22 Jahre“.'; } },
    ],
  },
  {
    id: 'neighbour-assembly', title: 'Mieterversammlung, Tagesordnungspunkt: du', category: 'tenant', weight: 2.6, cooldown: 24,
    when(s) { const p = one(s, (x) => whole(x) && isHome(x) && x.occupied >= 4 && x.mood < 50); return p && { propertyId: p.id, cost: bill(s, p, 1500, 7) }; },
    text: (s, c) => `${Where(P(s, c))} trifft man sich heute um sieben im Waschkeller. Punkt eins: das Licht am Gang. Punkt zwei: die Haustür. Punkt drei bist du, mit Fragezeichen.`,
    choices: [
      { label: 'Hingehen und die Liste abarbeiten', detail: (s, c) => `${eur(c.cost)}, dreht die Stimmung`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 20); cond(P(s, c), 3); rep(s, 2); return 'Du kommst mit Notizblock, gehst mit siebzehn Punkten und erledigst fünfzehn. Beim Licht am Gang klatscht jemand.'; } },
      { label: 'Hingehen und zuhören', detail: () => `gratis, ${odds(0.55)}`, run(s, c) { if (luck(s, 0.55)) { mood(P(s, c), 9); return 'Zwei Stunden auf einem Waschmaschinensockel. Am Ende sagt jemand: „Immerhin ist er gekommen. Oder sie.“'; } mood(P(s, c), -4); return 'Du sagst „grundsätzlich“. Es war das falsche Wort.'; } },
      { label: 'Einen Brief schicken', detail: () => 'macht es eher schlimmer', run(s, c) { mood(P(s, c), -8); rep(s, -2); return 'Der Brief wird vorgelesen, mit verteilten Rollen.'; } },
    ],
  },
  {
    id: 'moving-piano', title: 'Das Klavier von Familie Leitner', category: 'tenant', weight: 1.3, cooldown: 50,
    when(s) { const p = one(s, (x) => isHome(x) && whole(x) && x.floors >= 3 && x.occupied && !x.features.lift); return p && { propertyId: p.id, cost: small(s, 850) }; },
    text: (s, c) => `${Where(P(s, c))} steckt seit Mittag ein Klavier in der Kehre zum dritten Stock. Vor ihm die Familie Leitner, hinter ihm die Pizza für den vierten. Es geht nicht hinauf und nicht hinunter.`,
    choices: [
      { label: 'Klavierträger rufen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 5); return 'Zwei Männer schauen, nicken, drehen es einmal. Es war die ganze Zeit eine Frage der Schulter.'; } },
      { label: 'Geländer abmontieren', detail: () => odds(0.6), run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), 6); return 'Um zehn Uhr abends steht es oben. Jemand spielt „Alle meine Entchen“, das ganze Haus singt.'; } cond(P(s, c), -4); return 'Das Geländer ist ab, das Klavier ist ab, die Pizza ist kalt. In dieser Reihenfolge.'; } },
      { label: 'Dort stehen lassen', detail: () => 'im Ernst?', run(s, c) { mood(P(s, c), luck(s, 0.4) ? 7 : -9); return 'Es wird das Stiegenhausklavier. Manche lieben es. Die im dritten Stock lernen Klettern.'; } },
    ],
  },
  {
    id: 'caretaker-farewell', title: 'Frau Kovač gibt die Schlüssel ab', category: 'tenant', weight: 1.4, cooldown: 60,
    when(s) { const p = one(s, (x) => whole(x) && isHome(x) && x.units >= 6); return p && { propertyId: p.id, cost: bill(s, p, 3000, 3) }; },
    text: (s, c) => `Nach 31 Jahren hört die Hausbesorgerin von ${P(s, c).address} auf. Sie übergibt dir einen Schlüsselbund, auf dem drei Schlüssel fehlen und zwei zu viel sind. „Den da nie benutzen“, sagt sie, ohne zu sagen, welchen.`,
    choices: [
      { label: 'Nachfolgerin anstellen', detail: (s, c) => `${eur(c.cost)} im ersten Jahr, das Haus merkt es`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 12); cond(P(s, c), 4); return 'Amira Haider fängt am Ersten an. Am Zweiten sind alle Glühbirnen gleich.'; } },
      { label: 'Reinigungsfirma, zweimal die Woche', detail: (s, c) => eur(c.cost * 0.35), run(s, c) { pay(s, c.cost * 0.35, c.propertyId); mood(P(s, c), -4); return 'Es riecht nach Zitrone. Sonst merkt niemand, dass jemand da war.'; } },
      { label: 'Das Haus putzt sich schon selbst', detail: () => 'tut es nicht', run(s, c) { mood(P(s, c), -9); cond(P(s, c), -4); return 'Nach drei Wochen gibt es einen Putzplan, nach vier Wochen einen Putzkrieg.'; } },
    ],
  },
  {
    id: 'laundry-war', title: 'Der Waschküchenkalender', category: 'tenant', weight: 1.6, cooldown: 44,
    when(s) { const p = one(s, (x) => whole(x) && isHome(x) && x.occupied >= 5 && x.year < 1990); return p && { propertyId: p.id, cost: small(s, 3400), days: int(s, 2, 5) }; },
    text: (s, c) => `${Where(P(s, c))} hat jemand am Sonntag gewaschen. Seit ${c.days} Tagen hängt die Hausordnung in dreifacher Ausfertigung an der Waschküche, mit Leuchtstift. Zwei Parteien reden nur noch über ihre Kinder miteinander.`,
    choices: [
      { label: 'Zweite Waschmaschine kaufen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 10); return 'Der Krieg endet am Dienstag um 14 Uhr, mitten im Schleudergang.'; } },
      { label: 'Los entscheidet, öffentlich', detail: () => odds(0.6), run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), 6); return 'Aus dem Wäschekorb gezogen, mit Zeugen. Alle finden es ungerecht, also ist es gerecht.'; } mood(P(s, c), -6); return 'Die Verliererpartei verlangt eine Nachzählung.'; } },
      { label: 'Heraushalten', run(s, c) { mood(P(s, c), -5); return 'Am Freitag hängt ein einzelner Socken an deiner Bürotür.'; } },
    ],
  },
  {
    id: 'wedding-flat', title: 'Ein Zimmer mehr', category: 'tenant', weight: 1.5, cooldown: 50,
    when(s) { const p = flat(s, (t, x) => t.mood > 55 && x.area < 90 && ['quiet', 'handy', 'party', 'expat'].includes(t.trait)), bigger = p && props(s, (x) => x.units === 1 && isHome(x) && !x.occupied && !x.works && x.area > p.area + 10); return bigger?.length ? { propertyId: p.id, name: p.tenant.name, to: pick(s, bigger).id } : null; },
    text: (s, c) => `${c.name} wird im Herbst zu dritt sein und fragt, ob die größere Wohnung ${s.properties[c.to].address} noch frei ist. Am liebsten ohne neuen Papierkram.`,
    choices: [
      { label: 'Umzug ermöglichen', detail: () => 'verlässlicher Mieter zieht um, die alte Wohnung wird frei', need: (s, c) => { const b = s.properties[c.to]; return b.owner !== 'player' || b.occupied || b.works ? 'Die größere Wohnung ist nicht mehr frei' : null; }, run(s, c) { const a = P(s, c), b = s.properties[c.to]; Object.assign(b, { tenant: { ...a.tenant, since: s.month, until: s.month + 60, mood: 85, stay: 1.7 }, occupied: 1, rent: +(rentCeiling(s, b) * 0.97).toFixed(2), mood: 85, applicants: [], advertised: false, sale: null }); leave(s, a, 1, 'Umzug im eigenen Haus'); rep(s, 3); return 'Zwei Freunde, ein Lieferwagen, vier Stunden. Zur Geburt bekommst du ein Foto und eine Einladung.'; } },
      { label: 'Regulär bewerben lassen', run(s, c) { mood(P(s, c), -8); return '„Klar“, sagt die Stimme. Man hört, dass gerade etwas nicht klar ist.'; } },
    ],
  },
];

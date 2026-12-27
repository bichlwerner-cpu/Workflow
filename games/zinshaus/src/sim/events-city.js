/** Ereignisse aus Rathaus, Ämtern und Stadtleben. Aufbau siehe events.js, Werkzeug siehe events-kit.js. */
import { pick } from './rng.js';
import { monthlyRent, rentCeiling } from './property.js';
import { eur } from './format.js';
import { addNews } from './news.js';
import { DISTRICTS, PROJECTS } from './constants.js';
import { props, one, P, whole, isHome, isOld, where, Where, isMonth, bill, firm, small, pay, gain, canPay, rep, credit, mood, cond, later, luck, odds, legal, legalHint } from './events-kit.js';

/** Hinderungsgrund, wenn ein Lokal inzwischen vermietet ist oder umgebaut wird. */
const letAlready = (s, c) => (P(s, c).occupied || P(s, c).works ? 'Das Lokal ist nicht mehr frei' : null);
const LISTS = ['Bürgerliste Marienbruck', 'Grün am Fluss', 'Soziale Stadt Marienbruck'];
/** Leer stehende Wohneinheiten im Bestand. */
const empties = (s) => props(s, (p) => isHome(p) && !p.works && !p.sale).reduce((a, p) => a + p.units - p.occupied, 0);

export const CITY_EVENTS = [
  {
    id: 'subway-tip', title: 'Ein Tipp aus dem Rathaus', category: 'city', weight: 1.6, cooldown: 34, minLevel: 2,
    when(s) { const x = s.market.projects.filter((p) => p.stage === 'idle' && p.start - s.month < 16 && p.start > s.month); return x.length ? { project: pick(s, x).id, cost: small(s, 180) } : null; },
    text: () => 'Beim Heurigen setzt sich ein Beamter an deinen Tisch, bestellt nichts und seufzt. Er weiß, was bald im Gemeinderat landet. Sein Glas ist leer.',
    choices: [
      { label: 'Eine Runde zahlen', detail: (s, c) => `${eur(c.cost)}, dann redet er`, run(s, c) { pay(s, c.cost); const def = PROJECTS[c.project]; return `„Schau dich ${DISTRICTS[def.district].in} genauer um.“ Er dreht das Glas. „${def.boost > 0 ? 'Mehr sag ich nicht.' : 'Aber kauf dort nichts.'}“`; } },
      { label: 'Zuprosten und gehen', run() { return 'Manche Dinge will man gar nicht wissen. Zu Hause willst du es dann doch.'; } },
    ],
  },
  {
    id: 'yard-parking', title: 'Kurzparkzone ab Montag', category: 'city', weight: 1.4, cooldown: 60, silence: 'lapse',
    when(s) { const p = one(s, (x) => whole(x) && x.district !== 'altstadt' && x.footprint > 180); return p && { propertyId: p.id, year: bill(s, p, 1200, 1.1), cost: bill(s, p, 1800, 1) }; },
    text: (s, c) => `Die Stadt weitet das Parkpickerl aus, und zwar genau bis vor das Haus ${P(s, c).address}. Dein Hof hat plötzlich, was alle suchen: neun Quadratmeter Asphalt pro Auto.`,
    choices: [
      { label: 'Stellplätze an Fremde vermieten', detail: (s, c) => `bringt ${eur(c.year)}`, run(s, c) { gain(s, c.year, c.propertyId); mood(P(s, c), -7); return 'Ein SUV steht jetzt so knapp am Kinderwagenraum, dass man ihn umarmen muss.'; } },
      { label: 'Zuerst die Hausbewohner', detail: (s, c) => `bringt ${eur(c.year * 0.4)} und gute Laune`, run(s, c) { gain(s, c.year * 0.4, c.propertyId); mood(P(s, c), 5); return 'Verlost beim Hoffest. Den besten Platz gewinnt jemand ohne Führerschein.'; } },
      { label: 'Radgarage bauen', detail: (s, c) => `${eur(c.cost)}, gut für den Ruf`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); rep(s, 3); return 'Vierzig Räder, eine Pumpe, ein Schloss, das alle können. Die Stadt nennt es Pilotprojekt.'; } },
    ],
  },
  {
    id: 'heritage-listing', title: 'Besuch mit Lupe', category: 'city', weight: 1.6, cooldown: 60,
    when(s) { const p = one(s, (x) => isOld(x) && whole(x) && !x.protected && !x.works); return p && { propertyId: p.id, grant: bill(s, p, 7000, 24) }; },
    text: (s, c) => `Das Denkmalamt findet das Haus ${P(s, c).address} „in seiner Schlichtheit bemerkenswert“ und möchte es unter Schutz stellen. Es gäbe eine Förderung. Es gäbe dann auch nie wieder Kunststofffenster.`,
    choices: [
      { label: 'Schutz annehmen', detail: (s, c) => `${eur(c.grant)} Förderung, keine Dämmung und kein Solardach mehr`, run(s, c) { const p = P(s, c); gain(s, c.grant, c.propertyId); p.protected = true; cond(p, 3); rep(s, 5); return 'Eine Plakette neben der Tür. Zwei Studierende zeichnen das Stiegenhaus und essen dort zu Mittag.'; } },
      { label: 'Einspruch', detail: (s) => legalHint(s, 0.45), run(s, c) { if (luck(s, legal(s, 0.45))) return 'Das Amt räumt ein, es könnte auch das Nebenhaus gemeint haben.'; P(s, c).protected = true; rep(s, -3); return 'Abgewiesen. Geschützt ist es jetzt trotzdem, nur ohne Förderung.'; } },
    ],
  },
  {
    id: 'permit-shed', title: 'Der Zubau von 1974', category: 'city', weight: 1.7, cooldown: 44,
    when(s) { const p = one(s, (x) => x.year < 1974 && (whole(x) || x.type === 'house') && !x.works); return p && { propertyId: p.id, cost: bill(s, p, 3200, 6) }; },
    text: (s, c) => `Die Baupolizei hat ein Luftbild angeschaut. ${Where(P(s, c))} steht hinten etwas, das in keinem Plan steht. Der Beamte nennt es „Zubau“, die Mieter nennen es „die Kuchl“.`,
    choices: [
      { label: 'Nachträglich einreichen', detail: (s, c) => `${eur(c.cost)}, Pläne und Stempel`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); cond(P(s, c), 2); return 'Vierzehn Monate Verfahren, dann ein Bescheid. Die Kuchl ist jetzt amtlich.'; } },
      { label: 'Abreißen', detail: (s, c) => `${eur(c.cost * 0.4)}, die Mieter kochen`, run(s, c) { pay(s, c.cost * 0.4, c.propertyId); mood(P(s, c), -12); return 'Ein Vormittag, ein Container. Hinter dem Verputz findet sich eine Zeitung von 1974: „Baupolizei greift durch“.'; } },
      { label: '„Das war schon immer so“', detail: (s) => legalHint(s, 0.4), run(s, c) { if (luck(s, legal(s, 0.4))) return 'Es gibt dafür sogar einen Fachbegriff: vermuteter Konsens. Der Beamte klappt die Mappe zu.'; pay(s, c.cost * 1.7, c.propertyId); rep(s, -2); return `War es nicht. Strafe und Einreichung: ${eur(c.cost * 1.7)}.`; } },
    ],
  },
  {
    id: 'council-vacancy', title: 'Leerstandsabgabe', category: 'city', weight: 2, cooldown: 26, minLevel: 2,
    when(s) { const n = empties(s); return n >= 2 ? { n, cost: Math.round(n * small(s, 950) / 100) * 100 } : null; },
    text: (s, c) => `Die Stadt zählt leere Wohnungen und kommt bei dir auf ${c.n}. Eine Beamtin hat geläutet, geschaut, ob Vorhänge hängen, und einen Kübel Farbe gezählt, der seit Mai dort steht.`,
    choices: [
      { label: 'Zahlen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost); return 'Zahlschein, Verwendungszweck „Nichts“. Die Buchhaltung fragt zweimal nach.'; } },
      { label: 'Der Stadt zur Vermietung geben', detail: () => 'alle freien Einheiten in deinen Häusern und bis zu vier einzelne Wohnungen, sofort, zu günstiger Miete', run(s) {
        let n = 0;
        for (const p of props(s, (x) => isHome(x) && !x.works && !x.sale && x.occupied < x.units)) { const add = p.units - p.occupied, fresh = rentCeiling(s, p) * 0.78; if (p.units === 1) continue; p.rent = +((p.rent * p.occupied + fresh * add) / p.units).toFixed(2); p.occupied = p.units; p.dontRenew = false; n += add; }
        for (const p of props(s, (x) => x.units === 1 && isHome(x) && !x.works && !x.sale && !x.occupied).slice(0, 4)) { Object.assign(p, { occupied: 1, rent: +(rentCeiling(s, p) * 0.78).toFixed(2), applicants: [], advertised: false, tenant: { name: 'Wohnservice der Stadt', trait: 'quiet', job: 'Untermieter wechseln', reliability: 1, mood: 70, arrears: 0, since: s.month, until: s.month + 36, wear: 1.1, stay: 1.5, portrait: 4711 } }); n++; }
        rep(s, 6); return `${n === 1 ? 'Eine Wohnung geht' : `${n} Wohnungen gehen`} an das Wohnservice der Stadt. Die Miete ist klein, kommt aber vom Amt, also immer.`;
      } },
      { label: '„Da wird gerade saniert“', detail: () => odds(0.5), run(s, c) { if (luck(s, 0.5)) return 'Der Farbkübel überzeugt sie. Du stellst zur Sicherheit einen zweiten dazu.'; pay(s, c.cost * 1.8); rep(s, -4); return 'Sie kommt im September noch einmal. Der Kübel steht noch da. Abgabe samt Zuschlag.'; } },
    ],
  },
  {
    id: 'neighbour-culture', title: 'Verein sucht vier Wände', category: 'city', weight: 1.8, cooldown: 40,
    when(s) { const free = props(s, (x) => ['shop', 'hall', 'office'].includes(x.type) && x.occupied < x.units && !x.works), l = free.length ? free : Object.values(s.properties).filter((x) => x.owner === 'player' && x.type === 'plot' && !x.construction); if (!l.length) return null; const p = pick(s, l); return { propertyId: p.id, rent: small(s, 1500 + Math.min(p.area, 400) * 6) }; },
    text: (s, c) => `Der Kulturverein „Zwischengeschoß“ hat gesehen, dass ${where(P(s, c))} nichts los ist. Er hätte ab sofort Theater, Repair-Café und einen Chor für Leute, die nicht singen können.`,
    choices: [
      { label: 'Gratis, für ein halbes Jahr', detail: () => 'Ruf steigt, der Bezirk wird bekannter', run(s, c) { rep(s, 7); s.market.districts[P(s, c).district].demand *= 1.03; addNews(s, ['„Zwischengeschoß“ hat endlich Räume', `Der Verein zieht in ein leeres Objekt von ${s.player.companyName}. Der Chor probt schon und bittet um Nachsicht.`, 'up'], P(s, c).district); return 'Zur Eröffnung kommen dreihundert Leute und ein Toaster, der repariert werden will.'; } },
      { label: 'Kleine Miete', detail: (s, c) => `bringt ${eur(c.rent)}`, run(s, c) { gain(s, c.rent, c.propertyId); rep(s, 2); return 'Sie zahlen in Münzen, aus der Bar. Immer der richtige Betrag.'; } },
      { label: 'Absagen', run(s) { rep(s, -1); return 'Der Chor singt dir trotzdem etwas vor. Vor dem Büro. Um acht.'; } },
    ],
  },
  {
    id: 'election-donation', title: 'Drei Listen, ein Kuvert', category: 'city', weight: 1.7, cooldown: 58, minLevel: 3,
    when: (s) => ({ list: pick(s, LISTS), cost: firm(s, 0.008, 4000, 60_000), project: s.market.projects.find((p) => ['rumor', 'idle'].includes(p.stage) && p.start - s.month < 24 && PROJECTS[p.id].boost > 0)?.id ?? null }),
    text: (s, c) => `In drei Monaten ist Gemeinderatswahl. Die Liste „${c.list}“ lädt dich zu einem Frühstück mit sehr kleinen Semmeln. ${c.project ? `Man sei übrigens sehr für das Projekt „${PROJECTS[c.project].name}“.` : 'Man sei übrigens sehr für die Wirtschaft.'}`,
    choices: [
      { label: 'Spenden, offiziell und mit Beleg', detail: (s, c) => `${eur(c.cost)}, steht dann auch in der Liste`, need: canPay(), run(s, c) { pay(s, c.cost); const pr = s.market.projects.find((p) => p.id === c.project); if (pr) pr.support += 0.12; rep(s, -1); return pr ? 'Ein Handschlag, ein Foto, ein Beleg. Das Projekt hat ein paar Freunde mehr.' : 'Ein Handschlag, ein Foto, ein Beleg. Die Semmeln darfst du mitnehmen.'; } },
      { label: 'Spenden, aber lieber leise', detail: (s, c) => `${eur(c.cost)}, wirkt stärker und kann auffliegen`, need: canPay(), run(s, c) { pay(s, c.cost); const pr = s.market.projects.find((p) => p.id === c.project); if (pr) pr.support += 0.25; if (luck(s, 0.45)) later(s, 5, 12, 'election-scandal', { cost: c.cost, list: c.list }); return 'Der Betrag geht an einen Verein zur Förderung der Blasmusik. Er hat keine Instrumente.'; } },
      { label: 'Nur Kaffee trinken', run() { return 'Der Kaffee ist gut. Das Gespräch endet, als du „Compliance“ sagst.'; } },
    ],
  },
  {
    id: 'election-scandal', title: 'Blasmusik ohne Instrumente', category: 'city', weight: 0, when: (s, c) => c,
    text: (s, c) => `Der Marienbrucker Bote hat den Blasmusikverein gefunden. Er teilt sich die Adresse mit der Liste „${c.list}“ und hat einen einzigen Gönner. Die Redakteurin möchte bis 18 Uhr wissen, wie man deinen Namen schreibt.`,
    choices: [
      { label: 'Alles offenlegen', detail: () => 'kostet Ruf, dann ist es vorbei', run(s) { rep(s, -7); credit(s, -3); return 'Zwei Tage Titelseite, dann entläuft im Zoo ein Känguru. Danke, Känguru.'; } },
      { label: 'Dem Verein Instrumente kaufen, schnell', detail: (s, c) => `${eur(c.cost * 0.6)}, ${odds(0.55)}`, need: canPay('cost', 0.6), run(s, c) { pay(s, c.cost * 0.6); if (luck(s, 0.55)) { rep(s, 3); return 'Bis 17 Uhr 30 stehen vierzig Kinder mit Tuben im Hof. Die Geschichte heißt jetzt „Gönner lässt Jugend blasen“.'; } rep(s, -12); credit(s, -5); return 'Die Lieferung ist auf dem Foto. Mit Datum.'; } },
      { label: 'Kein Kommentar', detail: () => odds(0.4), run(s) { if (luck(s, 0.4)) { rep(s, -2); return 'Der Artikel erscheint auf Seite sieben, neben den Mondphasen.'; } rep(s, -14); credit(s, -6); return '„Kein Kommentar“ steht fett über deinem Foto. Es ist kein gutes Foto.'; } },
    ],
  },
  {
    id: 'advent-market', title: 'Punsch in der Einfahrt', category: 'city', weight: 3, cooldown: 22,
    when(s) { if (!isMonth(s, 9, 10)) return null; const p = one(s, (x) => ['altstadt', 'josefigrund'].includes(x.district) && whole(x)); return p && { propertyId: p.id, sum: small(s, 2800) }; },
    text: (s, c) => `Der Christkindlmarkt wächst heuer bis in deine Gasse. Die Marktleitung hätte gern die Einfahrt von ${P(s, c).address} für zwei Hütten: Punsch und handgezogene Kerzen. Fünf Wochen, täglich bis zehn.`,
    choices: [
      { label: 'Vermieten', detail: (s, c) => `bringt ${eur(c.sum)}`, run(s, c) { gain(s, c.sum, c.propertyId); mood(P(s, c), -8); return 'Am dritten Adventsonntag kennt das ganze Haus alle Strophen. Auch die, die es nicht gibt.'; } },
      { label: 'Eigener Stand für den guten Zweck', detail: (s) => `${eur(small(s, 600))}, Ruf steigt`, run(s, c) { pay(s, small(s, 600), c.propertyId); rep(s, 6); mood(P(s, c), 4); return 'Die Hausgemeinschaft schenkt aus, der Erlös geht ans Frauenhaus. Zimt findet man bis März im Lift.'; } },
      { label: 'Einfahrt bleibt Einfahrt', run() { return 'Es ist ruhig. Du hörst von fern einen Kinderchor und bereust fast nichts.'; } },
    ],
  },
  {
    id: 'film-crew', title: 'Klappe, Stiegenhaus, die erste', category: 'city', weight: 1.5, cooldown: 44,
    when(s) { const p = one(s, (x) => (isOld(x) && whole(x)) || x.type === 'house'); return p && { propertyId: p.id, sum: bill(s, p, 4500, 3) }; },
    text: (s, c) => `Eine Produktion dreht die Krimiserie „Kren ermittelt“ und braucht zwei Wochen lang ein Stiegenhaus mit Vergangenheit. Der Location-Scout streichelt das Geländer von ${P(s, c).address}.`,
    choices: [
      { label: 'Zusagen', detail: (s, c) => `bringt ${eur(c.sum)}`, run(s, c) { gain(s, c.sum, c.propertyId); mood(P(s, c), -8); if (luck(s, 0.6)) later(s, 9, 16, 'film-fans', { propertyId: c.propertyId }); return 'Im ersten Stock wird dreimal am Tag jemand ermordet. Das Catering ist hervorragend.'; } },
      { label: 'Doppelte Gage verlangen', detail: () => odds(0.45), run(s, c) { if (luck(s, 0.45)) { gain(s, c.sum * 2, c.propertyId); mood(P(s, c), -8); later(s, 9, 16, 'film-fans', { propertyId: c.propertyId }); return 'Der Scout telefoniert, wird blass, nickt. Das Geländer war es wert.'; } return 'Sie drehen im Nebenhaus. Dort gibt es jetzt auch gutes Catering.'; } },
      { label: 'Gage an die Mieter verteilen', detail: () => 'das Haus freut sich, du bekommst nichts', run(s, c) { mood(P(s, c), 12); rep(s, 3); if (luck(s, 0.5)) later(s, 9, 16, 'film-fans', { propertyId: c.propertyId }); return 'Jede Partei bekommt einen Umschlag. Herr Demir spielt eine Leiche und wird gelobt.'; } },
    ],
  },
  {
    id: 'film-fans', title: 'Krimi-Touristen', category: 'city', weight: 0, when: (s, c) => (P(s, c).occupied ? c : null),
    text: (s, c) => `„Kren ermittelt“ ist ein Erfolg. Seither stehen täglich Leute ${where(P(s, c))} und suchen den Blutfleck. Die Mieter haben einen gemalt, damit Ruhe ist. Es ist keine Ruhe.`,
    choices: [
      { label: 'Führungen anbieten', detail: (s, c) => `bringt ${eur(bill(s, P(s, c), 3800, 1.5))}, das Haus stöhnt`, run(s, c) { gain(s, bill(s, P(s, c), 3800, 1.5), c.propertyId); mood(P(s, c), -9); rep(s, 2); return 'Samstags um elf und um drei. Der Blutfleck wird jede Woche nachgezogen.'; } },
      { label: 'Schild: „Hier wurde niemand ermordet“', detail: (s) => `${eur(small(s, 90))}, ${odds(0.6)}`, run(s, c) { pay(s, small(s, 90), c.propertyId); if (luck(s, 0.6)) { mood(P(s, c), 6); return 'Es wirkt. Nur das Schild wird jetzt fotografiert.'; } mood(P(s, c), -5); return 'Das Schild wird gestohlen. Zweimal. Es ist im Internet zweihundert Euro wert.'; } },
    ],
  },
  {
    id: 'town-daycare', title: 'Zwanzig Paar Hausschuhe', category: 'city', weight: 1.6, cooldown: 54,
    when(s) { const p = one(s, (x) => x.type === 'shop' && !x.occupied && !x.works && x.area > 60); return p && { propertyId: p.id, rent: rentCeiling(s, p) * 0.88 }; },
    text: (s, c) => `Die Stadt sucht Räume für eine Kindergruppe und hat ${where(P(s, c))} durchs Fenster geschaut. Geboten wird ein Vertrag auf zehn Jahre, etwas unter Markt, unterschrieben von jemandem mit Pragmatisierung.`,
    choices: [
      { label: 'Zehn Jahre Kindergarten', detail: () => 'sichere Miete, leicht unter Markt', need: letAlready, run(s, c) { Object.assign(P(s, c), { occupied: 1, rent: +c.rent.toFixed(2), applicants: [], advertised: false, sale: null, tenant: { name: 'Städtische Kindergruppe', trait: 'doctor', job: 'zwanzig Kinder', reliability: 1, mood: 80, arrears: 0, since: s.month, until: s.month + 120, wear: 1.4, stay: 3, portrait: 1204 } }); s.player.stats.leases++; rep(s, 6); return 'Am ersten Tag klebt in der Auslage ein Regenbogen. Er bleibt bis zur Schulreife.'; } },
      { label: 'Marktmiete verlangen', detail: () => odds(0.4), need: letAlready, run(s, c) { if (!luck(s, 0.4)) { rep(s, -2); return 'Die Stadt findet etwas in der Nebengasse. Dort hängt jetzt der Regenbogen.'; } Object.assign(P(s, c), { occupied: 1, rent: +(c.rent / 0.88).toFixed(2), applicants: [], advertised: false, sale: null, tenant: { name: 'Städtische Kindergruppe', trait: 'doctor', job: 'zwanzig Kinder', reliability: 1, mood: 70, arrears: 0, since: s.month, until: s.month + 60, wear: 1.4, stay: 2, portrait: 1204 } }); s.player.stats.leases++; return 'Der Referent holt sich eine Genehmigung für die Genehmigung. Dann unterschreibt er, fünf Jahre.'; } },
      { label: 'Lieber kein Kinderlärm', run(s) { rep(s, -2); return 'Rechtlich gilt Kinderlärm nicht als Lärm. Das sagt dir ungefragt jeder, dem du davon erzählst.'; } },
    ],
  },
  {
    id: 'tram-works', title: 'Schienentausch, sechs Monate', category: 'city', weight: 1.8, cooldown: 40,
    when(s) { const p = one(s, (x) => x.occupied && ['altstadt', 'josefigrund', 'bahnhof', 'donaulaende'].includes(x.district)); return p && { propertyId: p.id, sum: Math.round(monthlyRent(s, p) * 1.4 / 100) * 100 + 300 }; },
    text: (s, c) => `Vor ${P(s, c).address} reißt man die Straßenbahnschienen heraus. Der Presslufthammer beginnt um 6 Uhr 55, weil 7 Uhr „zu knapp“ wäre.`,
    choices: [
      { label: 'Entschädigung verlangen', detail: (s, c) => `um ${eur(c.sum)}, ${legalHint(s, 0.5)}`, run(s, c) { if (luck(s, legal(s, 0.5))) { gain(s, c.sum, c.propertyId); return 'Formular 14b, drei Ausfertigungen, tatsächlich Geld.'; } mood(P(s, c), -5); return 'Abgelehnt. Begründung: „Es handelt sich um Lärm im öffentlichen Interesse.“'; } },
      { label: 'Mietern einen Teil nachlassen', detail: (s, c) => `${eur(c.sum * 0.5)}, sie merken es sich`, run(s, c) { pay(s, c.sum * 0.5, c.propertyId); mood(P(s, c), 10); rep(s, 2); return 'Dazu eine Packung Ohrstöpsel pro Nase. Jemand trägt sie als Ohrringe.'; } },
      { label: 'Durchhalten', run(s, c) { mood(P(s, c), -8); return 'Nach sechs Monaten fährt die Tram. Alle wachen auf, weil es so still ist.'; } },
    ],
  },
  {
    id: 'traffic-swans', title: 'Schwanenfamilie im Innenhof', category: 'city', weight: 0.9, cooldown: 90,
    when(s) { if (!isMonth(s, 3, 4, 5)) return null; const p = one(s, (x) => whole(x) && ['donaulaende', 'altstadt'].includes(x.district)); return p && { propertyId: p.id }; },
    text: (s, c) => `Ein Schwanenpaar hat im Hof von ${P(s, c).address} gebrütet, neben den Mistkübeln. Der Weg zur Donau ist vierhundert Meter lang und führt über den Ring. Die Müllabfuhr weigert sich.`,
    choices: [
      { label: 'Geleitzug organisieren', detail: (s) => eur(small(s, 200)), run(s, c) { pay(s, small(s, 200), c.propertyId); rep(s, 5); mood(P(s, c), 6); addNews(s, ['Sechs graue Küken legen Ring lahm', 'Vorne die Polizei, hinten die Hausgemeinschaft, dazwischen ein sehr stolzer Schwan. Die Tram hatte elf Minuten Verspätung und keine Beschwerden.', 'neutral'], P(s, c).district); return 'Ein Polizist hält den Verkehr auf und salutiert. Es ist nicht klar, wem.'; } },
      { label: 'Müllabfuhr aussetzen', detail: () => 'der Hof riecht, die Küken wachsen', run(s, c) { mood(P(s, c), -5); rep(s, 1); return 'Nach fünf Wochen gehen sie selbst. Der Schwan beißt zum Abschied einen Hausverwalter.'; } },
    ],
  },
  {
    id: 'town-honour', title: 'Eine Gasse sucht einen Namen', category: 'city', weight: 1.2, cooldown: 200, once: true, minLevel: 5,
    when: (s) => (s.player.reputation >= 45 ? { cost: firm(s, 0.004, 15_000, 120_000) } : null),
    text: (s) => `Im Kulturausschuss liegt ein Antrag: Ein namenloser Durchgang beim Bahnhof soll nach jemandem benannt werden, „der für die Stadt gebaut hat“. Auf der Liste stehen ein Komponist, eine Hebamme und ${s.player.companyName}.`,
    choices: [
      { label: 'Für die Hebamme werben', detail: () => 'dein Ruf steigt deutlich', run(s) { rep(s, 10); addNews(s, ['Durchgang heißt jetzt Rosa-Huemer-Gasse', 'Die Hebamme brachte viertausend Marienbrucker zur Welt. Der Antrag kam überraschend aus der Immobilienbranche.', 'up'], 'bahnhof'); return 'Zur Enthüllung kommen dreihundert Leute, die sie alle auf die Welt gebracht hat.'; } },
      { label: 'Einen Brunnen stiften und abwarten', detail: (s, c) => `${eur(c.cost)}, ${odds(0.55)}`, need: canPay(), run(s, c) { pay(s, c.cost); rep(s, 3); if (luck(s, 0.55)) { rep(s, 4); credit(s, 5); return 'Das Schild hängt. Es ist ein kurzer Durchgang, aber er hat jetzt deinen Namen und einen Brunnen.'; } return 'Der Komponist gewinnt. Der Brunnen plätschert in B-Dur.'; } },
      { label: 'Dankend verzichten', run(s) { rep(s, 2); return '„Bescheiden“, schreibt der Bote. Deine Mutter schneidet es aus.'; } },
    ],
  },
];

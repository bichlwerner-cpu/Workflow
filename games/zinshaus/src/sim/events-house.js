/** Ereignisse rund um Haus, Baustelle und Jahreszeit. Aufbau siehe events.js, Werkzeug siehe events-kit.js. */
import { pick, range } from './rng.js';
import { eur } from './format.js';
import { addNews } from './news.js';
import { WORKS } from './constants.js';
import { props, one, P, whole, isHome, isOld, where, Where, isMonth, bill, small, pay, gain, canPay, rep, mood, cond, defect, leave, later, luck, odds, legal, legalHint } from './events-kit.js';

const site = (s) => { const l = Object.values(s.properties).filter((p) => p.owner === 'player' && p.construction && p.construction.monthsDone < p.construction.monthsTotal - 3); return l.length ? pick(s, l) : null; };
const delay = (p, months, extra) => { p.construction.monthsTotal += months; p.construction.delayed += months; p.construction.cost += Math.round(extra); };

export const HOUSE_EVENTS = [
  {
    id: 'burst-pipe', title: 'Rohrbruch', category: 'house', weight: 3, cooldown: 16,
    when(s) { const p = one(s, (x) => x.occupied && x.condition < 75); return p && { propertyId: p.id, cost: bill(s, p, 900, 7) }; },
    text: (s, c) => `${Where(P(s, c))} kommt das Wasser dorthin, wo es nicht hingehört. Der Installateur wäre in einer Stunde da, der Cousin vom Nachbarn sofort. Der Cousin hat eigenes Klebeband.`,
    choices: [
      { label: 'Installateur rufen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 6); return 'Um vier ist alles dicht, um fünf wieder warm. Jemand hat ihm Kuchen gegeben.'; } },
      { label: 'Cousin machen lassen', detail: (s, c) => `${eur(c.cost * 0.25)}, ${odds(0.5)}`, run(s, c) { pay(s, c.cost * 0.25, c.propertyId); if (luck(s, 0.5)) return 'Der Cousin kann mehr, als man ihm zutraut. Das Klebeband hat er wieder mitgenommen.'; defect(P(s, c), 'damp', c.cost * 1.8); mood(P(s, c), -8); return 'Es tropft nicht mehr. Zumindest nicht dort, wo man hinschaut.'; } },
    ],
  },
  {
    id: 'attic-pigeons', title: 'Hausversammlung am Dachboden', category: 'house', weight: 1.6, cooldown: 30,
    when(s) { const p = one(s, (x) => whole(x) && x.floors > 1 && !x.atticArea && !x.works); return p && { propertyId: p.id, cost: bill(s, p, 1400, 1.6) }; },
    text: (s, c) => `Durch ein kaputtes Dachfenster ${where(P(s, c))} sind Tauben eingezogen, geschätzt vierzig. Eine Mieterin füttert sie und hat den meisten schon Namen gegeben.`,
    choices: [
      { label: 'Falknerin bestellen', detail: (s, c) => `${eur(c.cost)}, gründlich`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 5); cond(P(s, c), 2); return 'Ein Wüstenbussard namens Gerlinde erledigt das mit einem einzigen Blick. Danach kommt der Glaser.'; } },
      { label: 'Netz spannen, selber', detail: (s) => `${eur(small(s, 280))}, ${odds(0.55)}`, run(s, c) { pay(s, small(s, 280), c.propertyId); if (luck(s, 0.55)) { mood(P(s, c), 3); return 'Das Netz hält. Du riechst noch zwei Tage nach Dachboden.'; } cond(P(s, c), -4); return 'Jetzt sind vierzig Tauben drinnen und können nicht mehr hinaus.'; } },
      { label: 'Es sind halt auch Lebewesen', detail: () => 'kostet nichts, das Dach leidet', run(s, c) { cond(P(s, c), -4); mood(P(s, c), -3); return 'Taube Herbert bedankt sich auf seine Art, am Stiegengeländer.'; } },
    ],
  },
  {
    id: 'cellar-find', title: 'Die Wand, die im Plan fehlt', category: 'house', weight: 1.7, cooldown: 60,
    when(s) { const p = one(s, (x) => isOld(x) && (whole(x) || x.type === 'house')); return p && { propertyId: p.id, cost: small(s, 1800) }; },
    text: (s, c) => `Im Keller von ${P(s, c).address} klopft ein Elektriker an eine Mauer, und es klingt hohl. Am Plan von ${P(s, c).year} geht der Raum weiter. Jemand hat ihn irgendwann zugemauert, und zwar eilig.`,
    choices: [
      { label: 'Aufstemmen', detail: (s, c) => `${eur(c.cost)}, drin ist alles Mögliche`, need: canPay(), run(s, c) {
        pay(s, c.cost, c.propertyId);
        if (luck(s, 0.34)) { const worth = small(s, range(s, 9000, 26_000)); gain(s, worth, c.propertyId); later(s, 4, 8, 'cellar-find-heirs', { propertyId: c.propertyId, worth }); return `Eine Kiste Tafelsilber, in eine Zeitung gewickelt. Das Auktionshaus zahlt ${eur(worth)}. Eingraviert sind Initialen, die niemand im Haus kennt.`; }
        if (luck(s, 0.5)) { const wine = small(s, range(s, 2500, 6500)); gain(s, wine, c.propertyId); return `Zweihundert Flaschen Wein, die Hälfte davon Essig. Die andere Hälfte bringt ${eur(wine)}.`; }
        if (luck(s, 0.45)) { defect(P(s, c), 'damp', c.cost * 3, true); return 'Ein leerer Raum mit nassen Wänden. Deshalb war er also zu.'; }
        return 'Ein leerer Raum, ein Sessel, ein Aschenbecher. Mehr gibt der Keller nicht preis.';
      } },
      { label: 'Zuerst das Stadtmuseum fragen', detail: () => 'kostet nichts, gut für den Ruf', run(s, c) { rep(s, 4); addNews(s, ['Zugemauerter Keller geöffnet', `In einem Haus von ${s.player.companyName} fand das Stadtmuseum Alltagsdinge aus drei Generationen. Der Sessel kommt in die Dauerausstellung.`, 'neutral'], P(s, c).district); return 'Zwei Historikerinnen räumen drei Wochen lang mit Pinseln aus. In der Zeitung steht dein Firmenname, richtig geschrieben.'; } },
      { label: 'Wand lassen, Elektriker weiter', run() { return 'Der Elektriker schaut enttäuscht. Du schläfst in der Nacht schlecht.'; } },
    ],
  },
  {
    id: 'cellar-find-heirs', title: 'Die Initialen melden sich', category: 'house', weight: 0,
    when: (s, c) => c,
    text: (s, c) => `Eine Frau aus Linz hat das Silber aus deinem Keller im Auktionskatalog erkannt: Es gehörte ihrer Urgroßmutter, die ${where(P(s, c))} gewohnt hat. Sie hat Fotos, eine Rechnung und einen sehr ruhigen Ton.`,
    choices: [
      { label: 'Erlös überweisen', detail: (s, c) => `${eur(c.worth)}, dein Ruf steigt`, need: canPay('worth'), run(s, c) { pay(s, c.worth, c.propertyId); rep(s, 8); return 'Sie schickt eine Karte, ein Foto der Urgroßmutter und eine Linzer Torte. Der Bote bringt eine halbe Seite.'; } },
      { label: 'Die Hälfte anbieten', detail: (s, c) => eur(c.worth / 2), run(s, c) { pay(s, c.worth / 2, c.propertyId); rep(s, 2); return 'Sie nimmt an. Ihr gebt euch die Hand, wie Leute, die sich nie wieder sehen.'; } },
      { label: 'Auf Fundrecht bestehen', detail: (s) => legalHint(s, 0.5), run(s, c) { if (luck(s, legal(s, 0.5))) { rep(s, -4); return 'Rechtlich gehört es dir. Beim Bäcker wirst du trotzdem zuletzt bedient.'; } pay(s, c.worth * 1.3, c.propertyId); rep(s, -6); return 'Das Gericht sieht das Haus, die Fotos und dich an. Du zahlst alles samt Kosten.'; } },
    ],
  },
  {
    id: 'mural-night', title: 'Über Nacht ein Wal', category: 'house', weight: 1.5, cooldown: 48,
    when(s) { const p = one(s, (x) => whole(x) && !x.works && ['bahnhof', 'josefigrund', 'suedfeld', 'donaulaende'].includes(x.district)); return p && { propertyId: p.id, cost: bill(s, p, 1500, 3) }; },
    text: (s, c) => `Die Feuermauer von ${P(s, c).address} trägt seit heute früh einen blauen Wal, vier Stockwerke hoch. Unterschrieben hat niemand. Unten stehen schon Leute und fotografieren.`,
    choices: [
      { label: 'Der Wal bleibt', detail: () => 'mal sehen, wer das war', run(s, c) { mood(P(s, c), 5); rep(s, 1); later(s, 8, 15, 'mural-fame', { propertyId: c.propertyId }); return 'Die Kinder im Haus nennen ihn Kurt.'; } },
      { label: 'Übermalen lassen', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); P(s, c).visualFresh = 1; cond(P(s, c), 2); mood(P(s, c), -5); return 'Die Mauer ist wieder grau, ordentlich und ein bisschen beleidigt.'; } },
      { label: 'Anzeige gegen unbekannt', run(s, c) { mood(P(s, c), -3); return 'Der Polizist notiert „ein Wal, blau“. Er fragt zweimal nach.'; } },
    ],
  },
  {
    id: 'mural-fame', title: 'Kurt wird berühmt', category: 'house', weight: 0,
    when: (s, c) => (P(s, c).works ? null : { ...c, bid: bill(s, P(s, c), 12_000, 8), fame: luck(s, 0.75) }),
    text: (s, c) => (c.fame ? `Der Wal ${where(P(s, c))} stammt von der Straßenkünstlerin Orka, seit gestern in drei Museen. Eine Sammlerin aus Zürich möchte die Mauer. Nicht das Haus, nur die Mauer.` : `Der Wal ${where(P(s, c))} blättert ab. Aus der Nähe sieht er jetzt aus wie eine Wasserleiche, und der Bezirk fragt, ob du etwas dagegen tun willst.`),
    choices: [
      { label: (s, c) => (c.fame ? 'Mauer abnehmen lassen und verkaufen' : 'Neu verputzen'), detail: (s, c) => (c.fame ? `bringt ${eur(c.bid)}, das Haus wird es dir übel nehmen` : eur(c.bid * 0.4)), need: (s, c) => (!c.fame && s.player.cash < c.bid * 0.4 ? 'Dafür fehlt dir das Geld' : null), run(s, c) { if (!c.fame) { pay(s, c.bid * 0.4, c.propertyId); cond(P(s, c), 4); P(s, c).visualFresh = 1; return 'Frischer Putz. Zwei Kinder legen Blumen hin.'; } gain(s, c.bid, c.propertyId); mood(P(s, c), -14); rep(s, -3); return 'Kurt verlässt die Stadt auf einem Tieflader. An der Haltestelle winken Menschen.'; } },
      { label: (s, c) => (c.fame ? 'Der Wal gehört der Stadt' : 'Restaurieren lassen'), detail: (s, c) => (c.fame ? (P(s, c).regulated ? 'dein Ruf steigt' : 'Ruf und Mieten steigen') : `${eur(c.bid * 0.55)}, gut für den Ruf`), need: (s, c) => (!c.fame && s.player.cash < c.bid * 0.55 ? 'Dafür fehlt dir das Geld' : null), run(s, c) { const p = P(s, c); mood(p, 10); if (!c.fame) { pay(s, c.bid * 0.55, c.propertyId); rep(s, 5); return 'Drei Kunststudierende hängen eine Woche am Seil. Kurt schwimmt wieder.'; } rep(s, 7); p.rent = +(p.rent * (p.regulated ? 1 : 1.03)).toFixed(2); addNews(s, ['Wal bleibt in Marienbruck', `${s.player.companyName} lehnt ein Angebot aus der Schweiz ab. Seither hält die Stadtführung dort zwanzig Minuten.`, 'up'], p.district); return 'Die Stadtführung bleibt jetzt vor deinem Haus stehen. Der Würstelstand gegenüber auch.'; } },
      { label: 'Nichts tun', run(s, c) { if (!c.fame) mood(P(s, c), -6); return c.fame ? 'Die Sammlerin kauft stattdessen eine Garage in Graz.' : 'Kurt wird langsam grau. Wie alle hier.'; } },
    ],
  },
  {
    id: 'lift-stuck', title: 'Zwischen zwei und drei', category: 'house', weight: 1.7, cooldown: 26,
    when(s) { const p = one(s, (x) => whole(x) && x.features.lift && x.occupied && x.year < 2015); return p && { propertyId: p.id, cost: bill(s, p, 1100, 0.6), modern: bill(s, p, 14_000, 4) }; },
    text: (s, c) => `Der Lift ${where(P(s, c))} steckt. Drinnen: ein Brautpaar, ein Akkordeonspieler und eine dreistöckige Torte. Sie sind seit vierzig Minuten sehr höflich.`,
    choices: [
      { label: 'Notdienst', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 3); return 'Nach einer Stunde sind alle draußen. Die Torte hat es besser überstanden als der Akkordeonspieler.'; } },
      { label: 'Lift gleich modernisieren', detail: (s, c) => `${eur(c.modern)}, Ruhe für Jahre`, need: canPay('modern'), run(s, c) { pay(s, c.modern, c.propertyId); cond(P(s, c), 5); mood(P(s, c), 12); return 'Der neue Lift spricht. Niemand hat ihn darum gebeten, aber er fährt.'; } },
      { label: 'Mit der Brechstange', detail: () => `gratis, ${odds(0.6)}`, run(s, c) { if (luck(s, 0.6)) { mood(P(s, c), 5); return 'Die Tür springt auf, das ganze Stiegenhaus applaudiert. Du wirst zur Hochzeit eingeladen.'; } pay(s, c.cost * 3, c.propertyId); mood(P(s, c), -6); return `Die Tür springt auf und dann ganz heraus. Reparatur: ${eur(c.cost * 3)}.`; } },
    ],
  },
  {
    id: 'garden-bees', title: 'Achtzigtausend neue Mieterinnen', category: 'house', weight: 1.3, cooldown: 48,
    when(s) { const p = one(s, (x) => whole(x) && !x.features.solar && !x.works && x.style !== 'slab'); return p && { propertyId: p.id, rent: small(s, 900) }; },
    text: (s, c) => `Leyla Nagy, Stadtimkerin, möchte zwei Bienenstöcke aufs Dach von ${P(s, c).address} stellen. Sie zahlt in Honig. Auf Nachfrage zahlt sie auch in Euro.`,
    choices: [
      { label: 'Honig ist auch eine Währung', detail: () => `gut fürs Hausklima, ${odds(0.85)}`, run(s, c) { rep(s, 3); if (luck(s, 0.85)) { mood(P(s, c), 7); return 'Im Juli steht vor jeder Tür ein Glas. „Hausmarke“, steht drauf.'; } mood(P(s, c), -7); return 'Der erste Schwarm nimmt den Kinderwagenraum. Die Imkerin holt ihn mit einem Karton und viel Ruhe.'; } },
      { label: 'Dachmiete verlangen', detail: (s, c) => `bringt ${eur(c.rent)}`, run(s, c) { gain(s, c.rent, c.propertyId); return 'Sie überweist pünktlich. Honig gibt es keinen.'; } },
      { label: 'Lieber nicht', run() { return 'Sie stellt die Stöcke bei der Feuerwehr auf. Die freut sich.'; } },
    ],
  },
  {
    id: 'crack-house', title: 'Ein Riss mit Datum', category: 'house', weight: 2, cooldown: 36, silence: 1,
    when(s) { const p = one(s, (x) => x.floors > 1 && x.condition < 80 && !x.works); return p && { propertyId: p.id, cost: small(s, 1600 + Math.min(p.area, 2000)), fix: bill(s, p, 5000, 14) }; },
    text: (s, c) => `${Where(P(s, c))} zieht sich ein Riss durch den Putz. Jemand hat mit Bleistift „1987“ danebengeschrieben und ein Stück weiter oben „heuer“.`,
    choices: [
      { label: 'Statikerin holen', detail: (s, c) => `${eur(c.cost)}, dann weiß man es`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); if (luck(s, 0.66)) { mood(P(s, c), 4); return 'Dipl.-Ing. Brandauer legt die Hand an die Mauer wie eine Ärztin. Nur Putz. Das Haus steht länger als ihr beide.'; } defect(P(s, c), 'beams', c.fix * 0.6, true); return 'Nicht nur Putz: Eine Decke arbeitet. Immerhin früh erkannt, das macht es deutlich billiger.'; } },
      { label: 'Gipsmarke setzen und warten', detail: () => 'fast gratis, reißt sie, wird es teuer', run(s, c) { if (luck(s, 0.45)) later(s, 7, 14, 'crack-house-worse', { propertyId: c.propertyId, fix: c.fix }); return 'Die Gipsmarke trägt das heutige Datum. Jetzt gibt es drei.'; } },
      { label: 'Gleich verpressen lassen', detail: (s, c) => `${eur(c.fix)}, erledigt`, need: canPay('fix'), run(s, c) { pay(s, c.fix, c.propertyId); cond(P(s, c), 5); return 'Harz hinein, Putz drüber. Das Jahr 1987 ist jetzt auch verspachtelt.'; } },
    ],
  },
  {
    id: 'crack-house-worse', title: 'Die Gipsmarke ist gerissen', category: 'house', weight: 0,
    when: (s, c) => (P(s, c).works ? null : c),
    text: (s, c) => `Der Riss ${where(P(s, c))} ist jetzt so breit, dass eine Mieterin ihre Post hineinsteckt. Aus Protest, sagt sie. Die Baupolizei hätte gern einen Rückruf.`,
    choices: [
      { label: 'Sofort sanieren', detail: (s, c) => eur(c.fix * 1.5), need: canPay('fix', 1.5), run(s, c) { pay(s, c.fix * 1.5, c.propertyId); cond(P(s, c), 4); return 'Stahlträger, Beton, zwei Wochen Staub. Die Post kommt wieder ins Postfach.'; } },
      { label: 'Pölzen und weiterschauen', detail: (s, c) => `${eur(c.fix * 0.25)}, der Mangel bleibt im Akt`, run(s, c) { pay(s, c.fix * 0.25, c.propertyId); defect(P(s, c), 'beams', c.fix * 1.5, true); mood(P(s, c), -14); return 'Vier Holzsteher im Stiegenhaus. Irgendwer hat Efeu daran hochgezogen.'; } },
    ],
  },
  {
    id: 'heating-network', title: 'Die Fernwärme klopft an', category: 'house', weight: 1.8, cooldown: 40,
    when(s) { const p = one(s, (x) => whole(x) && x.energy >= 2 && !x.works); return p && { propertyId: p.id, cost: bill(s, p, 4000, 52, 6000) }; },
    text: (s, c) => `Die Stadtwerke graben gerade vor dem Haus ${P(s, c).address} und würden im selben Aufwaschen den Anschluss legen. „In drei Wochen ist der Graben zu“, sagt der Vorarbeiter. „Dann reden wir in zehn Jahren wieder.“`,
    choices: [
      { label: 'Anschließen', detail: (s, c) => `${eur(c.cost)}, eine Energieklasse besser`, need: canPay(), run(s, c) { const p = P(s, c); pay(s, c.cost, c.propertyId); p.energy = Math.max(0, p.energy - 1); p.defects = p.defects.filter((d) => d.id !== 'heating'); mood(p, 6); return 'Der alte Kessel geht als Schrott um vierzig Euro weg. Die Mieter fragen, wohin mit dem Kellerabteil voller Briketts.'; } },
      { label: 'Nachbarn überreden und Rabatt holen', detail: (s, c) => `${eur(c.cost * 0.7)}, ${odds(0.4 + s.player.reputation / 250)}`, need: canPay('cost', 0.7), run(s, c) { if (!luck(s, 0.4 + s.player.reputation / 250)) return 'Vier Nachbarn, fünf Meinungen. Der Graben ist zu.'; const p = P(s, c); pay(s, c.cost * 0.7, c.propertyId); p.energy = Math.max(0, p.energy - 1); rep(s, 2); return 'Die halbe Gasse macht mit. Der Vorarbeiter ruft dich jetzt beim Vornamen.'; } },
      { label: 'Graben zuschütten lassen', run() { return 'Der Asphalt ist wieder glatt. In drei Monaten kommt das Glasfaserkabel.'; } },
    ],
  },
  {
    id: 'fire-chimney', title: 'Rauchfangkehrerin mit Notizblock', category: 'house', weight: 1.6, cooldown: 30,
    when(s) { const p = one(s, (x) => isHome(x) && x.type !== 'condo' && x.occupied && x.energy >= 3 && x.year < 1985); return p && { propertyId: p.id, cost: bill(s, p, 700, 6) }; },
    text: (s, c) => `Vesna Marić war am Dach von ${P(s, c).address}. Der Fang zieht nicht, die Thermen drücken zurück. Sie bringt angeblich Glück, aber ihr Mängelbericht hat drei Seiten.`,
    choices: [
      { label: 'Fang sanieren', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 4); return 'Neuer Edelstahlzug. Vesna Marić lässt sich an der Schulter berühren, für das Glück, aber nur einmal.'; } },
      { label: 'Stattdessen raus aus Gas', detail: () => 'Heizungstausch wird einmal 30 % billiger', need: (s, c) => (s.flags.materials ? 'Du hast noch anderes Material auf Lager' : s.month - (P(s, c).lastWorks.heating ?? -999) < WORKS.heating.again ? 'Die Heizung ist erst getauscht worden' : null), run(s, c) { s.flags.materials = { kind: 'heating', uses: 1, off: 0.3 }; mood(P(s, c), -2); return 'Sie kennt eine Firma, die im Aktionszeitraum ist. Den nächsten Heizungstausch bekommst du günstiger.'; } },
      { label: 'Bericht ablegen', detail: () => odds(0.7), run(s, c) { if (luck(s, 0.7)) return 'Der Ordner ist dick geworden. Passiert ist nichts.'; pay(s, c.cost * 2.2, c.propertyId); mood(P(s, c), -16); rep(s, -6); return `CO-Alarm um drei in der Früh. Alle wohlauf, zwei Nächte im Hotel, Fang neu: ${eur(c.cost * 2.2)}. Und ein Foto im Boten.`; } },
    ],
  },
  {
    id: 'mosaic-house', title: 'Unterm Linoleum', category: 'house', weight: 1.2, cooldown: 60,
    when(s) { const p = one(s, (x) => isOld(x) && whole(x) && !x.works); return p && { propertyId: p.id, cost: bill(s, p, 2500, 5), sale: small(s, 6500) }; },
    text: (s, c) => `Am Gang von ${P(s, c).address} löst sich das Linoleum. Darunter liegen Zementfliesen mit Sternmuster, alle Stockwerke, fast vollständig. Ein Händler für Altbaumaterial steht verdächtig schnell in der Tür.`,
    choices: [
      { label: 'Freilegen und schleifen', detail: (s, c) => `${eur(c.cost)}, das Haus gewinnt`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); cond(P(s, c), 7); mood(P(s, c), 7); return 'Es sieht aus wie im Prospekt, nur echt. Eine Mieterin zieht jetzt im Gang die Schuhe aus.'; } },
      { label: 'Dem Händler verkaufen', detail: (s, c) => `bringt ${eur(c.sale)}`, run(s, c) { gain(s, c.sale, c.propertyId); mood(P(s, c), -8); cond(P(s, c), -2); return 'Er trägt sie einzeln hinaus, wie Eier. Im Gang liegt jetzt Beton.'; } },
      { label: 'Neues Linoleum drüber', detail: (s) => eur(small(s, 900)), run(s, c) { pay(s, small(s, 900), c.propertyId); return 'Der nächste Eigentümer wird sich freuen.'; } },
    ],
  },
  // ── Baustelle ──
  {
    id: 'site-romans', title: 'Baustopp wegen Römern', category: 'house', weight: 2.6, cooldown: 40,
    when(s) { const p = site(s); return p && { propertyId: p.id, cost: Math.round(p.construction.cost * 0.02 / 1000) * 1000 }; },
    text: (s, c) => `In der Baugrube ${P(s, c).address} schaut eine Mauer heraus, die nicht im Leitungsplan steht. Der Polier meint, das sei „von früher“. Das Denkmalamt meint: zweites Jahrhundert.`,
    choices: [
      { label: 'Zwei Monate graben lassen', detail: () => 'Baustelle steht, Ruf steigt', run(s, c) { delay(P(s, c), 2, 0); rep(s, 7); addNews(s, ['Römisches Badehaus entdeckt', `Unter der Baustelle von ${s.player.companyName} lag eine Fußbodenheizung. Sie ist besser erhalten als manche aus den Siebzigern.`, 'up'], P(s, c).district); return 'Gefunden: ein Badehaus, zwölf Haarnadeln und ein Würfel, der nur Sechser wirft.'; } },
      { label: 'Glasboden im Foyer einplanen', detail: (s, c) => `${eur(c.cost)} mehr, kein Stillstand`, run(s, c) { delay(P(s, c), 0, c.cost); rep(s, 9); return 'Die Mauer bleibt sichtbar unter Glas. Die Architektin hat Tränen in den Augen, der Polier auch, aus anderen Gründen.'; } },
      { label: 'Zubetonieren, schnell', detail: () => odds(0.55), run(s, c) { if (luck(s, 0.55)) return 'Am Abend ist die Bodenplatte drauf. Der Polier redet nie wieder darüber.'; delay(P(s, c), 3, c.cost * 2); rep(s, -10); return 'Ein Lehrling hat gefilmt. Baustopp, Strafe, Pressekonferenz. Drei Monate Verzug.'; } },
    ],
  },
  {
    id: 'site-crane', title: 'Kranarm über Rosenbeet', category: 'house', weight: 2.2, cooldown: 30,
    when(s) { const p = site(s); return p && { propertyId: p.id, cost: Math.round(p.construction.cost * 0.006 / 100) * 100 }; },
    text: (s, c) => `Der Kran am Bauplatz ${P(s, c).address} schwenkt über das Grundstück von Herrn Szabó, pensionierter Lateinlehrer. Er schickt dir ein Schreiben mit vier Paragrafen und einem Zitat von Cicero.`,
    choices: [
      { label: 'Überschwenkrecht bezahlen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); return 'Er spendet das Geld der Schulbibliothek und winkt dem Kranführer jeden Morgen.'; } },
      { label: 'Zur Gleichenfeier einladen', detail: (s) => `${eur(small(s, 350))}, ${odds(0.6)}`, run(s, c) { pay(s, small(s, 350), c.propertyId); if (luck(s, 0.6)) { rep(s, 2); return 'Er hält die Rede. Auf Latein. Die Zimmerleute klatschen als Erste.'; } delay(P(s, c), 1, c.cost); return 'Er kommt nicht. Dafür kommt sein Anwalt, ein ehemaliger Schüler. Ein Monat Verzug.'; } },
      { label: 'Kran umstellen', detail: () => 'ein Monat Verzug', run(s, c) { delay(P(s, c), 1, 0); return 'Der Kran steht jetzt auf der anderen Seite. Dort wohnt eine Anwältin.'; } },
    ],
  },
  {
    id: 'scaffold-poster', title: 'Dreihundert Quadratmeter Limonade', category: 'house', weight: 2, cooldown: 30, silence: 'lapse',
    when(s) { const p = one(s, (x) => whole(x) && x.works && ['facade', 'insulation', 'full', 'attic'].includes(x.works.kind)); return p && { propertyId: p.id, sum: bill(s, p, 3500, 5) }; },
    text: (s, c) => `Ein Werbevermarkter will dein Baugerüst ${where(P(s, c))} mieten: ein Plakat über die ganze Fassade. Darauf eine Limonade, dahinter deine Mieter ohne Tageslicht.`,
    choices: [
      { label: 'Aufhängen', detail: (s, c) => `bringt ${eur(c.sum)}`, run(s, c) { gain(s, c.sum, c.propertyId); mood(P(s, c), -11); return 'Im dritten Stock ist jetzt immer Abendrot. Leicht orange, mit Kohlensäure.'; } },
      { label: 'Halbes Plakat, Fenster frei', detail: (s, c) => `bringt ${eur(c.sum * 0.45)}`, run(s, c) { gain(s, c.sum * 0.45, c.propertyId); mood(P(s, c), -2); return 'Man sieht nur den Deckel der Flasche. Das reicht der Marke offenbar.'; } },
      { label: 'Kinder das Netz bemalen lassen', detail: (s) => `${eur(small(s, 500))}, gut für den Ruf`, run(s, c) { pay(s, small(s, 500), c.propertyId); rep(s, 5); mood(P(s, c), 7); return 'Die Volksschule Josefigrund malt ein Haus auf dein Haus. Es hat mehr Fenster als das echte.'; } },
    ],
  },
  // ── Jahreszeit ──
  {
    id: 'storm', title: 'Sturm über Marienbruck', category: 'season', weight: 1.6, cooldown: 22,
    when(s) { const p = one(s, (x) => x.floors > 1 && x.type !== 'condo' && x.type !== 'shop'); return p && { propertyId: p.id, cost: bill(s, p, 700, 3.2) }; },
    text: (s, c) => `Der Wind hat ${where(P(s, c))} Dachziegel gelöst. Einer steckt in einem Autodach. Der Besitzer wartet unten, sehr gefasst, mit verschränkten Armen.`,
    choices: [
      { label: 'Dach decken, Auto zahlen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); cond(P(s, c), 3); return 'Dach dicht, Autobesitzer versöhnt. Den Ziegel hat er behalten.'; } },
      { label: 'Der Versicherung melden', detail: (s) => `Selbstbehalt ${eur(small(s, 900))}, ${odds(0.65)}`, run(s, c) { pay(s, small(s, 900), c.propertyId); if (luck(s, 0.65)) { cond(P(s, c), 2); return 'Drei Formulare, ein Sachverständiger mit Regenschirm, dann zahlt sie.'; } cond(P(s, c), -4); defect(P(s, c), 'roof', c.cost, true); return 'Abgelehnt: „Vorschaden“. Das Dach ist jetzt offiziell dein Problem.'; } },
    ],
  },
  {
    id: 'heating-failure', title: 'Minus sieben Grad', category: 'season', weight: 2.4, cooldown: 14,
    when(s) { if (!isMonth(s, 10, 11, 0, 1)) return null; const p = one(s, (x) => x.occupied && x.energy >= 3); return p && { propertyId: p.id, cost: bill(s, p, 600, 4) }; },
    text: (s, c) => `Die Heizung ${where(P(s, c))} ist ausgefallen. Das Telefon läutet durch, und jemand hat ein Thermometer an die Haustür geklebt, zur Beweissicherung.`,
    choices: [
      { label: 'Notdienst, sofort', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); rep(s, 1); return 'Um 23 Uhr ist es warm. Das merken sich Mieter länger als jede Weihnachtskarte.'; } },
      { label: 'Elektroöfen verteilen', detail: (s) => `${eur(small(s, 400))}, ${odds(0.7)}`, run(s, c) { pay(s, small(s, 400), c.propertyId); mood(P(s, c), -14); if (luck(s, 0.7)) return 'Es reicht gerade so bis Montag. Das ganze Haus riecht nach verbranntem Staub.'; leave(s, P(s, c), 2, 'Zu kalt'); return 'Jemand hat gekündigt. Schriftlich, mit Handschuhen.'; } },
    ],
  },
  {
    id: 'snow-avalanche', title: 'Achtung, Dachlawine', category: 'season', weight: 2, cooldown: 20,
    when(s) { if (!isMonth(s, 11, 0, 1)) return null; const p = one(s, (x) => x.type !== 'condo' && x.type !== 'shop' && x.floors > 0); return p && { propertyId: p.id, cost: small(s, 750 + p.floors * 90) }; },
    text: (s, c) => `Ein halber Meter Schnee am Dach von ${P(s, c).address}, und jetzt taut es. Unten ist der Gehsteig, auf dem Gehsteig ist die Volksschule unterwegs.`,
    choices: [
      { label: 'Dachabschaufler bestellen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); return 'Zwei Männer am Seil, einer pfeift. Zu Mittag ist das Dach schwarz.'; } },
      { label: 'Zwei Latten an die Wand lehnen', detail: () => `gratis, ${odds(0.75)}`, run(s, c) { if (luck(s, 0.75)) return 'Alle gehen im Bogen um die Latten. Es fällt nichts. Außer später die Latten.'; pay(s, c.cost * 6, c.propertyId); rep(s, -4); return `Die Lawine nimmt den Weihnachtsbaum vom Wirt mit und sein Vordach. Haftung: ${eur(c.cost * 6)}. Verletzt ist nur der Baum.`; } },
    ],
  },
  {
    id: 'heat-wave', title: 'Achtunddreißig Grad im dritten Stock', category: 'season', weight: 2, cooldown: 22,
    when(s) { if (!isMonth(s, 5, 6, 7)) return null; const p = one(s, (x) => isHome(x) && whole(x) && x.occupied && x.energy >= 2); return p && { propertyId: p.id, cost: bill(s, p, 1500, 9) }; },
    text: (s, c) => `Seit neun Tagen kühlt es nicht ab. ${Where(P(s, c))} schlafen Leute am Gang, weil dort Steinboden ist. Ein Mieter hat die Badewanne in die Küche gestellt.`,
    choices: [
      { label: 'Außenrollos für alle', detail: (s, c) => `${eur(c.cost)}, bleibt für immer`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 13); cond(P(s, c), 3); return 'Vierzehn Grad Unterschied, gemessen von einer Physikstudentin im zweiten Stock.'; } },
      { label: 'Planschbecken in den Hof', detail: (s) => eur(small(s, 260)), run(s, c) { pay(s, small(s, 260), c.propertyId); mood(P(s, c), 6); return 'Um Mitternacht sitzen elf Erwachsene mit den Füßen drin und reden zum ersten Mal miteinander.'; } },
      { label: 'Auf den Herbst verweisen', run(s, c) { mood(P(s, c), -7); return 'Rechtlich korrekt. Meteorologisch auch.'; } },
    ],
  },
  {
    id: 'fire-rocket', title: 'Prosit Neujahr, dritter Stock', category: 'season', weight: 2.2, cooldown: 34,
    when(s) { if (!isMonth(s, 0)) return null; const p = one(s, (x) => isHome(x) && x.occupied); return p && { propertyId: p.id, cost: bill(s, p, 1800, 4) }; },
    text: (s, c) => `Um 0 Uhr 04 ist ${where(P(s, c))} eine Rakete am Balkon gelandet und hat dort einen Christbaum gefunden. Die Feuerwehr war schnell, der Balkon war es auch.`,
    choices: [
      { label: 'Balkon richten, keine Fragen', detail: (s, c) => eur(c.cost), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 6); return 'Am Dreikönigstag ist alles neu. Jemand hat „Danke“ in den Schnee geschrieben.'; } },
      { label: 'Den Schützen suchen', detail: () => `Zeugen gibt es, nüchterne weniger: ${odds(0.45)}`, run(s, c) { if (luck(s, 0.45)) { return 'Ein Zahnarzt aus dem Nebenhaus gesteht nach zwei Tagen von selbst. Seine Versicherung zahlt.'; } pay(s, c.cost * 1.1, c.propertyId); mood(P(s, c), -4); return 'Niemand war es, alle haben es gesehen. Du zahlst mit zwei Wochen Verspätung.'; } },
    ],
  },
  {
    id: 'christmas-bonus', title: 'Umschläge oder Kekse', category: 'season', weight: 5, cooldown: 11,
    when(s) { const n = Object.keys(s.player.team).length; return isMonth(s, 11) && n ? { cost: small(s, 700) * n } : null; },
    text: (s) => `Dezember im Büro. ${s.player.team.manager ? 'Ivana Petrović hat eine Liste mit Rückständen und eine mit Weihnachtswünschen vorbereitet. Die zweite liegt oben.' : 'Auf deinem Tisch steht ein Teller, auf dem Teller liegt ein Zettel: „Kollektivvertrag, Sonderzahlungen“.'}`,
    choices: [
      { label: 'Bonus für alle', detail: (s, c) => eur(c.cost), need: canPay(), run(s, c) { pay(s, c.cost); rep(s, 2); for (const t of Object.values(s.player.team)) { const r = t.raise ?? 0; t.raise = Math.min(r, Math.max(-0.05, r - 0.02)); } return 'Im Jänner verlangt niemand mehr Gehalt. Du hast am Ende sogar gespart.'; } },
      { label: 'Selbst gebackene Vanillekipferl', detail: () => odds(0.6), run(s) { if (luck(s, 0.6)) { rep(s, 1); return 'Sie sind tatsächlich gut. Jemand fragt nach dem Rezept, du sagst „Oma“.'; } for (const t of Object.values(s.player.team)) t.raise = (t.raise ?? 0) + 0.02; return 'Sie sind tatsächlich hart. Im Jänner wird über Gehälter gesprochen.'; } },
    ],
  },
  {
    id: 'storm-chestnut', title: 'Die Kastanie ist gefallen', category: 'season', weight: 0,
    when: (s, c) => c,
    text: (s, c) => `Der Sturm hat die alte Kastanie ${where(P(s, c))} umgelegt, quer über den Hof und durch zwei Küchenfenster. Verletzt wurde niemand. Das Gutachten, das du nicht bestellt hast, liegt im Akt.`,
    choices: [
      { label: 'Alles bezahlen', detail: (s, c) => eur(c.cost * 3.2), run(s, c) { pay(s, c.cost * 3.2, c.propertyId); mood(P(s, c), 2); return 'Aus dem Stamm macht ein Tischler eine Bank für den Hof. Sie ist sehr schön und sehr teuer.'; } },
      { label: 'Höhere Gewalt', detail: (s) => legalHint(s, 0.35), run(s, c) { mood(P(s, c), -12); if (luck(s, legal(s, 0.35))) { pay(s, c.cost, c.propertyId); return 'Das Gericht glaubt dem Wind. Das Haus glaubt dir nicht.'; } pay(s, c.cost * 4, c.propertyId); rep(s, -5); return 'Der Richter hat selbst eine Kastanie. Du zahlst alles und die Verhandlung.'; } },
    ],
  },
  {
    id: 'chestnut-tree', title: 'Die Kastanie im Hof', category: 'house', weight: 1.6, cooldown: 60, once: true,
    when(s) { const p = one(s, (x) => isHome(x) && whole(x)); return p && { propertyId: p.id, cost: small(s, 2600) }; },
    text: (s, c) => `Die Kastanie im Hof von ${P(s, c).address} ist älter als das Grundbuch und lehnt sich seit heuer an die Regenrinne. Im Haus gibt es zwei Lager. Eines trägt Buttons.`,
    choices: [
      { label: 'Baumpflegerin mit Seilen', detail: (s, c) => `${eur(c.cost)}, der Baum bleibt`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 8); rep(s, 2); return 'Sie klettert, sägt, spannt ein Seil. „Die überlebt uns alle“, sagt sie von oben.'; } },
      { label: 'Fällen', detail: (s) => `${eur(small(s, 1100))}, das Haus trauert`, run(s, c) { pay(s, small(s, 1100), c.propertyId); mood(P(s, c), -12); rep(s, -2); return 'Der Hof ist jetzt hell und leer. Jemand hat ein Kreuz aus Klopapierrollen aufgestellt.'; } },
      { label: 'Abwarten', detail: () => 'gratis, solange kein Sturm kommt', run(s, c) { if (luck(s, 0.5)) later(s, 6, 20, 'storm-chestnut', { propertyId: c.propertyId, cost: c.cost }); return 'Im Herbst fallen die Kastanien. Vorerst nur die kleinen.'; } },
    ],
  },
  {
    id: 'flood-danube', title: 'Pegelstand', category: 'season', weight: 2.2, cooldown: 44,
    when(s) { if (!isMonth(s, 4, 5, 6, 7, 8)) return null; const p = one(s, (x) => x.district === 'donaulaende'); return p && { propertyId: p.id, cost: bill(s, p, 1800, 5) }; },
    text: (s, c) => `Seit drei Tagen Regen, die Donau ist braun und schnell. Der Landesdienst sagt: Scheitel um vier in der Früh, einen Meter unter der Mauer. Oder darüber. Betroffen wäre das Objekt ${P(s, c).address}.`,
    choices: [
      { label: 'Pumpen und mobile Dämme', detail: (s, c) => `${eur(c.cost)}, sicher`, need: canPay(), run(s, c) { pay(s, c.cost, c.propertyId); mood(P(s, c), 6); return 'Um fünf steht das Wasser an der Kante und überlegt. Dann geht es.'; } },
      { label: 'Sandsäcke mit den Mietern', detail: (s) => `${eur(small(s, 300))}, ${odds(0.7)}`, run(s, c) { pay(s, small(s, 300), c.propertyId); mood(P(s, c), 5); if (luck(s, 0.7)) { rep(s, 2); return 'Eine Menschenkette bis zum Lift, um sechs gibt es Frankfurter für alle. Trocken geblieben.'; } defect(P(s, c), 'damp', c.cost * 2, true); return 'Zehn Zentimeter im Keller. Alle haben geholfen, auch dem Wasser.'; } },
      { label: 'Der Mauer vertrauen', detail: () => odds(0.5), run(s, c) { if (luck(s, 0.5)) return 'Die Mauer hat gehalten. Du hast nicht geschlafen, sagst aber, du hättest.'; const p = P(s, c); defect(p, 'damp', c.cost * 3, true); cond(p, -6); mood(p, -10); return 'Der Keller ist jetzt ein Hallenbad. Ein Wels wurde gesichtet, das ist unbestätigt.'; } },
    ],
  },
  {
    id: 'flood-guests', title: 'Betten gesucht', category: 'season', weight: 1.2, cooldown: 60, minLevel: 2,
    when(s) { if (!isMonth(s, 5, 6, 7, 8, 9)) return null; const free = props(s, (x) => isHome(x) && !x.works && x.occupied < x.units); const p = free.length && pick(s, free); return p ? { propertyId: p.id, units: p.units > 1 ? Math.min(3, p.units - p.occupied) : 1, help: small(s, 480) } : null; },
    text: (s, c) => `Flussabwärts steht ein Dorf im Wasser. Die Katastrophenhilfe sucht für drei Monate leere Wohnungen und hat gehört, dass ${where(P(s, c))} etwas frei ist.`,
    choices: [
      { label: 'Schlüssel übergeben, gratis', detail: (s, c) => `${eur(c.help * c.units)} für Strom und Heizung, dein Ruf steigt deutlich`, run(s, c) { pay(s, c.help * c.units, c.propertyId); rep(s, 9); mood(P(s, c), 6); return 'Im Stiegenhaus stehen Gummistiefel in allen Größen. Beim Auszug sind die Wohnungen sauberer als vorher.'; } },
      { label: 'Gegen Kostenersatz', detail: (s, c) => `bringt ${eur(c.help * c.units)}`, run(s, c) { gain(s, c.help * c.units, c.propertyId); rep(s, 3); return 'Das Land überweist pünktlich. Ein Kind malt dir einen Hubschrauber.'; } },
      { label: 'Leider schon vergeben', detail: () => 'das fällt auf, wenn jemand hinschaut', run(s) { if (luck(s, 0.4)) { rep(s, -5); return 'Jemand hat hingeschaut. Der Bote druckt ein Foto von dunklen Fenstern.'; } return 'Niemand fragt nach. Du schon, manchmal.'; } },
    ],
  },
];

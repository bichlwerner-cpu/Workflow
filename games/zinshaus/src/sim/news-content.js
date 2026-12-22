/**
 * Kleine Meldungen aus Marienbruck für ruhige Monate.
 * { head, body, tone?, district?, when?(state) } – mit when nur, wenn es zur Lage passt; diese deuten oft an, wie der Markt wirklich tickt.
 */
const phase = (...list) => (s) => list.includes(s.market.phase);
const month = (...list) => (s) => list.includes(s.month % 12);

export const FLAVOUR = [
  // Zur Marktlage
  { head: 'Makler verkauft Wohnung im Stiegenhaus', body: 'Zwischen erstem und zweitem Stock wurde aus der Besichtigung eine Versteigerung. Die Wohnung hat der Käufer noch nicht gesehen. Ältere Kollegen erkennen darin ein Zeichen.', tone: 'up', when: phase('boom') },
  { head: 'Taxifahrer empfiehlt Zinshäuser', body: 'Auch der Zahnarzt, die Trafikantin und ein Neffe steigen jetzt ein. Eine Bankerin im Ruhestand verkauft gerade alles und fährt an die Adria.', when: phase('boom') },
  { head: 'Handwerker auf Monate ausgebucht', body: 'Wer heuer noch ein Bad will, soll laut Innung „freundlich fragen und Kuchen mitbringen“. Im Boom kostet jede Sanierung mehr.', when: phase('boom') },
  { head: 'Champagner im Maklerbüro bleibt zu', body: 'Die Flasche steht seit drei Monaten im Kühlschrank. Man wolle, heißt es, „noch auf den richtigen Abschluss warten“.', tone: 'down', when: phase('cooling') },
  { head: '„Nur ein Atemholen“, sagt Branche', body: 'Die Branche sagte denselben Satz auch vor dem letzten Rückgang. Das Archiv des Boten hat den Artikel wiedergefunden, samt Foto.', tone: 'down', when: phase('cooling') },
  { head: 'Zwangsversteigerungen: Gericht stellt Sessel dazu', body: 'Am Bezirksgericht wird es eng. Wer jetzt noch Bargeld hat, sitzt in der ersten Reihe, sagt ein Rechtspfleger, und meint das räumlich.', tone: 'down', when: phase('crisis') },
  { head: 'Baustelle wird Biotop', body: 'In einer stillgelegten Baugrube am Stadtrand quaken Frösche. Der Bauträger ist nicht erreichbar, die Frösche schon.', tone: 'down', district: 'gewerbepark', when: phase('crisis') },
  { head: 'Stammtisch einig: „Nie wieder Immobilien“', body: 'Der letzte Stammtisch mit diesem Beschluss fand laut Wirtin genau ein Jahr vor dem Aufschwung statt.', when: phase('crisis') },
  { head: 'Erster Kran seit zwei Jahren gesichtet', body: 'Passanten blieben stehen. Ein Vater erklärte seinem Kind, was das ist.', tone: 'up', when: phase('recovery') },
  { head: 'Maklerin nimmt wieder ab', body: 'Nach stillen Monaten läutet das Telefon. „Ich hab mich erschrocken“, sagt sie. Verkäufer lassen derzeit noch mit sich reden, aber nicht mehr lange.', tone: 'up', when: phase('recovery') },
  { head: 'Sparbuch wieder im Gespräch', body: 'Bei diesen Zinsen lebt eine fast vergessene Kunstform auf. Kreditnehmer mit variablem Zinssatz finden das weniger lustig.', tone: 'down', when: (s) => s.market.rate > 0.045 },
  { head: 'Bank verschenkt Geld, fast', body: 'Kredite sind so billig wie lange nicht. Der Sparverein erinnert daran, dass ein Fixzins genau dann am schönsten ist, wenn ihn niemand braucht.', tone: 'up', when: (s) => s.market.rate < 0.018 },
  { head: 'Bezirk plötzlich „im Kommen“', body: 'Zwei Kaffeehäuser, ein Yogastudio und ein Laden für Knöpfe. Fachleute sagen, ab dem dritten Kaffeehaus steigen die Mieten.', tone: 'up', district: 'suedfeld', when: (s) => s.market.districts.suedfeld.demand > 1.08 },
  { head: 'Bahnhof: Szene warnt vor Szene', body: 'Seit das Viertel als aufregend gilt, ist es laut Anrainern weniger aufregend, dafür teurer.', district: 'bahnhof', when: (s) => s.market.districts.bahnhof.demand > 1.08 },
  { head: 'Obfrau Moser unterbietet sich selbst', body: 'Bei der Heimbau-Vergabe lag das günstigste Angebot unter dem günstigsten Angebot. Die Genossenschaft prüft, wie das ging, und will es wiederholen.', when: (s) => s.rivals.some((r) => r.id === 'heimbau' && !r.bankrupt) },
  { head: 'KR Hofstetter feiert Namenstag', body: 'Eingeladen waren die Mieter der ersten Stunde. Es gab Schnitzel, und die Haustür wurde ausnahmsweise geölt.', when: (s) => s.rivals.some((r) => r.id === 'hofstetter' && !r.bankrupt) },
  { head: 'Krall Capital sucht Praktikum (unbezahlt, ambitioniert)', body: 'Geboten wird „Einblick“. Drei Bewerber haben den Einblick bereits gewonnen und wieder abgesagt.', when: (s) => s.rivals.some((r) => r.id === 'krall' && !r.bankrupt) },
  // Jahreszeiten
  { head: 'Christbaum erneut schief', body: 'Der Baum am Hauptplatz neigt sich heuer nach Westen, voriges Jahr war es Osten. Die Stadt spricht von einem Ausgleich.', district: 'altstadt', when: month(10, 11) },
  { head: 'Heizkosten: Rekord bei Wollsocken', body: 'Der Strickladen in der Josefigasse ist ausverkauft. Häuser der Energieklasse F gelten als „Stammkundschaft“.', district: 'josefigrund', when: month(0, 1, 11) },
  { head: 'Freibad öffnet, Wasser auch', body: 'Bei der Eröffnung hatte es vierzehn Grad. Der Rathauschor sprang geschlossen und sang danach höher.', district: 'donaulaende', when: month(4, 5) },
  { head: 'Ganze Stadt sucht Schatten', body: 'Wohnungen mit Balkon nach Norden, sonst schwer vermittelbar, gelten bis September als Luxus.', when: month(6, 7) },
  { head: 'Heuriger ruft Notstand aus', body: 'Am Sonntag gingen in Neustift die Liptauerbrote aus. Um 16 Uhr 20 traf Verstärkung aus dem Nachbarort ein.', district: 'neustift', when: month(8, 9) },
  { head: 'Semesterbeginn: Student wohnt in Abstellraum', body: 'Er nennt ihn „Loft“. Vermieter kleiner Wohnungen melden im Herbst regelmäßig dreimal so viele Anfragen.', when: month(8, 9) },
  { head: 'Mistkübel eingefroren', body: 'Die Müllabfuhr bittet um Geduld und lauwarmes Wasser. Bitte nicht umgekehrt.', when: month(0, 1) },
  // Immer möglich
  { head: 'Entenfamilie blockiert Burgring', body: 'Der Verkehr stand vierzig Minuten. Beschwerden gab es keine.', district: 'altstadt' },
  { head: 'Hausordnung wird Bestseller', body: 'Ein Verlag hat die schönsten Aushänge aus Marienbrucker Stiegenhäusern gesammelt. Kapitel sieben behandelt ausschließlich Kinderwägen.' },
  { head: 'Lift fährt wieder, Mieter trauern', body: 'Nach acht Monaten Stillstand kannte sich das Haus zum ersten Mal beim Vornamen. Jetzt schaut man wieder auf die Anzeige.' },
  { head: 'Mann findet Parkplatz', body: 'Er will ihn nicht mehr hergeben. Das Auto wird am Wochenende besichtigt.', district: 'josefigrund' },
  { head: 'Altbau knarrt in B-Dur', body: 'Eine Klavierlehrerin hat das Parkett ihres Hauses gestimmt. Das Haus gegenüber will jetzt nachziehen, in Moll.', district: 'altstadt' },
  { head: 'Taubenzählung ergibt: ja', body: 'Das Umweltamt nennt keine Zahl, bestätigt aber den Eindruck.' },
  { head: 'Kleingarten nach elf Jahren vergeben', body: 'Die Familie hatte sich für das erste Kind angemeldet. Gefeiert wurde jetzt mit dessen Freundin.', district: 'suedfeld' },
  { head: 'Kellerabteil mit Tageslicht aufgetaucht', body: 'Der Eigentümer nennt es „Souterrain-Atelier“, die Baupolizei nennt es „Loch“. Man spricht noch.', district: 'bahnhof' },
  { head: 'Inserat: „ruhig, hell, zentral“', body: 'Eine Leserin hat nachgesehen. Zwei von drei Angaben stimmen, sagt sie, aber nie dieselben zwei wie im Inserat davor. Besichtigen lohnt sich.' },
  { head: 'Grundbuch digital, Beamter nicht', body: 'Seit der Umstellung dauert die Eintragung gleich lang. „Man will ja auch nichts überstürzen“, sagt das Amt.' },
  { head: 'Gasse zu schmal für neuen Müllwagen', body: 'Die Stadt hat beides vermessen. Eines von beiden wird jetzt zurückgegeben.', district: 'altstadt' },
  { head: 'Döner gegen Leberkäse: Unentschieden', body: 'Das Wettessen am Bahnhofsplatz endete friedlich. Sieger war die Apotheke daneben.', district: 'bahnhof' },
  { head: 'Hochhaus wirft Schatten auf Weinberg', body: 'Der Winzer nennt den Jahrgang „Schattenseite“ und verkauft ihn um vier Euro mehr.', district: 'neustift' },
  { head: 'Lagerhalle voller Lagerhallenmodelle', body: 'Ein Sammler hat im Gewerbepark achthundert Miniaturen aufgestellt. Eine davon stellt die Halle dar, in der sie stehen.', district: 'gewerbepark' },
  { head: 'Ausziehleiter eingezogen', body: 'Die Feuerwehr sucht seit Dienstag ihre längste Leiter. Hinweise bitte an jedes Fenster im vierten Stock.' },
  { head: 'Erbe streitet um Küche, nicht um Haus', body: 'Drei Geschwister, ein Haus in Neustift, eine Abwasch von 1962. Der Notar rät Kaufinteressenten zu Geduld und einer eigenen Abwasch.', district: 'neustift' },
  { head: 'Pensionistin schlägt Bauträger, 14:6', body: 'Bei der Diskussion zum Donauufer sprach sie vierzehn Minuten, er sechs. Danach war Applaus, dann Strudel.', district: 'donaulaende' },
  { head: 'Kater hat drei Mietverträge', body: 'Jede Partei im Haus hielt ihn für ihren. Aufgeflogen ist er beim Tierarzt, unter drei Namen. Er zahlt nirgends.' },
  { head: 'Stadt testet Bankerl ohne Lehne', body: 'Nach zwei Tagen brachten Anrainer Lehnen an. Die Stadt testet jetzt Bankerl mit Lehne.' },
  { head: 'Sockelleiste löst Nachbarschaftsstreit', body: 'Der Tischler setzte sie einen Zentimeter tiefer. Seither ist Ruhe, und niemand weiß genau, warum.' },
  { head: 'Neubau: Fenster gehen nach innen auf', body: 'Es gehe um eine architektonische Aussage, heißt es. Die Aussage wird im Frühjahr ausgetauscht.', district: 'donaulaende' },
  { head: 'Wasserrohr feiert hundertsten Geburtstag', body: 'Die Stadtwerke gratulieren und empfehlen Eigentümern alter Häuser, ihre Leitungen auch einmal zu besuchen. Rücklagen seien „kein Schimpfwort“.' },
  { head: 'Schlüsseldienst sperrt sich aus', body: 'Die Konkurrenz kam nach zwanzig Minuten und stellte nichts in Rechnung. „Heute du, morgen ich.“' },
  { head: 'Marienbruck wächst um 412 Menschen', body: 'Darunter, laut Statistik, erstaunlich viele Zwillinge. Sie alle werden irgendwann eine Wohnung suchen.', tone: 'up' },
];

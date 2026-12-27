/** Stammdaten und Stellschrauben der Wirtschaft. Alle Beträge in Euro, alle Raten als Dezimalzahl pro Jahr, wenn nicht anders vermerkt. */

export const START_YEAR = 2027;
export const MONTHS = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

/** price/rent: €/m² Kauf bzw. €/m² Monatsmiete für Wohnen in gutem Zustand. regCap: gesetzliche Altbau-Obergrenze (vereinfachter Richtwert samt Lagezuschlag). in: Name mit Vorwort für Sätze. */
export const DISTRICTS = {
  altstadt:    { name: 'Altstadt', in: 'in der Altstadt', price: 5600, rent: 23, regCap: 16.4, demand: 1.15, drift: 0.0008, color: '#d9a441', text: 'Barocke Gassen rund um den Dom. Teuer, begehrt, streng geschützt.' },
  josefigrund: { name: 'Josefigrund', in: 'im Josefigrund', price: 4000, rent: 19, regCap: 13.6, demand: 1.1, drift: 0.0009, color: '#cf7d4b', text: 'Gründerzeit-Zinshäuser, Cafés, Altbau-Mietrecht. Hier wird man Hausherr.' },
  bahnhof:     { name: 'Bahnhofsviertel', in: 'im Bahnhofsviertel', price: 2700, rent: 16, regCap: 11.6, demand: 0.95, drift: 0.0012, color: '#a95563', text: 'Abgewohnt, laut, billig. Wer früh kommt, verdient am Aufschwung.' },
  neustift:    { name: 'Neustift', in: 'in Neustift', price: 4800, rent: 18.8, regCap: 14, demand: 0.9, drift: 0.0008, color: '#6f9e58', text: 'Villen am Weinberg. Wenig Rendite, treue Käufer.' },
  donaulaende: { name: 'Donaulände', in: 'an der Donaulände', price: 4300, rent: 21.3, regCap: 14.4, demand: 1.05, drift: 0.001, color: '#4f93b8', text: 'Neubau, Lofts und Büros mit Blick auf den Fluss.' },
  suedfeld:    { name: 'Südfeld', in: 'im Südfeld', price: 2050, rent: 14.3, regCap: 10.2, demand: 1.0, drift: 0.0009, color: '#8583b4', text: 'Große Wohnanlagen. Viel Rendite, viel Arbeit.' },
  gewerbepark: { name: 'Gewerbepark Ost', in: 'im Gewerbepark Ost', price: 2050, rent: 14.3, regCap: 10.2, demand: 0.9, drift: 0.0007, color: '#7d8791', text: 'Hallen und Bürotürme. Hängt stark an der Konjunktur.' },
};


/** priceMul/rentMul relativ zum Wohnpreis des Bezirks. cost: laufende Eigentümerkosten €/m²/Monat. single: genau ein Mietvertrag. */
export const TYPES = {
  condo:      { name: 'Eigentumswohnung', short: 'Wohnung', single: true, priceMul: 1, rentMul: 1, cost: 1.5, cyc: 0.8, fill: 0.42 },
  house:      { name: 'Einfamilienhaus', short: 'Haus', single: true, priceMul: 0.95, rentMul: 0.82, cost: 1.2, cyc: 0.8, fill: 0.3 },
  shop:       { name: 'Geschäftslokal', short: 'Lokal', single: true, priceMul: 0.9, rentMul: 1.18, cost: 1.0, cyc: 1.4, fill: 0.2 },
  tenement:   { name: 'Zinshaus', short: 'Zinshaus', single: false, priceMul: 0.78, rentMul: 1, cost: 1.45, cyc: 1, fill: 0.32 },
  apartments: { name: 'Wohnanlage', short: 'Wohnanlage', single: false, priceMul: 0.84, rentMul: 0.97, cost: 1.45, cyc: 0.9, fill: 0.32 },
  office:     { name: 'Bürohaus', short: 'Büro', single: false, priceMul: 0.86, rentMul: 0.98, cost: 1.9, cyc: 1.7, fill: 0.15 },
  hall:       { name: 'Logistikhalle', short: 'Halle', single: true, priceMul: 0.46, rentMul: 0.52, cost: 0.55, cyc: 1.3, fill: 0.22 },
  hotel:      { name: 'Hotel', short: 'Hotel', single: true, priceMul: 1.05, rentMul: 1.25, cost: 2.6, cyc: 2, fill: 0.2 },
  plot:       { name: 'Baugrund', short: 'Baugrund', single: true, priceMul: 0, rentMul: 0, cost: 0.12, cyc: 1.6, fill: 0 },
};
export const STYLE_NAMES = { baroque: 'Barockhaus', gruenderzeit: 'Gründerzeithaus', jugendstil: 'Jugendstilhaus', postwar: 'Nachkriegsbau', modern: 'Neubau', villa: 'Villa', modernvilla: 'Moderne Villa', office: 'Büroturm', loft: 'Fabriksloft', slab: 'Plattenbau', hall: 'Gewerbehalle', plot: 'Baulücke' };
export const ENERGY = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

export const PHASES = {
  stable:   { name: 'Ruhiger Markt', growth: 0.0042, months: [14, 28], next: 'boom', rate: 0.024, infl: 0.022, demand: 1 },
  boom:     { name: 'Boom', growth: 0.0094, months: [14, 26], next: 'cooling', rate: 0.041, infl: 0.038, demand: 1.12 },
  cooling:  { name: 'Abkühlung', growth: -0.0006, months: [6, 12], next: 'crisis', rate: 0.044, infl: 0.033, demand: 0.95 },
  crisis:   { name: 'Krise', growth: -0.0098, months: [7, 14], next: 'recovery', rate: 0.015, infl: 0.014, demand: 0.78 },
  recovery: { name: 'Erholung', growth: 0.0064, months: [10, 18], next: 'stable', rate: 0.016, infl: 0.018, demand: 0.95 },
};

/** Kaufnebenkosten (vereinfacht, Österreich). */
export const BUY_COSTS = [
  { key: 'grest', name: 'Grunderwerbsteuer', rate: 0.035 },
  { key: 'grundbuch', name: 'Eintragung Grundbuch', rate: 0.011 },
  { key: 'vertrag', name: 'Vertrag & Treuhand', rate: 0.018 },
  { key: 'makler', name: 'Maklerprovision', rate: 0.036 },
];
export const LOAN_FEE = 0.022;          // Pfandrecht 1,2 % + Bearbeitung 1 %
export const SELL_FEE = 0.036;          // Makler beim Verkauf
export const TAX_RATE = 0.23;           // Steuersatz der Firma, gleich welche Rechtsform am Türschild steht
export const AFA_RATE = 0.015;          // Abschreibung Gebäude pro Jahr
export const OVERDRAFT_RATE = 0.099;
export const RENT_BRAKE = 0.03;         // Mietpreisbremse: über 3 % Inflation nur die Hälfte

/** ltv: höchster Beleihungsgrad, call: ab diesem Verhältnis Kredit zu Wert verlangt die Bank einen Nachschuss. */
export const BANKS = {
  sparverein: { name: 'Marienbrucker Sparverein', short: 'Sparverein', ltv: 0.77, call: 0.95, margin: 0.013, fixAdd: 0.006, icr: 1.2, years: [15, 35], minCredit: 25, minLevel: 1, minLoan: 0, kind: 'annuity', person: 'Filialleiterin Greta Aigner', text: 'Vorsichtig und günstig. Will Eigenkapital sehen.' },
  hypo:       { name: 'Donau-Hypo', short: 'Donau-Hypo', ltv: 0.84, call: 0.97, margin: 0.018, fixAdd: 0.006, icr: 1.1, years: [15, 35], minCredit: 45, minLevel: 2, minLoan: 0, kind: 'annuity', person: 'Kundenberater Emir Halilović', text: 'Mehr Hebel für alle, die pünktlich zahlen.' },
  adler:      { name: 'Privatbank Adler & Söhne', short: 'Adler & Söhne', ltv: 0.65, call: 0.85, margin: 0.022, fixAdd: 0.007, icr: 1.1, years: [5, 10], minCredit: 65, minLevel: 4, minLoan: 1_000_000, kind: 'bullet', person: 'Direktor Leopold Adler', text: 'Endfällige Kredite: monatlich nur Zinsen, die ganze Summe am Schluss.' },
  blitz:      { name: 'Blitzkredit24', short: 'Blitzkredit', ltv: 0.95, call: 0.98, margin: 0.038, fixAdd: 0.004, icr: 0.62, years: [5, 15], minCredit: 0, minLevel: 1, minLoan: 0, kind: 'annuity', person: 'Chatbot „Blitzi“', text: 'Fragt nichts, kostet viel. Für Mutige oder Verzweifelte.' },
};

/** Mängel: cost in €/m² Nutzfläche (bei Wohnungen anteilig), hint = was man bei der Besichtigung bemerkt. */
export const DEFECTS = {
  damp:     { name: 'Feuchte Mauern', cost: 95, old: true, hint: 'Im Keller riecht es muffig, unten blättert der Putz.' },
  pipes:    { name: 'Bleileitungen', cost: 70, old: true, hint: 'Das Wasser kommt kurz bräunlich aus dem Hahn.' },
  beams:    { name: 'Morsche Dippelbaumdecke', cost: 160, old: true, hint: 'Der Boden schwingt, wenn der Nachbar geht.' },
  roof:     { name: 'Undichtes Dach', cost: 60, old: false, hint: 'An der Decke im obersten Stock ist ein heller Rand.' },
  mold:     { name: 'Schimmel', cost: 40, old: false, hint: 'Frisch gestrichen, aber nur in einer Ecke.' },
  electric: { name: 'Veraltete Elektrik', cost: 55, old: false, hint: 'Im Sicherungskasten stecken noch Schraubsicherungen.' },
  asbestos: { name: 'Asbest in den Platten', cost: 120, old: false, hint: 'Der Verkäufer möchte nicht, dass du die Fassade anbohrst.' },
  heating:  { name: 'Heizung am Ende', cost: 48, old: false, hint: 'Die Therme klopft und ist älter als der Makler.' },
};

/**
 * Sanierungen. cost €/m² Nutzfläche, dCond Zustand, dEnergy Energieklassen, months Dauer.
 * vacant: Einzelobjekt muss leer sein. whole: nur für ganze Häuser. level: ab Stufe.
 * again: Monate, bis sich dieselbe Maßnahme wieder auszahlt. rentCut: Mietminderung während der Arbeiten in ganzen Häusern.
 */
export const WORKS = {
  paint:      { name: 'Pinselsanierung', icon: 'brush', again: 60, cost: 85, dCond: 9, maxCond: 62, months: 1, mood: 2, text: 'Ausmalen, Böden schleifen, Armaturen tauschen. Billig, hilft nur bis zu einem gewissen Punkt.' },
  bath:       { name: 'Bad & Küche erneuern', names: { shop: 'Sanitär & Verkaufsraum erneuern', office: 'Sanitär & Teeküchen erneuern', hall: 'Sanitär & Hallentore erneuern', hotel: 'Bäder & Zimmer erneuern' }, icon: 'bath', again: 144, rentCut: 0.06, cost: 370, dCond: 24, maxCond: 88, months: 3, vacant: true, mood: -4, text: 'Der sicherste Weg zu höherer Miete.' },
  full:       { name: 'Kernsanierung', icon: 'hammer', again: 180, rentCut: 0.35, cost: 1000, dCond: 100, maxCond: 97, dEnergy: 2, months: 7, vacant: true, mood: -14, fixesDefects: true, text: 'Alles neu bis auf die Mauern. Behebt jeden Mangel.' },
  defects:    { name: 'Mängel beheben', icon: 'wrench', cost: 0, dCond: 3, maxCond: 90, months: 2, mood: 6, fixesDefects: true, text: 'Behebt alle bekannten Mängel.' },
  facade:     { name: 'Fassade & Stiegenhaus', icon: 'facade', again: 144, cost: 105, dCond: 11, maxCond: 92, months: 3, whole: true, mood: 3, text: 'Neuer Putz, neue Farbe. Sieht man bis zum Dom.' },
  insulation: { name: 'Thermische Sanierung', icon: 'insulation', again: 240, rentCut: 0.04, cost: 185, dCond: 7, maxCond: 94, dEnergy: 2, months: 4, whole: true, mood: 2, noProtected: true, subsidy: 0.2, text: 'Dämmung und neue Fenster. Zwei Energieklassen besser.' },
  heating:    { name: 'Heizungstausch', icon: 'heat', again: 180, rentCut: 0.03, cost: 98, dCond: 3, maxCond: 96, dEnergy: 1, months: 2, mood: 4, subsidy: 0.35, text: 'Raus aus Gas, rein in Fernwärme oder Wärmepumpe. Wird gefördert.' },
  solar:      { name: 'Photovoltaik', icon: 'sun', cost: 34, dCond: 0, maxCond: 100, dEnergy: 1, months: 1, whole: true, feature: 'solar', mood: 2, noProtected: true, subsidy: 0.15, text: 'Strom vom Dach senkt die laufenden Kosten.' },
  lift:       { name: 'Lift einbauen', icon: 'lift', cost: 0, fixed: 95_000, perFloor: 17_000, dCond: 4, maxCond: 98, months: 4, whole: true, feature: 'lift', mood: 6, text: 'Ab drei Stockwerken wird jede Wohnung oben mehr wert.' },
  attic:      { name: 'Dachgeschoßausbau', icon: 'attic', costNew: 2700, dCond: 4, maxCond: 98, months: 9, whole: true, feature: 'attic', level: 3, mood: -8, text: 'Neue Wohnungen unterm Dach. Dort gilt die freie Miete, auch im Altbau.' },
};
export const CONTRACTORS = {
  cheap:   { name: 'Pfusch & Partner', cost: 0.8, delay: 0.32, quality: 0.78, speed: 1, defect: 0.16, text: '20 % billiger. Dafür dauert es gern länger, und manchmal bleibt etwas zurück.' },
  solid:   { name: 'Baumeister Kogler', cost: 1, delay: 0.12, quality: 1, speed: 1, defect: 0.02, text: 'Ordentliche Arbeit zum ordentlichen Preis.' },
  premium: { name: 'Atelier Weisz', cost: 1.24, delay: 0.04, quality: 1.12, speed: 0.8, defect: 0, text: 'Schneller, schöner, teurer.' },
};

/** Neubau auf Baugrund. cost €/m² Nutzfläche. */
export const BUILDINGS = {
  rowhouses: { name: 'Kleine Wohnanlage', type: 'apartments', style: 'modern', floors: [2, 3], cost: 1800, months: 11, level: 4, text: 'Überschaubares Risiko, schnell fertig.' },
  housing:   { name: 'Wohnanlage', type: 'apartments', style: 'modern', floors: [4, 7], cost: 1920, months: 16, level: 4, text: 'Der Klassiker für Bauträger.' },
  office:    { name: 'Bürohaus', type: 'office', style: 'office', floors: [6, 12], cost: 2080, months: 20, level: 5, text: 'Im Boom Gold wert, in der Krise leer.' },
  hotel:     { name: 'Hotel', type: 'hotel', style: 'modern', floors: [5, 8], cost: 2560, months: 20, level: 5, text: 'Nur in Altstadt und Donaulände sinnvoll.' },
  tower:     { name: 'Wohnturm', type: 'apartments', style: 'tower', floors: [16, 24], cost: 2240, months: 28, level: 6, text: 'Ein Wahrzeichen mit deinem Namen. Braucht tiefe Taschen.' },
};
/** Maximal bebaubare Geschosse je Bezirk (Bauklasse). */
export const ZONING = { altstadt: 5, josefigrund: 6, bahnhof: 8, neustift: 3, donaulaende: 24, suedfeld: 24, gewerbepark: 24 };

export const TEAM = {
  manager: { name: 'Hausverwaltung', person: 'Ivana Petrović', salary: 1900, perUnit: 13, level: 2, text: 'Sucht Mieter selbst aus, hält die Stimmung hoch und löst kleine Probleme ohne dich.' },
  builder: { name: 'Bauleitung', person: 'Sepp Kogler jun.', salary: 3300, level: 2, text: 'Baustellen kosten 10 % weniger und verzögern sich halb so oft.' },
  broker:  { name: 'Hausmakler', person: 'Nadja Winter', salary: 2900, level: 3, text: 'Mehr Angebote, spart die Maklerprovision, verkauft schneller.' },
  tax:     { name: 'Steuerberatung', person: 'Mag. Otto Zangerl', salary: 1100, level: 2, text: 'Drückt deine Steuerlast um rund ein Fünftel.' },
  lawyer:  { name: 'Rechtsabteilung', person: 'Dr. Selin Aydın', salary: 2600, level: 3, text: 'Entschärft Mietstreit, Behörden und Verträge.' },
  analyst: { name: 'Marktanalyse', person: 'Jonas Riedl', salary: 3600, level: 4, text: 'Sagt Marktphasen voraus und bewertet Stadtprojekte.' },
};

export const LEVELS = [
  { n: 1, name: 'Kleinanleger', worth: 0, unlock: 'Wohnungen kaufen, sanieren, vermieten' },
  { n: 2, name: 'Vermieter', worth: 220_000, unlock: 'Donau-Hypo, Team, Auktionen, Eigentümer direkt anfragen' },
  { n: 3, name: 'Hausherr', worth: 450_000, unlock: 'Dachgeschoßausbau, Hausmakler, Rechtsabteilung' },
  { n: 4, name: 'Bauträger', worth: 1_500_000, unlock: 'Neubau, Abriss, Privatbank Adler & Söhne' },
  { n: 5, name: 'Investor', worth: 3_000_000, unlock: 'Bürohäuser, Hotels, Einfluss auf Stadtprojekte' },
  { n: 6, name: 'Magnat', worth: 9_000_000, unlock: 'Wohntürme, Konkurrenten übernehmen' },
  { n: 7, name: 'Legende von Marienbruck', worth: 25_000_000, unlock: 'Dein Name steht im Goldenen Buch der Stadt' },
];

export const MOTIVES = {
  heirs:     { name: 'Erbengemeinschaft', ask: [0.98, 1.1], reserve: [0.86, 0.95], patience: [4, 6], weight: 3, text: 'Drei Geschwister, ein Erbe, keine Lust auf Verwaltung.' },
  distress:  { name: 'Notverkauf', ask: [0.93, 1.04], reserve: [0.79, 0.9], patience: [3, 5], weight: 2, text: 'Braucht das Geld bis Monatsende.' },
  flipper:   { name: 'Spekulant', ask: [1.1, 1.28], reserve: [0.95, 1.05], patience: [3, 5], weight: 2, text: 'Hat billig gekauft und will schnell weiter.' },
  sentimental: { name: 'Liebhaber', ask: [1.02, 1.16], reserve: [0.93, 1.03], patience: [4, 7], weight: 2.4, text: 'Hier steckt die halbe Familiengeschichte drin.' },
  developer: { name: 'Bauträger', ask: [1.04, 1.14], reserve: [0.94, 1.0], patience: [3, 5], weight: 1.4, text: 'Räumt sein Lager. Rechnet genau.' },
  bank:      { name: 'Bankverwertung', ask: [0.95, 1.04], reserve: [0.87, 0.94], patience: [3, 4], weight: 1.2, text: 'Will die Akte schließen, nicht plaudern.' },
  unwilling: { name: 'Nicht am Markt', ask: [1.22, 1.45], reserve: [1.08, 1.24], patience: [3, 5], weight: 0, text: 'Wollte eigentlich gar nicht verkaufen.' },
};
/**
 * Argumente in der Verhandlung. odds: Chance, dass es bei diesem Motiv zieht. drop: Senkung der Schmerzgrenze, wenn es zieht. mood: Laune dabei.
 * Geht es daneben, kostet das eine Runde Geduld und Stimmung, umso mehr, je unpassender es war (deals.js).
 */
export const ARGUMENTS = {
  defects:  { name: 'Mängel ansprechen', needs: 'defects', text: 'Legt das Gutachten auf den Tisch.', odds: { heirs: 0.75, distress: 0.8, flipper: 0.6, sentimental: 0.45, developer: 0.65, bank: 0.85, unwilling: 0.45 }, drop: { heirs: 1, distress: 1, flipper: 1, sentimental: 0.6, developer: 1, bank: 1.1, unwilling: 0.7 }, mood: { sentimental: -14, default: -4 } },
  fast:     { name: 'Schnelle Abwicklung', text: 'Unterschrift noch diese Woche.', odds: { heirs: 0.55, distress: 0.85, flipper: 0.4, sentimental: 0.1, developer: 0.4, bank: 0.55, unwilling: 0.12 }, drop: { heirs: 0.035, distress: 0.065, flipper: 0.02, sentimental: 0, developer: 0.025, bank: 0.035, unwilling: 0 }, mood: { sentimental: -8, distress: 10, heirs: 4, default: 2 } },
  cash:     { name: 'Barzahlung zusagen', needs: 'cash', text: 'Kein Finanzierungsvorbehalt. Du musst den Kauf dann ohne Kredit bezahlen.', odds: { heirs: 0.7, distress: 0.9, flipper: 0.75, sentimental: 0.4, developer: 0.7, bank: 0.85, unwilling: 0.65 }, drop: { heirs: 0.04, distress: 0.075, flipper: 0.05, sentimental: 0.015, developer: 0.045, bank: 0.06, unwilling: 0.05 }, mood: { default: 8 } },
  personal: { name: 'Persönlich werden', text: 'Nach der Geschichte des Hauses fragen und zuhören.', odds: { heirs: 0.75, distress: 0.25, flipper: 0.08, sentimental: 0.85, developer: 0.08, bank: 0.05, unwilling: 0.75 }, drop: { heirs: 0.055, distress: 0, flipper: 0, sentimental: 0.08, developer: 0, bank: 0, unwilling: 0.06 }, mood: { sentimental: 24, unwilling: 18, heirs: 12, flipper: -10, developer: -8, bank: -12, default: 0 } },
  market:   { name: 'Marktlage anführen', text: 'Zinsen, Leerstand, Vergleichspreise.', odds: { heirs: 0.5, distress: 0.55, flipper: 0.65, sentimental: 0.12, developer: 0.68, bank: 0.72, unwilling: 0.35 }, drop: { heirs: 0.025, distress: 0.035, flipper: 0.055, sentimental: 0, developer: 0.06, bank: 0.06, unwilling: 0.02 }, mood: { sentimental: -10, default: -2 }, cyclical: true },
  ultimatum:{ name: 'Letztes Angebot', text: 'Annehmen oder du gehst. Danach gibt es kein Zurück.', drop: { heirs: 0.03, distress: 0.045, flipper: 0.03, sentimental: -0.02, developer: 0.02, bank: 0.02, unwilling: -0.02 }, mood: { default: -12 }, final: true },
};

export const DIFFICULTY = {
  easy:   { name: 'Gemütlich', cash: 1.5, rival: 0.7, event: 0.75, reserve: -0.03, rateAdd: -0.003 },
  normal: { name: 'Ausgewogen', cash: 1, rival: 1, event: 1, reserve: 0, rateAdd: 0 },
  hard:   { name: 'Beinhart', cash: 0.75, rival: 1.35, event: 1.3, reserve: 0.025, rateAdd: 0.005 },
};
export const SCENARIOS = {
  inheritance: { name: 'Omas Garçonnière', text: 'Oma hat dir eine abgewohnte Wohnung im Bahnhofsviertel vererbt, dazu ein Sparbuch. Der klassische Einstieg.', cash: 62_000, salary: 1900, phase: 'stable', starter: 1 },
  selfmade:    { name: 'Bei null', text: 'Kein Erbe, nur Erspartes und ein Vollzeitjob. Jeder Euro zählt.', cash: 58_000, salary: 2300, phase: 'recovery', starter: 0 },
  ratecrisis:  { name: 'Zinsschock', text: 'Du hast im Boom drei Wohnungen auf Pump gekauft. Jetzt steigen die Zinsen und die Preise kippen.', cash: 34_000, salary: 1900, phase: 'cooling', starter: 3, debt: 0.74 },
  sandbox:     { name: 'Freies Spiel', text: 'Ein volles Konto, alles freigeschaltet. Bau dir deine Stadt.', cash: 5_000_000, salary: 0, phase: 'stable', starter: 0, level: 6 },
};

/** Konkurrenz. style steuert Kaufverhalten, limit den Auktionsmut. */
export const RIVALS = {
  hofstetter: { name: 'Hofstetter Realitäten', person: 'KR Alois Hofstetter', color: '#7a5230', cash: 6_500_000, likes: ['altstadt', 'josefigrund', 'neustift'], types: ['tenement', 'house', 'condo', 'shop'], appetite: 0.05, limit: [0.84, 0.98], leverage: 0.35, text: 'Dritte Generation, kein Kredit ohne Grund. Kauft langsam, verkauft nie gern.' },
  krall:      { name: 'Krall Capital', person: 'Valentina Krall', color: '#c0392b', cash: 9_000_000, likes: ['bahnhof', 'donaulaende', 'gewerbepark', 'altstadt'], types: ['office', 'apartments', 'plot', 'tenement', 'hall', 'condo'], appetite: 0.1, limit: [0.92, 1.12], leverage: 0.78, text: 'Kauft alles, finanziert alles. Brillant im Boom, verwundbar in der Krise.' },
  heimbau:    { name: 'Heimbau Genossenschaft', person: 'Obfrau Renate Moser', color: '#2e7d5b', cash: 8_000_000, likes: ['suedfeld', 'bahnhof', 'josefigrund'], types: ['apartments', 'tenement', 'plot'], appetite: 0.055, limit: [0.82, 0.95], leverage: 0.5, text: 'Leistbares Wohnen, langer Atem, wenig Drama.' },
};

/** Stadtprojekte: verändern Lagewerte über Jahre. boost = Endeffekt auf den Bezirksindex. */
export const PROJECTS = {
  sbahn:     { name: 'S-Bahn-Ausbau Bahnhofsviertel', district: 'bahnhof', boost: 0.24, side: { josefigrund: 0.05 }, months: 26, chance: 0.66, block: 'B8_1' },
  promenade: { name: 'Uferpromenade Donaulände', district: 'donaulaende', boost: 0.16, side: { altstadt: 0.04 }, months: 16, chance: 0.75, block: 'B7_4' },
  stadtpark: { name: 'Stadtpark Südfeld', district: 'suedfeld', boost: 0.17, side: {}, months: 14, chance: 0.7, block: 'B4_6' },
  campus:    { name: 'Universitätscampus Ost', district: 'gewerbepark', boost: 0.22, side: { suedfeld: 0.08 }, months: 30, chance: 0.55, block: 'B6_7' },
  traffic:   { name: 'Verkehrsberuhigte Altstadt', district: 'altstadt', boost: 0.1, side: { josefigrund: 0.03 }, months: 10, chance: 0.6, block: 'B5_3' },
  incinerator: { name: 'Müllverbrennung Süd', district: 'gewerbepark', boost: -0.12, side: { suedfeld: -0.07 }, months: 24, chance: 0.5, block: 'B8_7' },
  weinberg:  { name: 'Seilbahn auf den Weinberg', district: 'neustift', boost: 0.13, side: {}, months: 18, chance: 0.5, block: 'B1_1' },
};

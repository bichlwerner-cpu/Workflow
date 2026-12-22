/** Meldet die zehn Listenfenster links an: Reihenfolge, Taste und Symbol für die Leiste. */
import { addIcons } from './dom.js';
import { registerPanel } from './app.js';
import { renderMarket, renderObjects, renderAuctions } from './panels-trade.js';
import { renderBank, renderStats } from './panels-finance.js';
import { renderTeam, renderCity, renderRivals, renderNews, renderGoals } from './panels-town.js';

/** [Name, Titel, Kurzname für die Leiste, Symbol, Taste, Zeichenfunktion] */
const PANELS = [
  ['market', 'Markt', 'Markt', 'market', 'm', renderMarket],
  ['objects', 'Meine Objekte', 'Objekte', 'home', 'o', renderObjects],
  ['auctions', 'Versteigerungen', 'Gericht', 'gavel', 'a', renderAuctions],
  ['bank', 'Bank', 'Bank', 'bank', 'b', renderBank],
  ['team', 'Team', 'Team', 'team', 't', renderTeam],
  ['city', 'Stadt', 'Stadt', 'pCity', 'v', renderCity],
  ['rivals', 'Konkurrenz', 'Rivalen', 'rivals', 'k', renderRivals],
  ['news', 'Zeitung', 'Zeitung', 'news', 'z', renderNews],
  ['stats', 'Zahlen', 'Zahlen', 'chart', 's', renderStats],
  ['goals', 'Ziele', 'Ziele', 'goals', 'g', renderGoals],
];
export function registerBusinessPanels() {
  addIcons({ pCity: 'M2 21h20M3 21V11l5-3v13M8 21V4h7v17M15 21V9l6 3v9M11 8h1M11 12h1M11 16h1M18 14v.1M18 17.500v.1' });
  PANELS.forEach(([name, title, short, icon, key, render], i) => registerPanel(name, { title, short, icon, key, render, order: i + 1 }));
}

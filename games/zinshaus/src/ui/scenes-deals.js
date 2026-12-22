/** Meldet alle Geschäfts-Szenen an: Verhandlung, Finanzierung, Versteigerung, Sanierung, Neubau, Verkauf, Kredit. */
import { registerScene } from './app.js';
import { negotiate } from './scenes-deals-negotiate.js';
import { finance } from './scenes-deals-finance.js';
import { auction } from './scenes-deals-auction.js';
import { works } from './scenes-deals-works.js';
import { build } from './scenes-deals-build.js';
import { loan, sell } from './scenes-deals-sell.js';

export function registerDealScenes() {
  for (const [name, def] of Object.entries({ negotiate, finance, auction, works, build, sell, loan })) registerScene(name, def);
}

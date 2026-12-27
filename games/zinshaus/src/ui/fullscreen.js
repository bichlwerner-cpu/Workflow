/**
 * Vollbild. Eingebettet läuft das Spiel oft in einem kleinen Rahmen, in dem die Fenster die Stadt verdecken.
 *
 * In kleinen Rahmen geht eine Partie deshalb gleich im Vollbild los. Ist der Rahmen so klein, dass gar nichts Platz hat, erklärt ein Hinweis, was zu tun ist.
 */
import { h, addIcons } from './dom.js';
import { button, iconButton } from './components.js';

addIcons({ expand: 'M4 9.500V4h5.500M14.500 4H20v5.500M20 14.500V20h-5.500M9.500 20H4v-5.500' });

const root = document.documentElement;
const cramped = () => innerWidth < 1000 || innerHeight < 600, hopeless = () => innerWidth < 420 || innerHeight < 380;
export const canFullscreen = () => !!document.fullscreenEnabled;
/** Nur aus einem Klick oder Tastendruck heraus; lehnt der Browser ab, bleibt alles, wie es ist. */
const enter = async () => { try { await root.requestFullscreen({ navigationUI: 'hide' }); return true; } catch { return false; } };
export const toggleFullscreen = () => (document.fullscreenElement ? document.exitFullscreen().catch(() => {}) : enter());

export const fullscreenButton = () => (canFullscreen() ? iconButton('expand', 'Vollbild ein oder aus (F)', toggleFullscreen) : null);

export function mountFullscreen(app) {
  let ignored = false;
  const text = h('p'), go = button('Im Vollbild spielen', async () => { if (!(await enter())) { go.hidden = true; explain(false); } }, { icon: 'expand' });
  const explain = (possible) => { text.textContent = possible ? 'In diesem kleinen Fenster hat das Spiel keinen Platz.' : 'In diesem kleinen Fenster hat das Spiel keinen Platz. Zieh es größer oder öffne die Seite in einem eigenen Tab.'; };
  const hint = h('div.too-small', { role: 'alert' }, h('b', 'Zinshaus'), text, h('div.row', go, button('Trotzdem anzeigen', () => { ignored = true; check(); }, { kind: 'quiet' })));
  explain(canFullscreen()); go.hidden = !canFullscreen();
  const check = () => { hint.hidden = ignored || !hopeless(); };
  document.body.append(hint); check(); addEventListener('resize', check);
  app.on('game', () => { if (cramped() && canFullscreen() && !document.fullscreenElement && navigator.userActivation?.isActive !== false) enter(); });
  addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && canFullscreen() && !e.target.closest?.('input, textarea, select')) toggleFullscreen(); });
}

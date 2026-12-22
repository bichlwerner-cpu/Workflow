/** Oberflächen- und Fensterarten. Die Nummern stehen im Netz jedes Hauses und steuern den Fassaden-Shader (material.js). */
export const K = {
  PLAIN: 0, STUCCO: 1, RUSTIC: 2, TILE: 3, SLATE: 4, SEAM: 5, BRICK: 6, CORR: 7, PANEL: 8, WOOD: 9, GRAVEL: 10, GREEN: 11, SOLAR: 12, CURTAIN: 13,
  WATER: 14, HEDGE: 15, DIRT: 16, AWNING: 17, SIGN: 18, ORNAMENT: 19, MAJOLICA: 20, NET: 21, DOOR: 22, ROLLER: 23, CONCRETE: 24, GLASSRAIL: 25, RAW: 26, MOLD: 27, LOUVER: 28, PIT: 29, FLOWERS: 30, METAL: 31,
  WIN: 32,
  RAIL: 64, RAILPLAIN: 65, FENCE: 66, LATTICE: 67,
};
/** Fensterarten; Reihenfolge = Tabelle im Shader. */
export const W = { CASE: 0, SMALL: 1, DOUBLE: 2, MODERN: 3, FACTORY: 4, ARCH: 5, SHOP: 6, FRENCH: 7, SECESSION: 8, DORMER: 9, WIDE: 10, OFFICE: 11, OVAL: 12, STAIR: 13, ARCHSHOP: 14 };

/** Wertrampe der Karten-Ebenen, dunkelblau (niedrig) → gelb (hoch), Helligkeit steigt gleichmäßig. */
export const OVERLAY_RAMP = ['#27408f', '#2879b0', '#38a89d', '#a4cd63', '#ffd93b'];
export const OVERLAY_NONE = '#a9abaa';

/** Schriftzüge der Geschäfte (nur Gattungsbegriffe) – Zellen 0..31 der Schildertafel, danach Hausnummern ab Zelle 32. */
export const SHOP_SIGNS = ['Bäckerei', 'Trafik', 'Café', 'Apotheke', 'Buchhandlung', 'Blumen', 'Friseur', 'Gasthaus', 'Optik', 'Weinbar', 'Konditorei', 'Fleischerei', 'Uhrmacher', 'Papier & Stift', 'Fahrräder', 'Eissalon',
  'Galerie', 'Antiquitäten', 'Feinkost', 'Schuhe', 'Mode', 'Reisebüro', 'Musikhaus', 'Schlosserei', 'Spielwaren', 'Beisl', 'Drogerie', 'Putzerei', 'Elektro', 'Teehaus', 'Greißlerei', 'Schneiderei'];
/** Tafeln auf Baugründen und Baustellen, Zellen 144..147. */
export const PLOT_SIGNS = ['Baugrund', 'Baustelle', 'Zutritt verboten', 'Hier entsteht Neues'];

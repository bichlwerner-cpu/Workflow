# Balance messen

Acht Bots spielen ganze Partien über dieselbe Fassade wie die Oberfläche (`act`, `sel`). Gleicher Startwert, gleiche Partie. Beträge sind Eigenkapital in Millionen Euro.

```
node tests/bots.mjs --seeds 12                               # Erbschaft, normal, unter einer Minute
node tests/bots.mjs --all --seeds 4 --scenario selfmade      # ein Szenario, alle drei Stufen, unter einer Minute
node tests/bots.mjs --seeds 48 --bots mixed --years 34       # wann kommt Stufe 7?
```

`--all` ohne `--scenario` rechnet alle vier Szenarien in einem Lauf und dauert entsprechend.

## Zielbild

* „Gemischt, überlegt“ erreicht Stufe 7 (25 Mio.) im Median nach 27 bis 31 Jahren.
* „Planlos“ geht oft pleite.
* „Sparefroh“ kommt voran, aber langsam.

Stand: Gemischt erreicht Stufe 7 nach 30,8 Jahren (48 Startwerte, 34 Jahre; mit 96 Startwerten 30,4). Planlos geht in 55 % der Partien pleite (100 Startwerte). Sparefroh hält nach 30 Jahren bei gut 3 Mio.

## Erbschaft, normal, 12 Startwerte

| Strategie | 10 J. | 20 J. | 30 J. (Median) | 10–90 % | Stufe 2 / 3 / 4 / 5 / 6 / 7 nach Jahren | Pleite |
|---|---|---|---|---|---|---|
| Sparefroh (ohne Kredit) | 0,59 | 1,49 | 3,04 | 2,95–3,33 | 2,3 / 7,8 / 20,5 / 29,5 / – / – | 0 % |
| Vorsichtig kaufen & halten | 1,21 | 3,89 | 11,1 | 9,34–14,3 | 1,3 / 5,3 / 12,7 / 18,5 / 28,1 / – | 0 % |
| Sanieren & vermieten | 1,46 | 6,42 | 15,7 | 12,5–21,3 | 1,1 / 3,3 / 10,3 / 14,7 / 24,1 / – | 0 % |
| Kaufen, sanieren, verkaufen | 0,75 | 3,01 | 4,15 | 3,52–9,55 | 1,9 / 7,8 / 15,6 / 20,2 / – / – | 0 % |
| Alles auf Kredit | 2,61 | 6,29 | 14,1 | 5,80–19,3 | 1,3 / 2,6 / 8,3 / 12,8 / 24,9 / – | 8 % |
| Bauträger ab Stufe 4 | 1,46 | 5,28 | 17,9 | 12,3–30,2 | 1,1 / 3,3 / 10,3 / 14,8 / 24,1 / – | 0 % |
| Gemischt, überlegt | 1,56 | 5,69 | 18,7 | 15,5–27,8 | 1,0 / 3,7 / 9,7 / 15,3 / 23,6 / – | 0 % |
| Planlos | 0,12 | 0,11 | 0,00 | 0,00–0,18 | 9,6 / – / – / – / – / – | 58 % |

Ein Strich heißt: Weniger als die Hälfte der Partien kommt in 30 Jahren so weit. Zwölf Startwerte schwanken stark. Für Feinheiten mindestens 40 nehmen, sonst misst man das Wetter.

## Alle Szenarien, Median nach 30 Jahren, 4 Startwerte (in Klammern Pleiten)

| Szenario | Stufe | Sparefroh (ohne Kredit) | Vorsichtig kaufen & halten | Sanieren & vermieten | Kaufen, sanieren, verkaufen | Alles auf Kredit | Bauträger ab Stufe 4 | Gemischt, überlegt | Planlos |
|---|---|---|---|---|---|---|---|---|---|
| inheritance | easy | 4,08 | 13,6 | 22,9 | 9,48 | 17,8 (50 %) | 21,9 | 37,1 | 0,00 (100 %) |
| inheritance | normal | 2,97 | 13,3 | 14,3 | 8,18 | 17,1 (25 %) | 18,9 | 24,6 | 0,18 (50 %) |
| inheritance | hard | 3,22 | 12,4 | 17,0 | 9,68 | 11,8 (25 %) | 28,1 | 20,0 | 0,02 (50 %) |
| selfmade | easy | 3,65 | 14,7 | 18,0 | 8,49 | 0,00 (75 %) | 18,8 | 22,6 | 0,01 (50 %) |
| selfmade | normal | 3,27 | 11,4 | 19,7 | 6,66 | 10,6 (25 %) | 12,8 | 21,4 | 0,00 (75 %) |
| selfmade | hard | 3,82 | 8,80 | 13,6 | 5,72 | 5,77 (50 %) | 14,5 | 13,1 | 0,00 (75 %) |
| ratecrisis | easy | 5,03 | 13,0 | 24,6 | 13,7 | 28,3 | 35,1 | 51,9 | 0,00 (75 %) |
| ratecrisis | normal | 4,35 | 14,0 | 18,4 | 12,4 | 17,3 (50 %) | 19,0 | 25,4 | 0,00 (100 %) |
| ratecrisis | hard | 4,45 | 11,0 | 16,0 | 5,55 | 10,9 (25 %) | 24,5 | 43,6 | 0,00 (75 %) |
| sandbox | easy | 66,5 | 219,4 | 697,1 | 454,8 | 0,00 (100 %) | 1850,4 | 1265,8 | 0,00 (100 %) |
| sandbox | normal | 42,8 | 138,2 | 382,3 | 430,9 | 0,00 (100 %) | 1284,2 | 912,4 | 0,00 (100 %) |
| sandbox | hard | 36,6 | 90,7 | 249,4 | 366,5 | 0,00 (100 %) | 955,4 | 725,1 | 0,00 (100 %) |

Vier Startwerte zeigen nur die Größenordnung. Der Sandkasten beginnt mit viel Geld und ist kein Maßstab.

## Was die Bots nicht prüfen

Kein überlegter Bot verlangt mehr als Marktmiete, keiner reißt aus Berechnung ab, und verhandelt wird immer gleich. Dafür gibt es eigene Messungen, in Kurzform als Tests in `sim.test.js`:

* **Mietniveau.** Nettoertrag über 15 Jahre, bestes Niveau = 100, freie Miete, 60 Startwerte:

| Objekt | 0,9 | 1,0 | 1,1 | 1,2 | 1,3 |
|---|---|---|---|---|---|
| Einzelwohnung (vier Bezirke) | 82–84 | 92–93 | 100 | 89–93 | 28–48 |
| Geschäftslokal (fünf Bezirke) | 84–86 | 94–97 | 100 | 75–85 | 16–23 |
| Halle | 85 | 96 | 100 | 71 | unter 0 |
| Wohnanlage (vier Bezirke) | 92 | 98 | 100 | 95–97 | 80–84 |
| Bürohaus (zwei Bezirke) | 96 | 100 | 95–97 | 79–88 | 54–68 |

  Im Altbau mit Mietdeckel ist das Niveau egal, dort begrenzt der Deckel.
* **Abriss.** Grundwert minus Abbruchkosten liegt bei keinem Haus über dem Verkehrswert (6 Startwerte, 30 Jahre, alle Häuser).
* **Verhandlung.** 60 Startwerte im Sandkasten, alle Inserate. Einmal 92 % bieten: 38 % Zusage. Ab 92 % in kleinen Schritten hinauf: 99 % Abschluss, 6,7 % Nachlass. Stur bei 90 % bleiben: nur 39 % Abschluss. „Schnelle Abwicklung“ bei jedem: 7,9 % Nachlass. Die passenden Argumente je Motiv: 10,3 % Nachlass, 94 % Abschluss.
  Bester Schlüssel ohne Barzahlung: Geldnot will es schnell, Erben und Liebhaber wollen reden, Bank, Bauträger und Spekulanten wollen Zahlen.
* **Ablöse.** Alle Mieter auszahlen und leer weiterverkaufen darf kein Geschäftsmodell sein. Fremde Mieten rücken jedes Jahr ein Stück Richtung Markt (früher standen sie still, nach 24 Jahren bei 31 bis 51 % der Marktmiete), und Mieter verlangen 40 % des Wertsprungs. Wertsprung minus Ablöse, Median über alle fremden Häuser, 4 Startwerte:

| Objekt | Start | 8 J. | 16 J. | 24 J. | 24 J. vorher |
|---|---|---|---|---|---|
| Einfamilienhaus | −7 % | −4 % | −4 % | −5 % | +17 % |
| Wohnanlage | −12 % | −7 % | −7 % | −8 % | +18 % |
| Zinshaus, Altbau | −15 % | −11 % | −10 % | −10 % | +7 % |
| Geschäftslokal | −13 % | −8 % | −7 % | −8 % | +19 % |
| Bürohaus | −11 % | −8 % | −7 % | −9 % | +13 % |

  Ein Bot, der nur das macht, kam früher in 30 Jahren auf 46,8 Mio. und 113 Verkäufe (8 Startwerte). Jetzt findet er einen einzigen Fall und geht im Median ein.
* **Erste Versteigerung.** Limit laut Vorschlag der Oberfläche, 300 Startwerte: Beim ersten Mal gewinnt man in 53 bis 57 % der Fälle, beim zweiten in 33 bis 35 %.

## Stellschrauben

| Wirkung | Ort |
|---|---|
| Preisempfindlichkeit der Mieter | `SHY`, `leaveChance` in `tenants.js` |
| Chance und Wirkung der Argumente | `ARGUMENTS` (`odds`, `drop`, `mood`) in `constants.js` |
| Zusage oder Zögern beim Angebot | `eager`, `lazy` in `makeOffer`, `deals.js` |
| Zahmer erster Termin am Gericht | `DEBUT` in `deals.js` |
| Wie rasch fremde Mieten nachziehen | `ageProperty` in `property.js` |
| Anteil der Mieter am Wertsprung | `BUYOUT_SHARE` in `tenants.js` |
| Notverkauf: Preis und Reihenfolge | `forcedPrice`, `forcedChoice` in `game.js` |
| Wie oft ein Termin am Gericht leistbar ist | `winnable` und `announceAuction` in `deals.js` |
| Zuschlag für leere Wohnungen, Wert vor dem Abriss | `valueOf`, `razeCost` in `property.js` |
| Beleihung, Aufschläge, Bonität | `BANKS` in `constants.js`, `loanOffers` in `bank.js` |
| Schwierigkeitsgrade | `DIFFICULTY` in `constants.js` |
| Kosten und Nutzen der Sanierungen | `WORKS` in `constants.js` |

Nach jeder Änderung zuerst `npm test`, dann die erste Tabelle. Wer am Zufall dreht, ändert alle Partien, auch die unbeteiligten.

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

Stand: Gemischt erreicht Stufe 7 nach 29,8 Jahren (48 Startwerte, 34 Jahre). Planlos geht in 57 % der Partien pleite (100 Startwerte). Sparefroh hält nach 30 Jahren bei knapp 4 Mio.

## Erbschaft, normal, 12 Startwerte

| Strategie | 10 J. | 20 J. | 30 J. (Median) | 10–90 % | Stufe 2 / 3 / 4 / 5 / 6 / 7 nach Jahren | Pleite |
|---|---|---|---|---|---|---|
| Sparefroh (ohne Kredit) | 0,62 | 1,56 | 3,89 | 2,65–4,93 | 2,3 / 7,3 / 19,9 / 27,5 / – / – | 0 % |
| Vorsichtig kaufen & halten | 1,14 | 4,17 | 12,6 | 9,98–14,6 | 1,3 / 5,0 / 12,0 / 18,5 / 27,3 / – | 0 % |
| Sanieren & vermieten | 1,86 | 6,92 | 22,5 | 12,5–24,6 | 1,1 / 3,4 / 9,5 / 13,7 / 22,8 / – | 0 % |
| Kaufen, sanieren, verkaufen | 0,68 | 2,37 | 5,80 | 2,89–10,0 | 2,1 / 7,4 / 17,1 / 25,4 / – / – | 8 % |
| Alles auf Kredit | 1,95 | 6,76 | 15,1 | 0,00–20,8 | 1,3 / 2,6 / 8,6 / 13,9 / 22,8 / – | 25 % |
| Bauträger ab Stufe 4 | 1,91 | 7,02 | 19,2 | 12,3–36,2 | 1,1 / 3,4 / 9,5 / 13,5 / 23,9 / – | 0 % |
| Gemischt, überlegt | 1,22 | 6,40 | 26,5 | 18,4–51,7 | 1,2 / 5,3 / 11,1 / 14,4 / 22,5 / – | 0 % |
| Planlos | 0,14 | 0,10 | 0,13 | 0,00–0,19 | 26,1 / – / – / – / – / – | 42 % |

Ein Strich heißt: Weniger als die Hälfte der Partien kommt in 30 Jahren so weit. Zwölf Startwerte schwanken stark. Für Feinheiten mindestens 40 nehmen, sonst misst man das Wetter.

## Alle Szenarien, Median nach 30 Jahren, 4 Startwerte (in Klammern Pleiten)

| Szenario | Stufe | Sparefroh (ohne Kredit) | Vorsichtig kaufen & halten | Sanieren & vermieten | Kaufen, sanieren, verkaufen | Alles auf Kredit | Bauträger ab Stufe 4 | Gemischt, überlegt | Planlos |
|---|---|---|---|---|---|---|---|---|---|
| inheritance | easy | 4,23 | 13,0 | 26,9 | 5,09 | 16,5 (50 %) | 15,8 | 39,9 | 0,00 (50 %) |
| inheritance | normal | 4,02 | 12,1 | 23,8 | 5,80 (25 %) | 17,5 (25 %) | 12,8 | 33,8 | 0,13 (25 %) |
| inheritance | hard | 3,95 | 14,3 | 20,5 | 6,42 | 15,1 (25 %) | 48,6 | 21,1 | 0,00 (75 %) |
| selfmade | easy | 3,82 | 11,7 | 23,7 | 8,90 | 16,8 | 24,2 | 42,9 | 0,00 (75 %) |
| selfmade | normal | 3,34 | 12,8 | 22,1 | 8,54 | 12,3 (25 %) | 33,5 | 24,3 | 0,00 (75 %) |
| selfmade | hard | 3,54 | 8,49 | 19,4 | 5,72 | 9,99 (25 %) | 13,1 | 29,6 | 0,00 (75 %) |
| ratecrisis | easy | 4,95 | 15,3 | 36,9 | 8,06 | 16,3 (25 %) | 22,0 | 31,7 | 0,07 (50 %) |
| ratecrisis | normal | 4,60 | 14,9 | 22,2 | 4,20 | 15,9 (50 %) | 22,4 | 30,3 | 0,00 (100 %) |
| ratecrisis | hard | 4,16 | 13,4 | 23,3 | 12,4 | 13,1 (50 %) | 18,7 | 21,1 | 0,11 (50 %) |
| sandbox | easy | 71,9 | 202,0 | 718,2 | 437,2 | 0,00 (100 %) | 1441,6 | 1433,3 | 0,00 (100 %) |
| sandbox | normal | 40,6 | 151,6 | 399,1 | 386,3 | 0,00 (100 %) | 1261,0 | 1191,5 | 0,00 (100 %) |
| sandbox | hard | 39,7 | 88,5 | 283,5 | 312,4 | 0,00 (100 %) | 966,3 | 1013,9 | 0,00 (100 %) |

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
* **Verhandlung.** Nur Angebote ab 92 %: 29 % beim ersten Mal, 98 % am Ende, im Schnitt 6 % Nachlass. Stur bei 90 % bleiben: nur 36 % Abschluss. Zwei passende Argumente: 9 % Nachlass.

## Stellschrauben

| Wirkung | Ort |
|---|---|
| Preisempfindlichkeit der Mieter | `SHY`, `leaveChance` in `tenants.js` |
| Chance und Wirkung der Argumente | `ARGUMENTS` (`odds`, `drop`, `mood`) in `constants.js` |
| Zusage oder Zögern beim Angebot | `eager`, `lazy` in `makeOffer`, `deals.js` |
| Wie oft ein Termin am Gericht leistbar ist | `winnable` und `announceAuction` in `deals.js` |
| Zuschlag für leere Wohnungen, Wert vor dem Abriss | `valueOf`, `razeCost` in `property.js` |
| Beleihung, Aufschläge, Bonität | `BANKS` in `constants.js`, `loanOffers` in `bank.js` |
| Schwierigkeitsgrade | `DIFFICULTY` in `constants.js` |
| Kosten und Nutzen der Sanierungen | `WORKS` in `constants.js` |

Nach jeder Änderung zuerst `npm test`, dann die erste Tabelle. Wer am Zufall dreht, ändert alle Partien, auch die unbeteiligten.

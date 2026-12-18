# Pokrytí dat TerraGuide 0.2.1

Aplikace má 13 balíčků. Každý obsahuje mapu vybraného území, místa s českým a anglickým popisem, praktické služby a pěší síť. Pokrytí všech oblastí je **částečné**. Katalog 50 751 sídel umožňuje vyhledávání i mimo balíčky. Tam mapa závisí na dostupnosti online dlaždic OpenFreeMap.

**Turistické trasy** zobrazuje online služba Waymarked Trails podle dat OpenStreetMap. Pro tisk, výpadky připojení a offline použití má 11 oblastí místní pěší trasy. Jde o čtyři české výřezy, Řím, Paříž, Barcelonu, Vídeň, Londýn, Tokio a ostrov Sal. Výřez Sal obsahuje okruh u solných polí Pedra de Lume. Samostatné balíčky Santa Maria a New York vrstvu místních tras nemají. [Vrstevnice](contours.md) jsou dostupné v Krkonoších.

| Oblast | Popisy | Služby | WC celkem | Lavičky | Pitná voda dle OSM | MB offline | Stav služeb a cest |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Praha | 21 | 33918 | 398 | 7364 | 227 | 20,11 | 2026-12-13 |
| Český Krumlov | 7 | 2774 | 51 | 607 | 8 | 2,86 | 2026-12-13 |
| Karlštejn | 6 | 535 | 10 | 64 | 6 | 1,35 | 2026-12-13 |
| Krkonoše | 7 | 4463 | 63 | 331 | 20 | 7,96 | 2026-12-13 |
| Řím | 8 | 22441 | 209 | 1621 | 867 | 15,95 | 2026-12-13 |
| Paříž | 8 | 80971 | 1487 | 11804 | 1017 | 36,21 | 2026-12-12 |
| Barcelona | 8 | 40253 | 414 | 3443 | 1207 | 21,12 | 2026-12-12 |
| Vídeň | 8 | 44070 | 532 | 10078 | 729 | 16,89 | 2026-12-12 |
| Londýn | 8 | 37641 | 779 | 3973 | 146 | 22,90 | 2026-12-12 |
| Santa Maria | 6 | 502 | 25 | 63 | 1 | 0,54 | 2026-12-14 |
| Sal | 6 | 749 | 32 | 69 | 2 | 0,94 | 2026-12-14 |
| Tokio | 8 | 42694 | 936 | 1586 | 309 | 25,09 | 2026-12-12 |
| New York | 9 | 33211 | 491 | 5124 | 338 | 14,62 | 2026-12-12 |

**Celkem** je připraveno 110 redakčních popisů, 344 222 záznamů služeb a 5 427 záznamů WC. Služby zahrnují i přechody a schody. Všech 502 záznamů ze Santa Marie je také na mapě Salu, proto je různých identifikátorů služeb 343 720. Jeden provoz může poskytovat více služeb. Pěší sítě včetně překryvů mají 1 207 794 uzlů a 1 382 450 hran. Další zájmové body z vektorových dlaždic závisejí na výřezu a nemají vždy vlastní popis.

Sloupec WC zahrnuje i zařízení s omezeným nebo neznámým přístupem. Výchozí filtr vrátí 4 220 záznamů, z toho 1 103 s výslovně veřejným přístupem. Nezávislý filtr bezplatnosti vrátí 1 361 záznamů. Značka pitné vody vychází z údajů OSM. Na místě ověřte aktuální stav.

Podkladové mapy zachycují stav z 16. listopadu 2026. Údaje služeb a sítí pocházejí z pozdějších výřezů OSM. V Krkonoších jsou podrobné vrstvy omezené především na českou stranu. Velikosti v tabulce počítají všechny soubory oblasti před kompresí. Aplikace se společnými daty při instalaci ukládá ještě přibližně 4 MB. Některé soubory již mohou být v zařízení.

[Hranice výřezů](../public/data/v1/regions.json) · [Podrobné počty a filtry](services.md) · [Zdroje a sítě](mobility.md) · [Kontrola původu památek](attractions.md) · [Offline použití](offline.md)

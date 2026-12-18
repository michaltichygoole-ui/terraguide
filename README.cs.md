# TerraGuide

**Turistické mapy a plánování výletů · 0.2.1** · [English](README.md) · [GitHub Pages](https://michaltichygoole-ui.github.io/terraguide/) · [Uživatelský návod](docs/guide.cs.md)

Vyberte cíl výletu nebo načtěte trasu GPX. Seřaďte si místa, která chcete navštívit, a stáhněte si mapu s průvodcem. Čísla u jednotlivých míst se shodují v mapě i v textu. Editor funguje přímo v prohlížeči bez registrace, klíče k API nebo placené služby umělé inteligence.

![Editor TerraGuide s očíslovanými památkami v Praze](public/preview.png)

## První mapa

1. Vyhledejte město nebo památku, případně zadejte souřadnice ve tvaru `50.0873, 14.414`. Můžete také načíst trasu GPX, vybrat obdélník na mapě nebo povolit přístup k poloze.
2. Zvolte typ mapy a poloměr. Pro centrum Prahy zkuste **Městskou mapu**, pro okolí Karlštejna **Pěší turistiku**. V části **Pokročilé nastavení** zvolíte jazyk mapy nezávisle na jazyku rozhraní. V obou případech máte na výběr češtinu a angličtinu.
3. Na kartě **Místa** upravte pořadí zastávek nebo některé odeberte. Můžete přidat vlastní bod s poznámkou nebo přesunout popisek. Tlačítko **Náhled** ukáže rozvržení pro tisk.
4. Přes **Exportovat** stáhnete mapu ve formátu PDF, PNG nebo JPEG. Volba **Průvodce** vytvoří PDF s podrobnější mapou a popisy míst. Do souborů GeoJSON, GPX a KML se ukládají vybrané body a úseky importované trasy i vypočtené pěší cesty.

V části **Moje mapy** si uložte projekt do zařízení nebo stáhněte zálohu ve formátu JSON. Pro výlet bez připojení si zvlášť stáhněte podklady dané oblasti a před odjezdem vyzkoušejte požadovaný výřez. Sdílený odkaz i QR kód obsahují cíl a souřadnice středu mapy. Vlastní body, poznámky a průběh trasy GPX zůstávají mimo odkaz. [Sdílení](docs/storage.md) · [Použití offline](docs/offline.md) · [Soukromí](PRIVACY.md)

## Vyzkoušejte plánování výletu

- V **Nastavení → Výběr míst** zvolte jednu z pěti úrovní atraktivity a spojte třeba zájmy **Milovník historie** a **Fotograf**. V detailu památky rozbalte [TerraGuide Score](docs/ranking.md). Tlačítkem **Připnout** si ji ponecháte ve výběru i při přísnějším filtru.
- Otevřete [Řím](https://michaltichygoole-ui.github.io/terraguide/#rome), zvolte **Naplánovat výlet**, vyplňte tři dny a denní limity. Stiskněte **Sestavit itinerář**. Zkontrolujte nezařazená místa, prohlédněte si **Trasu dne** nebo stáhněte **Průvodce PDF**. [Jak plánovač počítá trasu](docs/itineraries.md)
- V **Co je poblíž?** zkuste v Praze filtr **Pouze bezplatné WC**. Zobrazte si také lavičky nebo pitnou vodu. [Praktické služby](docs/services.md) mají [vlastní značky](docs/cartography.md) a neubírají místa památkám.

## Ukázkové mapy a pokrytí

**PDF z verze 0.2.0** · [Praha A4](https://michaltichygoole-ui.github.io/terraguide/examples/v2/prague.pdf) · [Praha se službami a WC](https://michaltichygoole-ui.github.io/terraguide/examples/v2/prague-services.pdf) · [Řím na tři dny](https://michaltichygoole-ui.github.io/terraguide/examples/v2/rome-guide.pdf) · [Vídeň pro seniory](https://michaltichygoole-ui.github.io/terraguide/examples/v2/vienna-senior.pdf) · [Barcelona s dětmi](https://michaltichygoole-ui.github.io/terraguide/examples/v2/barcelona-family.pdf) · [Santa Maria](https://michaltichygoole-ui.github.io/terraguide/examples/v2/santa-maria.pdf) · [Ostrov Sal](https://michaltichygoole-ui.github.io/terraguide/examples/v2/sal.pdf) · [Krkonoše](https://michaltichygoole-ui.github.io/terraguide/examples/v2/krkonose.pdf)

Tyto ukázky vznikly z místních balíčků bez připojení k externím mapovým službám. Pokrytí je částečné. Níže najdete i původní ukázky z verze 0.1.0.


[Mapa Prahy v PDF](public/examples/prague.pdf) · [Průvodce Prahou v PDF](public/examples/prague-guide.pdf) · [Mapa Prahy v PNG](public/examples/prague.png)

Odkazy v tabulce vedou na jednotlivé mapy v PDF. Každý balíček pokrývá vybraný výřez kolem cíle. Celkem zde najdete 110 zajímavostí se stručným popisem v obou jazycích a odkazem na zdroj.

| Oblast | Ukázky v PDF | Další vrstvy |
| --- | --- | --- |
| Praha a střední Čechy | [Praha](public/examples/prague.pdf) · [Karlštejn](public/examples/karlstejn.pdf) | Turistické trasy, rozcestníky a vybrané linky PID |
| Jižní Čechy a Krkonoše | [Český Krumlov](public/examples/cesky-krumlov.pdf) · [Krkonoše na české straně](public/examples/krkonose.pdf) | Turistické trasy a rozcestníky |
| Další evropská města | [Řím](public/examples/rome.pdf) · [Paříž](public/examples/paris.pdf) · [Barcelona](public/examples/barcelona.pdf) · [Vídeň](public/examples/vienna.pdf) · [Londýn](public/examples/london.pdf) | Zastávky podle dostupnosti v OSM |
| Mimo Evropu | [Santa Maria na ostrově Sal](public/examples/santa-maria.pdf) · [Tokio](public/examples/tokyo.pdf) · [New York](public/examples/new-york.pdf) | Zastávky podle dostupnosti v OSM |

V [místním indexu](docs/search.md) lze vyhledat 50 751 sídel. Mimo 13 připravených oblastí může editor načíst vektorové dlaždice online z OpenFreeMap. Podrobnost mapy i nabídka zajímavostí se liší podle místa. [Mapové podklady](docs/data.md) zabírají přibližně 95 MB. [Služby a pěší sítě](docs/mobility.md) přidávají 94 MB před kompresí. Síť pro výpočet trasy se načte až na vyžádání. Ve 13 balíčcích je dohromady 344 222 záznamů služeb včetně překryvu Santa Marie a ostrova Sal.

### Turistické trasy a tisk ve verzi 0.2.1

- V části **Nastavení → Vrstvy mapy** zapněte **Turistické trasy**. Na telefonu je přepínač také vpravo na mapě. [Waymarked Trails](https://hiking.waymarkedtrails.org/) zobrazuje online pěší trasy po celém světě podle pokrytí v OpenStreetMap. Prohlížeč si ruční volbu pamatuje. Pro tisk a offline použití slouží [místní trasy v 11 oblastech](docs/data-coverage.md).
- V [Krkonoších](https://michaltichygoole-ui.github.io/terraguide/#krkonose) zkuste [vrstevnice](docs/contours.md) a export **Vektorový atlas 2 × 2 v PDF**. Získáte přehled a čtyři podrobné listy s desetiprocentním překryvem. Pro jednu mapu zvolte **Vektorová mapa v PDF**. Oba výstupy mají rejstřík. Používají latinku a vynechávají ilustrace, značky služeb a QR kód.
- Do [plánu výletu](docs/itineraries.md) lze zadat ověřenou otevírací dobu a dny v týdnu. Plán počítá s čekáním i návštěvami přes půlnoc. Mimořádné uzavírky ani svátky automaticky nezjišťuje.

### Omezení

- Výpočet pěších tras využívá dostupné cesty v jednom regionu. Přístupy k síti jsou odhady vzdušnou čarou. Bez pěší sítě nelze ověřit denní limit chůze. Před cestou ověřte vstupy, otevírací dobu a průchodnost.
- Výchozí data PID platí od 14. do 27. prosince 2026. Mapa zobrazuje vybrané průběhy linek. Vzdálenosti k zastávkám jsou vzdušnou čarou. Aktuální spoje ověřte u [PID](https://pid.cz/). Živé odjezdy nejsou k dispozici.
- Výchozí formát je A4 při 300 DPI. Základní mapu v PDF tvoří rastrový obraz vykreslený z vektorových dat ve zvoleném rozlišení. Kvůli limitu 42 megapixelů na stránku lze A0 vytvořit při 150 DPI. Pokud tiskový výřez přesahuje staženou oblast, připojte se k internetu nebo zmenšete poloměr.

[Měření rychlosti výběru](docs/performance.md) · [Aktualizace dat](docs/mobility.md) · [Přehled změn](CHANGELOG.md)

## Místní spuštění

Použijte Node.js 24 a npm. Repozitář už obsahuje připravená data.

```sh
git clone https://github.com/michaltichygoole-ui/terraguide.git
cd terraguide
npm ci
npm run dev
```

Otevřete adresu, kterou vypíše Vite. Pro ověření režimu offline spusťte `npm run build` a poté `npm run preview` na localhostu. Příkaz `npm run lint` zkontroluje kód a `npm test` spustí jednotkové testy aplikace. Po sestavení lze s nainstalovaným Chromium pro Playwright spustit `npm run samples` a vygenerovat osm PDF do `dist/examples/v2/`. Úplná kontrola využívá také Python 3.12 a Playwright.

- [Architektura aplikace](docs/architecture.md) · [Naměřený výkon](docs/operations.md#measured-performance)
- [Sestavení, testování, publikace na GitHub Pages a návrat k předchozí verzi](docs/operations.md)
- [Dávkové generování z příkazové řádky nebo přes GitHub Actions](docs/batch.md)
- [Přidání oblasti](docs/data.md) · [Zpracování GTFS a turistických tras](docs/transport.md) · [Zdroje popisů památek](docs/attractions.md)
- [Geografické formáty](docs/exchange.md) · [Jak přispět](CONTRIBUTING.md) · [Bezpečnost](SECURITY.md)

## Zdroje a licence

[Licence Apache 2.0](LICENSE) se vztahuje na původní kód, ilustrace a autorské texty. Mapová data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) pod licencí ODbL 1.0 pocházejí z [OpenFreeMap](https://openfreemap.org/), [Geofabriku](https://www.geofabrik.de/), [BBBike](https://download.bbbike.org/osm/bbbike/) a [OpenStreetMap Italia](https://osmit-estratti.wmcloud.org/). Schéma [© OpenMapTiles](https://openmaptiles.org/), upravený index [GeoNames](https://www.geonames.org/) a upravená dopravní data [ROPID](https://pid.cz/o-systemu/opendata/) podléhají licenci [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Strukturovaná data z [Wikidat](https://www.wikidata.org/) jsou dostupná pod CC0.

[Licence dat](DATA_LICENSES.md) · [Uvádění zdrojů](ATTRIBUTION.md) · [Licence knihoven a písem](public/licenses/THIRD_PARTY.txt)

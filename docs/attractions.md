# Editorial guide entries

[The catalogue](../src/sights.ts) supplies 110 places in the 13 example regions, with 15–30 words in each of Czech and English. Prague has 21 entries, including the castle complex and the distinct cathedral inside it. The list is selective. A missing place says nothing about its importance or public access. New destinations need their own editorial review to gain this level of detail.

Each entry contains a stable source identifier, a region ID from [areas.json](../scripts/build_data/areas.json), WGS84 longitude then latitude in decimal degrees, a map category, local and English display names, two original descriptions, a source link and the date of the source check. Local names use Latin script, including romanised Japanese names. Categories group sites for display. For example, `church` covers places of worship and `castle` includes palaces.

The marker indicates a representative location. For parks, mountains, quarries and large buildings, it may fall away from the visitor entrance or outside publicly accessible land. Check local access restrictions, trail closures and visitor information independently.

## Provenance and reuse

- Records beginning with `Q` use [Wikidata](https://www.wikidata.org/) structured facts, including property [P625](https://www.wikidata.org/wiki/Property:P625) for coordinates, under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). The catalogue rounds positions to at most six decimal places and takes the first listed coordinate when there are equivalent points for the same object.
- Three Santa Maria records and six Sal records beginning with `n` or `w` use OpenStreetMap nodes or ways. The ways use point labels from the OpenFreeMap tile snapshot. Feature identity and tags were checked against the OSM API. Keep **© OpenStreetMap contributors** and the [Open Database Licence notice](https://www.openstreetmap.org/copyright) with OSM-derived data. Tile credits also include [OpenFreeMap](https://openfreemap.org/) and [© OpenMapTiles](https://openmaptiles.org/).
- Original guide prose is covered by the project's [Apache 2.0 licence](../LICENSE). Wikipedia links below document the factual background. The project includes no article extracts, translated passages or photographs.
- The initial source check took place on 14 December 2026. A record’s `date` identifies retrieval, independent of the upstream revision date and the build date. The app can read these records offline. Following source links requires internet access.

## Updating an entry

1. Confirm the location and identity on the linked record. Keep the existing ID if the place has only changed its name. Check nearby records for aliases or duplicates. Preserve distinct structures even when one sits inside another.
2. Write the brief in each language using verified facts. Avoid opening hours, fares, rankings and assumptions about accessibility. Update the cited revision below. Set the last argument to `place` to the new check date for that record, passing the source URL before it. Leave unchanged records at their previous dates.
3. Run the tests and refresh the [regional JSON copies](../public/data/v1/attractions/) and checksums from the repository root using the dependencies in the [data build instructions](data.md).

```sh
npm test -- tests/sights.test.ts
python3 scripts/build_data/update.py --index
python3 scripts/build_data/validate.py
```

The tests use only local data. They check source identity and dates, coverage, coordinate order, proximity, duplicate IDs and bilingual text length. Historical claims require editorial review.

## Source records

The table links to the historical source versions consulted for this release. The app links to current records so readers can see corrections. Each background link identifies the edition used to check context. Localised narratives in the application were written independently.

### Praha

| Place | Location record | Background |
| --- | --- | --- |
| Pražský hrad | [Q193369](https://www.wikidata.org/w/index.php?title=Q193369&oldid=2581049623) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389485263) |
| Karlův most | [Q204871](https://www.wikidata.org/w/index.php?title=Q204871&oldid=2563019049) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387182938) |
| Staroměstský orloj | [Q729370](https://www.wikidata.org/w/index.php?title=Q729370&oldid=2574344807) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1367158559) |
| Národní divadlo | [Q732697](https://www.wikidata.org/w/index.php?title=Q732697&oldid=2569296588) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391248013) |
| Petřínská rozhledna | [Q12256](https://www.wikidata.org/w/index.php?title=Q12256&oldid=2553713304) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1369531546) |
| Rudolfinum | [Q1130137](https://www.wikidata.org/w/index.php?title=Q1130137&oldid=2577627508) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388620732) |
| Prašná brána | [Q1488700](https://www.wikidata.org/w/index.php?title=Q1488700&oldid=2551191351) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387091299) |
| Staronová synagoga | [Q443107](https://www.wikidata.org/w/index.php?title=Q443107&oldid=2532043159) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1366922994) |
| Kostel sv. Mikuláše | [Q2420392](https://www.wikidata.org/w/index.php?title=Q2420392&oldid=2570083682) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1379903429) |
| Tančící dům | [Q244816](https://www.wikidata.org/w/index.php?title=Q244816&oldid=2517605177) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1366423938) |
| Katedrála sv. Víta | [Q5949](https://www.wikidata.org/w/index.php?title=Q5949&oldid=2556004133) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387185552) |
| Národní muzeum | [Q188112](https://www.wikidata.org/w/index.php?title=Q188112&oldid=2578911288) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1382234087) |
| Staroměstské náměstí | [Q421678](https://www.wikidata.org/w/index.php?title=Q421678&oldid=2581022207) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1303256384) |
| Museum Kampa | [Q2139553](https://www.wikidata.org/w/index.php?title=Q2139553&oldid=2578911333) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1380713396) |
| Valdštejnský palác | [Q569877](https://www.wikidata.org/w/index.php?title=Q569877&oldid=2553186564) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389962239) |
| Týnský chrám | [Q1453427](https://www.wikidata.org/w/index.php?title=Q1453427&oldid=2569609148) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387176792) |
| Lennonova zeď | [Q1630131](https://www.wikidata.org/w/index.php?title=Q1630131&oldid=2556207229) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387682369) |
| Klementinum | [Q1100429](https://www.wikidata.org/w/index.php?title=Q1100429&oldid=2581869051) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387136620) |
| Starý židovský hřbitov | [Q438026](https://www.wikidata.org/w/index.php?title=Q438026&oldid=2531441310) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1367815005) |
| Obecní dům | [Q2334312](https://www.wikidata.org/w/index.php?title=Q2334312&oldid=2562512807) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1364544012) |
| Strahovský klášter | [Q969482](https://www.wikidata.org/w/index.php?title=Q969482&oldid=2510773151) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1380511735) |

### Český Krumlov

| Place | Location record | Background |
| --- | --- | --- |
| Hrad a zámek Český Krumlov | [Q2164919](https://www.wikidata.org/w/index.php?title=Q2164919&oldid=2552211747) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1378879655) |
| Kostel sv. Víta | [Q6837188](https://www.wikidata.org/w/index.php?title=Q6837188&oldid=2570709832) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26419065) |
| Plášťový most | [Q732091](https://www.wikidata.org/w/index.php?title=Q732091&oldid=2578933703) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26355815) |
| Egon Schiele Art Centrum | [Q1298884](https://www.wikidata.org/w/index.php?title=Q1298884&oldid=2505117608) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1343804571) |
| Otáčivé hlediště | [Q12043334](https://www.wikidata.org/w/index.php?title=Q12043334&oldid=2529722630) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26355056) |
| Regionální muzeum | [Q38076930](https://www.wikidata.org/w/index.php?title=Q38076930&oldid=2579539764) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26419807) |
| Minoritský klášter | [Q23803439](https://www.wikidata.org/w/index.php?title=Q23803439&oldid=2504959603) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26475531) |

### Karlštejn

| Place | Location record | Background |
| --- | --- | --- |
| Hrad Karlštejn | [Q266698](https://www.wikidata.org/w/index.php?title=Q266698&oldid=2563937724) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388853347) |
| Dub sedmi bratří | [Q11832197](https://www.wikidata.org/w/index.php?title=Q11832197&oldid=1901567654) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=23285894) |
| Budňanská skála | [Q13398619](https://www.wikidata.org/w/index.php?title=Q13398619&oldid=1434490857) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26465595) |
| Velká Amerika | [Q7919095](https://www.wikidata.org/w/index.php?title=Q7919095&oldid=2264293269) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1368805400) |
| Malá Amerika | [Q12035037](https://www.wikidata.org/w/index.php?title=Q12035037&oldid=2548034734) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=25905044) |
| Lom Mexiko | [Q12036493](https://www.wikidata.org/w/index.php?title=Q12036493&oldid=2264293084) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=25506901) |

### Krkonoše

| Place | Location record | Background |
| --- | --- | --- |
| Sněžka | [Q617511](https://www.wikidata.org/w/index.php?title=Q617511&oldid=2576105811) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388963645) |
| Luční bouda | [Q132423](https://www.wikidata.org/w/index.php?title=Q132423&oldid=2504981566) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26330313) |
| Obří důl | [Q2013287](https://www.wikidata.org/w/index.php?title=Q2013287&oldid=2504748975) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=24588297) |
| Úpské rašeliniště | [Q11087134](https://www.wikidata.org/w/index.php?title=Q11087134&oldid=2491575708) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=23252354) |
| Luční hora | [Q1767298](https://www.wikidata.org/w/index.php?title=Q1767298&oldid=2485969516) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1357007340) |
| Studniční hora | [Q2358834](https://www.wikidata.org/w/index.php?title=Q2358834&oldid=2448302722) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1378149041) |
| Růžová hora | [Q9325939](https://www.wikidata.org/w/index.php?title=Q9325939&oldid=2575255136) | [cs.wiki](https://cs.wikipedia.org/w/index.php?oldid=26281451) |

### Roma

| Place | Location record | Background |
| --- | --- | --- |
| Colosseo | [Q10285](https://www.wikidata.org/w/index.php?title=Q10285&oldid=2579515553) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388013830) |
| Foro Romano | [Q180212](https://www.wikidata.org/w/index.php?title=Q180212&oldid=2578219691) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388851911) |
| Pantheon | [Q99309](https://www.wikidata.org/w/index.php?title=Q99309&oldid=2572500776) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390024899) |
| Fontana di Trevi | [Q185382](https://www.wikidata.org/w/index.php?title=Q185382&oldid=2569200011) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391077648) |
| Piazza Navona | [Q463400](https://www.wikidata.org/w/index.php?title=Q463400&oldid=2578219934) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1382260943) |
| Castel Sant’Angelo | [Q486382](https://www.wikidata.org/w/index.php?title=Q486382&oldid=2573707884) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388195614) |
| Vittoriano | [Q506234](https://www.wikidata.org/w/index.php?title=Q506234&oldid=2564765939) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1383798392) |
| Circo Massimo | [Q207808](https://www.wikidata.org/w/index.php?title=Q207808&oldid=2513533364) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1380672790) |

### Paris

| Place | Location record | Background |
| --- | --- | --- |
| Musée du Louvre | [Q19675](https://www.wikidata.org/w/index.php?title=Q19675&oldid=2582168055) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390898800) |
| Notre-Dame de Paris | [Q2981](https://www.wikidata.org/w/index.php?title=Q2981&oldid=2574183273) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388147215) |
| Sainte-Chapelle | [Q193193](https://www.wikidata.org/w/index.php?title=Q193193&oldid=2573936105) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390139974) |
| Musée d’Orsay | [Q23402](https://www.wikidata.org/w/index.php?title=Q23402&oldid=2581606531) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387482633) |
| Pont Neuf | [Q335277](https://www.wikidata.org/w/index.php?title=Q335277&oldid=2579274217) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1369586464) |
| Jardin des Tuileries | [Q818517](https://www.wikidata.org/w/index.php?title=Q818517&oldid=2557774621) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1373554007) |
| Tour Eiffel | [Q243](https://www.wikidata.org/w/index.php?title=Q243&oldid=2582093214) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391414622) |
| Palais Garnier | [Q187840](https://www.wikidata.org/w/index.php?title=Q187840&oldid=2574066595) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1372204400) |

### Barcelona

| Place | Location record | Background |
| --- | --- | --- |
| Sagrada Família | [Q48435](https://www.wikidata.org/w/index.php?title=Q48435&oldid=2577816419) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390439705) |
| Casa Batlló | [Q461371](https://www.wikidata.org/w/index.php?title=Q461371&oldid=2564387979) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390642082) |
| Catedral de Barcelona | [Q17155](https://www.wikidata.org/w/index.php?title=Q17155&oldid=2561403915) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391415690) |
| Palau de la Música Catalana | [Q327940](https://www.wikidata.org/w/index.php?title=Q327940&oldid=2578309242) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1385417118) |
| Casa Milà | [Q207870](https://www.wikidata.org/w/index.php?title=Q207870&oldid=2570280602) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1379162007) |
| Santa Maria del Mar | [Q908802](https://www.wikidata.org/w/index.php?title=Q908802&oldid=2573041663) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391412838) |
| Arc de Triomf | [Q631075](https://www.wikidata.org/w/index.php?title=Q631075&oldid=2545373667) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1383290184) |
| Park Güell | [Q212867](https://www.wikidata.org/w/index.php?title=Q212867&oldid=2578308654) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1358426359) |

### Wien

| Place | Location record | Background |
| --- | --- | --- |
| Stephansdom | [Q5943](https://www.wikidata.org/w/index.php?title=Q5943&oldid=2565136867) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389600753) |
| Hofburg | [Q46242](https://www.wikidata.org/w/index.php?title=Q46242&oldid=2574358833) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390411211) |
| Wiener Staatsoper | [Q209937](https://www.wikidata.org/w/index.php?title=Q209937&oldid=2568006069) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389584297) |
| Kunsthistorisches Museum | [Q95569](https://www.wikidata.org/w/index.php?title=Q95569&oldid=2580623929) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1381301412) |
| Karlskirche | [Q408847](https://www.wikidata.org/w/index.php?title=Q408847&oldid=2568923419) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389599624) |
| Albertina | [Q371908](https://www.wikidata.org/w/index.php?title=Q371908&oldid=2580623351) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389467579) |
| Belvedere | [Q211818](https://www.wikidata.org/w/index.php?title=Q211818&oldid=2570227220) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391404990) |
| Hundertwasserhaus | [Q493126](https://www.wikidata.org/w/index.php?title=Q493126&oldid=2513533631) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1351150690) |

### London

| Place | Location record | Background |
| --- | --- | --- |
| Big Ben | [Q41225](https://www.wikidata.org/w/index.php?title=Q41225&oldid=2572194131) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1382333981) |
| Westminster Abbey | [Q5933](https://www.wikidata.org/w/index.php?title=Q5933&oldid=2582089803) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1386751812) |
| London Eye | [Q160659](https://www.wikidata.org/w/index.php?title=Q160659&oldid=2564276295) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390130533) |
| Buckingham Palace | [Q42182](https://www.wikidata.org/w/index.php?title=Q42182&oldid=2535771261) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390077033) |
| Trafalgar Square | [Q129143](https://www.wikidata.org/w/index.php?title=Q129143&oldid=2572614343) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389037380) |
| British Museum | [Q6373](https://www.wikidata.org/w/index.php?title=Q6373&oldid=2577116888) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391265116) |
| National Gallery | [Q180788](https://www.wikidata.org/w/index.php?title=Q180788&oldid=2578470288) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391115720) |
| St Paul’s Cathedral | [Q173882](https://www.wikidata.org/w/index.php?title=Q173882&oldid=2577884247) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391106611) |

### Santa Maria

| Place | Location record | Background |
| --- | --- | --- |
| Praia de Santa Maria | [Q55630355](https://www.wikidata.org/w/index.php?title=Q55630355&oldid=2578700685) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1340719445) |
| Ponta de Vera Cruz | [Q48803897](https://www.wikidata.org/w/index.php?title=Q48803897&oldid=1774907109) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1340719299) |
| Museu do Sal | [n7047327965](https://www.openstreetmap.org/node/7047327965/history/3) | [Instituto do Património Cultural](https://ipc.cv/museus/museu-do-sal/) |
| Salinas de Santa Maria | [Q30591417](https://www.wikidata.org/w/index.php?title=Q30591417&oldid=2508329440) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1359500841) |
| Historic Salt Scales | [w197843510](https://www.openstreetmap.org/way/197843510/history/1) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390222101) |
| Nossa Senhora das Dores | [w197894638](https://www.openstreetmap.org/way/197894638/history/5) | Mapped building, denomination and place name |

### 東京

| Place | Location record | Background |
| --- | --- | --- |
| Kōkyo | [Q500681](https://www.wikidata.org/w/index.php?title=Q500681&oldid=2582143871) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391320727) |
| Tōkyō-eki | [Q283196](https://www.wikidata.org/w/index.php?title=Q283196&oldid=2582135407) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388922101) |
| Hibiya Kōen | [Q1378533](https://www.wikidata.org/w/index.php?title=Q1378533&oldid=2568722817) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1357298477) |
| Kabuki-za | [Q3082575](https://www.wikidata.org/w/index.php?title=Q3082575&oldid=2556816444) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1372208797) |
| Tōkyō Kokusai Fōramu | [Q1359892](https://www.wikidata.org/w/index.php?title=Q1359892&oldid=2534554304) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1373889193) |
| Mitsubishi Ichigōkan Bijutsukan | [Q3815458](https://www.wikidata.org/w/index.php?title=Q3815458&oldid=2514184149) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1363329575) |
| Tōkyō Tawā | [Q183536](https://www.wikidata.org/w/index.php?title=Q183536&oldid=2582127327) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390077967) |
| Tōkyō Takarazuka Gekijō | [Q1134652](https://www.wikidata.org/w/index.php?title=Q1134652&oldid=2519413465) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1372244526) |

### New York

| Place | Location record | Background |
| --- | --- | --- |
| Empire State Building | [Q9188](https://www.wikidata.org/w/index.php?title=Q9188&oldid=2581741867) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387996123) |
| Times Square | [Q11259](https://www.wikidata.org/w/index.php?title=Q11259&oldid=2576121133) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1391135268) |
| Grand Central Terminal | [Q11290](https://www.wikidata.org/w/index.php?title=Q11290&oldid=2581631025) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388592191) |
| Rockefeller Center | [Q11277](https://www.wikidata.org/w/index.php?title=Q11277&oldid=2579390227) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388037076) |
| Bryant Park | [Q995174](https://www.wikidata.org/w/index.php?title=Q995174&oldid=2542031906) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1389922649) |
| New York Public Library | [Q7013887](https://www.wikidata.org/w/index.php?title=Q7013887&oldid=2532394125) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387408134) |
| Chrysler Building | [Q11274](https://www.wikidata.org/w/index.php?title=Q11274&oldid=2582366186) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1388334718) |
| Museum of Modern Art | [Q188740](https://www.wikidata.org/w/index.php?title=Q188740&oldid=2574460585) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1390240735) |
| St Patrick’s Cathedral | [Q624556](https://www.wikidata.org/w/index.php?title=Q624556&oldid=2581741964) | [en.wiki](https://en.wikipedia.org/w/index.php?oldid=1387447472) |

## Sal island overview

Coordinates and geographic descriptions use the [Cape Verde OSM extract](https://download.geofabrik.de/africa/cape-verde.html) from 14 December 2026. Distances are straight-line estimates.

- Blue Eye, Buracona · [n1526774017](https://www.openstreetmap.org/node/1526774017)
- Salinas Visitor Center · [n13671866782](https://www.openstreetmap.org/node/13671866782)
- Monte Curral · [n335312545](https://www.openstreetmap.org/node/335312545)
- Monte Grande · [n335299120](https://www.openstreetmap.org/node/335299120)
- Farol de Fiúra · [n2505893738](https://www.openstreetmap.org/node/2505893738)
- Monte Leão · [n335300807](https://www.openstreetmap.org/node/335300807)

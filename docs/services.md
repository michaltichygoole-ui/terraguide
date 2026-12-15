# Practical services and nearby search

Open **What’s nearby?** to see toilets around the map centre. The first menu also offers numbered sights. GPS uses the device location after the browser's permission check. The search stays within the loaded area, even if the device is elsewhere. The category selector includes benches, pharmacies, transit stops, shelters, playgrounds, food, cash machines and other mapped facilities. Under **Details and source**, check coordinates, the original OpenStreetMap object and available tags.

**Layer on map** displays the category with its own symbols. **Pin** keeps an individual service visible when its category is switched off. **Hide service** removes it from the service results and the layer. Restore all hidden services from **Filters and access**. These changes do not use any of the numbered attraction slots. **Add stop** explicitly creates a personal, numbered point in the project. Its description is a snapshot of the service details. Recalculate the trip after adding such a stop.

## Reading the results

- The default toilet list can include places with unknown access. It excludes explicitly restricted and customer-only toilets. Enable customer toilets separately or require explicitly public access. A toilet inside a business needs its own tags to confirm its fee, access, wheelchair status and hours. Missing or contradictory fee details do not qualify for the free filter. Limited wheelchair access does not qualify as accessible.
- The opening filter applies to the list. It starts with the local date and time in each packaged area's IANA time zone. Input is interpreted as destination wall time. The conservative parser supports `24/7`, daily times, weekday ranges, overnight hours and disjoint weekly rules. Ambiguous rules, holiday exceptions, solar times and missing hours are excluded. Verify opening and access on arrival.
- Drinking water requires `amenity=drinking_water` or `drinking_water=yes` with no contrary or conditional tag. The **All water sources** category also shows conditional, non-potable and unverified sources. A tap, fountain or spring by itself gives no evidence of safe drinking water. Source tags do not establish current water quality.
- The wheelchair filter applies to the facility. **Avoid steps** applies to the walking graph and excludes flagged stairs and difficult edges. Neither establishes a step-free door-to-door connection.
- Where available, the [pedestrian network](itineraries.md) sorts connected services first. An estimate can include a straight-line link of up to 75 m to the network at either end. The downloadable GPX contains the network section only. Disconnected results show straight-line distances. The map can miss paths, opening restrictions and entrances.
- With an itinerary path or imported GPX, select **Along the route**. The corridor measures geometric distance to track segments in metres. Disconnected legs are never joined. Network detours use a two-way path back to a sampled route vertex, which can differ from the geometrically closest position. Rest intervals select one recorded site near each interval, within 35% of the requested spacing. An interval can have no matching facility.

## Regional coverage

These are counts across each complete **packaged rectangle**, before map zoom, symbol collision handling or project filters. They do not describe entire cities. The record count includes all service categories, including crossings and stairs. Some places supply multiple services. Areas can overlap, notably Santa Maria and Sal. The last row sums the extracts and may count a place twice. A zero means no qualifying observations in that extract. Buildings with no service tags contribute no evidence.

The WC columns count all records, default matches, explicitly public matches, free matches and wheelchair-accessible matches, respectively. The last three filters are each applied independently to the default set. The water column includes water sources explicitly tagged as drinking water. See [the extract manifest](../public/mobility/index.json) for source dates, hashes and per-category raw counts.

| Area | Records | WC total | WC default | WC public | WC free | WC accessible | Benches | Drinking water | Shelters |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Praha | 33918 | 398 | 342 | 97 | 73 | 79 | 7364 | 227 | 373 |
| Český Krumlov | 2774 | 51 | 45 | 17 | 12 | 8 | 607 | 8 | 48 |
| Karlštejn | 535 | 10 | 7 | 2 | 1 | 2 | 64 | 6 | 6 |
| Krkonoše | 4463 | 63 | 56 | 15 | 10 | 7 | 331 | 20 | 79 |
| Roma | 22441 | 209 | 184 | 19 | 21 | 29 | 1621 | 867 | 27 |
| Paris | 80971 | 1487 | 1039 | 282 | 563 | 488 | 11804 | 1017 | 174 |
| Barcelona | 40253 | 414 | 360 | 95 | 75 | 74 | 3443 | 1207 | 251 |
| Wien | 44070 | 532 | 458 | 145 | 169 | 188 | 10078 | 729 | 601 |
| London | 37641 | 779 | 427 | 92 | 100 | 156 | 3973 | 146 | 88 |
| Santa Maria | 502 | 25 | 24 | 1 | 5 | 0 | 63 | 1 | 1 |
| Sal | 749 | 32 | 31 | 3 | 7 | 0 | 69 | 2 | 2 |
| 東京 | 42694 | 936 | 803 | 228 | 294 | 232 | 1586 | 309 | 57 |
| New York | 33211 | 491 | 444 | 107 | 31 | 100 | 5124 | 338 | 79 |
| All extracts | 344222 | 5427 | 4220 | 1103 | 1361 | 1363 | 46127 | 4877 | 1786 |

Run `node scripts/count-services.mjs` after rebuilding the regional files to refresh this table. It validates record counts, IDs and categories and uses the same [service filters](../src/services.ts) as the app. Outside detailed coverage the browser can show a subset of points from loaded vector tiles with incomplete attributes. It does not infer toilet fees or accessibility from the names. An empty result there may indicate missing data.

Data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. [Source information and extraction](mobility.md).

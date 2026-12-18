# Practical services and walking networks

The [mobility index](../public/mobility/index.json) describes two independently loadable layers per [basemap window](data.md). Each layer uses WGS84 and the same bounding box as its local basemap. The archived OpenStreetMap coverage is partial, including on the Polish side of Krkonoše. Services or walking links can be missing even in a downloaded window. A service count of zero means that the extract contains no matching records.

## Snapshot coverage

The first mobility release contains 344,222 service records across the packages. All 502 Santa Maria IDs also occur in Sal, giving 343,720 distinct service IDs. One venue can have several service types. Walking graphs have 1,207,794 vertices and 1,382,450 edges across the packages, also including overlaps. The files total 93,886,289 bytes before HTTP compression. Services account for 35,474,728 bytes and walking graphs for 58,393,736 bytes. The rest is the index. The editor can load a regional list without fetching all the graph files.

| Area | OSM date | Services | Toilets | Benches | Mapped drinking water | Graph vertices | Graph edges |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Prague | 2026-12-13 | 33,918 | 398 | 7,364 | 227 | 143,107 | 161,927 |
| Karlštejn | 2026-12-13 | 535 | 10 | 64 | 6 | 10,113 | 10,394 |
| Český Krumlov | 2026-12-13 | 2,774 | 51 | 607 | 8 | 21,522 | 22,590 |
| Krkonoše | 2026-12-13 | 4,463 | 63 | 331 | 20 | 88,586 | 91,135 |
| Rome | 2026-12-13 | 22,441 | 209 | 1,621 | 867 | 135,365 | 149,613 |
| Paris | 2026-12-12 | 80,971 | 1,487 | 11,804 | 1,017 | 188,877 | 220,384 |
| Barcelona | 2026-12-12 | 40,253 | 414 | 3,443 | 1,207 | 124,975 | 151,166 |
| Vienna | 2026-12-12 | 44,070 | 532 | 10,078 | 729 | 89,361 | 104,651 |
| London | 2026-12-12 | 37,641 | 779 | 3,973 | 146 | 155,401 | 171,457 |
| Sal | 2026-12-14 | 749 | 32 | 69 | 2 | 17,381 | 18,855 |
| Santa Maria | 2026-12-14 | 502 | 25 | 63 | 1 | 5,978 | 6,580 |
| Tokyo | 2026-12-12 | 42,694 | 936 | 1,586 | 309 | 147,890 | 177,560 |
| New York | 2026-12-12 | 33,211 | 491 | 5,124 | 338 | 79,238 | 96,138 |

Toilet counts include customer-only and unverified facilities. They vary with access filters in the app. Water counts combine dedicated drinking-water points and other sources explicitly tagged as potable, excluding conflicting, conditional or unknown records. The index's `counts` fields instead group objects by their original mapped categories. Check local signs, seasonal restrictions and water safety before use.

## Source and redistribution

The files under `public/mobility/` are separate derived databases. Retain the credit **© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)**, the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/), provenance and access to the underlying adapted databases when redistributing. Sources include [Geofabrik](https://download.geofabrik.de/) for Czechia and Cape Verde, [BBBike](https://download.bbbike.org/osm/bbbike/) for Barcelona, Vienna, Tokyo, London, Paris and New York, and [OpenStreetMap Italia](https://osmit-estratti.wmcloud.org/) for Rome. The current [source list](../scripts/mobility/sources.py) maps regions to their exact PBF names and URLs. The index records original file hashes, observation dates, schema version, geographic bounds, pack counts and file hashes. OSM timestamps come from the PBF replication headers, using the older of two extracts in Krkonoše. Rome has no replication header, so its date is the newest object edit in the province archive.

## Interpreting records

- The [extractor](../scripts/mobility/features.py) reads OSM nodes and ways. For a line or closed polygon it chooses a real vertex close to the mean of the way's vertices as a representative position. This can differ from the entrance. Incomplete ways are omitted from service lists. Multipolygon relations are outside this release.
- Service IDs use `n` or `w` followed by the OSM ID. Secondary records add `wc` or `water`. The app retains unknown values and displays a source link. An [amenity=toilets](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Dtoilets) record can carry its own opening hours, fee, charge and accessibility. For [toilets=yes](https://wiki.openstreetmap.org/wiki/Key:toilets) in a venue the importer keeps toilet-specific tags and general access restrictions. A venue's opening times or entrance fee do not determine toilet hours or price. Private and prohibited records are filtered during import. Unknown access must still be checked in person.
- The [drinking_water tag](https://wiki.openstreetmap.org/wiki/Key:drinking_water) provides additional evidence about springs, taps and fountains. Such features do not imply potable water on their own.
- Walking graph vertices are `[longitude, latitude]` pairs indexed by original OSM node ID during extraction. Only consecutive node references from the same eligible way become edges. Crossings at different levels remain separate unless the original ways share a traversable node. Missing vertices and blocked nodes split the chain. An edge stores `[fromIndex, toIndex, lengthMetres, flags]`. Flag 1 means directed in the given order, 2 means steps, 4 marks certain rough surfaces, slopes, kerbs or reported accessibility restrictions. Other edges work in both directions. Length uses an equirectangular approximation per short segment, rounded to centimetres.
- [Pedestrian access](https://wiki.openstreetmap.org/wiki/Key:foot) controls traversal. The graph excludes motorways, private paths without explicit foot access, locked gates, designated fords, difficult mountain paths, timed access and unhandled conditional restrictions. A vehicle one-way sign alone does not impose a pedestrian direction. Dedicated paths, selected local streets and trails can be represented. Paths stop at regional boundaries. The graph does not infer a passage through a building, elevator or pedestrian area polygon. Turn relations, temporary closures, unmarked hazards and many physical barriers are unknown. Avoiding known stairs cannot establish complete wheelchair accessibility.

## Rebuilding and validation

Use Python 3.12 with the [existing osmium Python dependency](../scripts/transport/requirements.txt) and the [osmium command-line tool](https://osmcode.org/osmium-tool/) on PATH. The first release used osmium-tool 1.18.0. Validation and the small fixture tests use only the Python standard library. Run from the repository root.

```sh
python -m scripts.mobility.validate
python -m unittest discover -s tests/data -p test_mobility.py
```

For a regional update, fetch the selected official archives outside the repository. Preserve their original bytes under the input name `<slug>.osm.pbf`, for example `stredocesky.osm.pbf` for both Prague and Karlštejn. Check licenses, sizes and available publisher digests. The build performs no network operations. Use a fresh staging directory.

```sh
python -m pip install -r scripts/transport/requirements.txt
stage=$(mktemp -d)
python -m scripts.mobility.build --inputs ../osm-archives --regions prague karlstejn \
  --base public/mobility --output "$stage"
python -m scripts.mobility.validate "$stage"
```

With `--base`, the builder validates the previous release, checks selected source hashes, rejects older dates, reuses unchanged areas and verifies the full staged index. Add `--force` when extraction logic changes. To build all regions from scratch, supply every input archive and omit `--regions` and `--base`. Run the validator on the complete result. Review differences in counts, sample locations, access, routing and attribution before replacing files on a development branch. Keep the previous deployment during review and on any failure. A failed stage can be discarded. Validate the built site with `python -m scripts.mobility.validate dist/mobility` before deployment. No upstream PBF or personal route belongs in the published files.

## Automatic refresh and review

The [supplement workflow](../.github/workflows/refresh-supplements.yml) prepares fresh service records and walking graphs on the 6th and 20th of each month at 03:37 UTC. The [refresh script](../scripts/refresh.py) fetches each official PBF once per run, including archives shared by multiple areas. It caps downloads at 384 MiB per archive and requires 4 GiB of staging space for all regions. The builder reuses validated packs with unchanged inputs. A source change for one region rebuilds both services and paths against the same snapshot.

Use **Actions → Review walking networks, services, ranking and contours → Run workflow** to choose a layer.

- **check** validates the committed packs and application without fetching geographic sources.
- **mobility** accepts a single region ID such as `prague` or `all`. Enable **force** to rebuild unchanged inputs after an extraction change.
- **ranking** refreshes [Wikidata and English Wikipedia page views](ranking.md#scheduled-evidence-updates) for the full catalogue.
- **contours** rebuilds the Krkonoše lines using the [pinned elevation tile](../scripts/contours.py). This also runs quarterly on January, April, July and October 8 at 03:43 UTC. A changed source digest stops the build until a maintainer reviews the new tile and updates its provenance.

For a local network refresh, run `python -m scripts.refresh mobility --region prague` at the repository root with the tools above. Output goes to `generated/supplement-review/`. Move a previous review folder before creating a new one. The local command leaves the current map data untouched. For Rome, Barcelona, Paris, Vienna, London, Tokyo and Sal, the same source archive also supplies walking routes and guideposts. The updater clips complete ways with osmium, filters route relations and guideposts and refuses empty route collections. If the review includes files under `public/data/v1/hiking/`, apply them on the review branch and run `python scripts/build_data/update.py --index` and `python scripts/build_data/validate.py` before committing the data and catalog together.

Actions applies the candidate in a temporary checkout, validates the packs, tests and builds the app and reports service counts. Only successful runs with changed files upload a seven-day review artifact. Its `review.json` lists the base commit and SHA-256 digest of each changed file. Review the delta against that commit on a development branch. Verify dates, counts and example routes, refresh the [coverage table](data-coverage.md) if needed and follow the [normal publication checks](operations.md). The workflow has read-only repository access. Failures leave the deployed snapshot in place. Interactive tile providers are outside this refresh.

# Public transport and walking routes

The app loads individual GeoJSON files from `public/data/v1/transport` and `public/data/v1/hiking` when their region includes the corresponding layer. Regions are local map windows. A window does not guarantee coverage of the entire municipality or mountain range.

## Sources and interpretation

| Layer | Map windows | Source and provenance |
| --- | --- | --- |
| Public transport | Prague and Karlštejn | [ROPID’s PID GTFS feed](https://data.pid.cz/PID_GTFS.zip), [published terms](https://pid.cz/o-systemu/opendata/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The map uses filtered and grouped stop points, line lists and local segments of selected shapes. Credit **ROPID · PID GTFS (modified) · CC BY 4.0**. |
| Walking routes | Prague, Karlštejn, Český Krumlov and the Czech side of the Krkonoše area | [Geofabrik regional PBFs](https://download.geofabrik.de/europe/czech-republic/), **© OpenStreetMap contributors**, [ODbL 1.0](https://www.openstreetmap.org/copyright). The extracted databases in `hiking/` retain ODbL 1.0. |
| Walking routes | Rome, Barcelona, Vienna, Paris, Tokyo, London and Sal | [OpenStreetMap extracts](mobility.md) via OpenStreetMap Italia, BBBike and Geofabrik. ODbL 1.0. |
| Online hiking tiles | Worldwide, subject to OSM coverage and provider availability | [Waymarked Trails](https://hiking.waymarkedtrails.org/) · [CC BY-SA 3.0 DE](https://creativecommons.org/licenses/by-sa/3.0/de/). |

The interactive map requests transparent XYZ tiles from `https://tile.waymarkedtrails.org/hiking/{z}/{x}/{y}.png`. It draws the tiles above the basemap and below place symbols and labels. It limits concurrency to four requests, drops superseded requests and reuses recent images. Local OSM extracts fill gaps on failures and provide the printable hiking layer. See [terms](../DATA_LICENSES.md) and [privacy](../PRIVACY.md).

Keep the credits for each displayed source. The databases are distributed as separate files. The application code license does not relicense these data.

**Transit.** The original bundled PID feed covers service days **14–27 December 2026** in Europe/Prague. Check the current `metadata.valid_from` and `metadata.valid_until` after refreshing. The line list is the union across that interval, including exceptions and temporary services. For departure times, diversions and up-to-date connections use [PID](https://pid.cz/). After expiration read the snapshot as historical coverage.

The importer filters `trips.txt` by `calendar.txt`, `calendar_dates.txt` and the optional feed validity. Agency time zones come from `agency.txt`. A separate tested helper handles GTFS service times such as 25:48:00, including the daylight-saving convention. The deliverable contains no departure predictions. `stop_times.txt` links public boarding or alighting points to served routes. The importer skips station entrances and intermediate nodes. Nearby platforms with the same name and mode can share a symbol when within 180 m of a representative platform. The coordinate comes from the first platform. Conflicting wheelchair information becomes unknown. `transfers.txt` contributes a local record count for diagnostics only. There is no connection planner.

Each mapped route uses the most frequent individual GTFS shape serving the window, weighted by active service days. Its two directions and variants can differ. The stop list covers all variants. The importer sorts shape vertices by sequence and preserves official colors when present. Missing shapes yield only points. Where the app also reads basemap points, those points have no PID schedule guarantee.

**Walking routes.** The extractor selects direct way members of OSM `route=hiking` and `route=foot` relations of type `route` or `superroute`. Nested routes appear through their own eligible relations. Each feature keeps the relation ID (`osm_id`), way ID, original vertex order and available tags such as network, reference, operator, surface and OSMC marking. Aggregate route distances and elevation changes describe the source relation. Do not sum those fields across segments. Shared ways carry signed `offset` values in stroke-width units. The palette resolves `colour`, then `osmc:symbol`, then Czech KČT tags. An unrecognized marking uses a neutral display color and `marked_color=false`. Guideposts use actual OSM nodes tagged `information=guidepost`. Only recorded elevations, references, directions and destinations are retained. The renderer must tolerate missing names.

Both extractors split geometry at gaps. A real neighboring vertex can sit just beyond the map boundary so the renderer can clip the edge. A segment with both vertices outside the window can be omitted. For Krkonoše, regional extracts do not provide full Polish coverage. The app cannot verify access restrictions, trail closures or mountain safety.

## Refreshing an existing layer

Run from the repository root using Python 3.12 and a system time-zone database. Install the data validator dependencies and, for PBF processing, the pinned osmium package.

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/build_data/requirements.txt -r scripts/transport/requirements.txt
python -m scripts.transport.refresh --layer transport
python -m scripts.transport.refresh --layer hiking
python scripts/build_data/update.py --index
python scripts/build_data/validate.py
python -m unittest discover -s tests/transport
```

Choose only the layer that needs refreshing. Check PID daily and before the listed expiration. A weekly or monthly hiking update is usually sufficient. Source comparisons use PID Last-Modified, dated Geofabrik redirects and file SHA-256 digests. Pass `--force` when processing logic or a window changes. Downloads are sequential, bounded, and staged outside public assets. Allow at least 1 GiB of free disk space. A failed download, invalid archive or expired replacement feed stops the run before publishing changes. Keep the previous deployment until catalog generation and validation succeed. Review changed line counts and licenses before committing the processed files and manifest. Never commit the upstream archives.

## Adding a licensed GTFS feed

1. Confirm redistribution, modification and attribution terms on the operator's own site. The GTFS format alone carries no data license. Add provider details to `scripts/build_data/providers.json` and update user-visible credits.
2. Select an existing area ID from `scripts/build_data/areas.json` or add a new area with its own basemap. Each published file contains a single feed. For several providers in one region define an explicit combination strategy before replacing an existing file.
3. Download a verified HTTPS ZIP outside the repository. Record the publisher’s actual source timestamp in UTC. The importer accepts single-level ZIPs with standard GTFS file names, at most 128 MiB compressed and 512 MiB expanded. Only ordinary stored and deflated entries are accepted. It does not extract files to disk.
4. Set `FEED_FILE`, `AREA_ID`, `FEED_URL`, `FEED_UPDATED`, `FEED_LICENSE` and `FEED_CREDIT` to verified values. Test in a temporary output directory first.

```sh
stage=$(mktemp -d)
python -m scripts.transport.gtfs "$FEED_FILE" "$AREA_ID" \
  --source "$FEED_URL" --updated "$FEED_UPDATED" \
  --license "$FEED_LICENSE" --attribution "$FEED_CREDIT" --output "$stage"
```

Inspect the staged GeoJSON, service dates and a known stop. If correct, place it in `public/data/v1/transport/` and rerun the catalog and tests above. For automated updates, configure the new source separately from the PID-specific refresh group. Extended GTFS vehicle codes outside the explicit mapping in `scripts/transport/gtfs.py` require a reviewed mode mapping.

## Processing an existing local PBF

For Czech Geofabrik extracts, name input files after the source slug. The extractor reads the actual OSM replication timestamp from each header. For a merged window it records every input hash and uses the oldest timestamp. Extend `GROUPS` in `scripts/transport/refresh.py` when adding an automated Czech region. The seven international extracts use the [mobility refresh](mobility.md) and its verified source metadata. The commands below apply to the Czech extracts.

```sh
python -m scripts.transport.hiking --regions prague karlstejn --pbf /tmp/stredocesky.osm.pbf
python -m scripts.transport.hiking --regions krkonose --pbf /tmp/kralovehradecky.osm.pbf /tmp/liberecky.osm.pbf
python -m scripts.transport.hiking --regions cesky-krumlov --pbf /tmp/jihocesky.osm.pbf
```

The Python tests create a synthetic GTFS archive in memory and read local overlays. They make no external requests.

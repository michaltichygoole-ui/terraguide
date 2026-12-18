# Regional basemaps and catalog updates

The static API starts at `data/v1/` relative to the application. Region IDs identify specific windows. A visitor can find a place in the local search index without having a complete offline map for that place.

## Current release

Version 0.2 includes 13 partial regions, 110 bilingual sights and the Sal island overview. The core catalog totals 94,679,414 bytes, including walking routes in 11 windows. The [international hiking extracts](transport.md) use the same source archives as the mobility packs. The separately versioned [services and walking networks](mobility.md) add 93,886,289 bytes. See [coverage](data-coverage.md) for regional limits. The [ranking snapshot](ranking.md) is bundled with the application. Review and rebuild these two additional sources separately from the core refresh.

## Contents of the first release

| Dataset | Coverage | Payload |
| --- | --- | --- |
| Basemaps | 234 uncompressed XYZ vector tiles in 12 windows | 83,508,628 bytes |
| Attractions | 104 sourced entries with Czech and English text | 58,169 bytes |
| Walking routes | 4 Czech windows with 6,322 line and guidepost features | 3,622,943 bytes |
| Public transport | Prague and Karlštejn with 836 grouped stops and line segments | 864,667 bytes |
| GeoNames | 50,751 filtered settlements | 1,908,789 bytes |

The complete first catalog with metadata is 90,055,164 bytes. Bundled windows cover Prague, Český Krumlov, Karlštejn, part of Krkonoše, Rome, Paris, Barcelona, Vienna, London, Santa Maria on Sal, Tokyo and New York. They use zoom 14 except Krkonoše at zoom 12. Zooming further magnifies the available vectors. The lower-detail mountain selection lacks the urban building layer. Coverage is partial in every window.

The first basemap archive is `20261122_124456_pt` with an OSM source date of 16 November 2026. Data dates differ by layer. The production files below describe the current snapshot.

| Endpoint | How to use it |
| --- | --- |
| [regions.json](../public/data/v1/regions.json) | Look up center, country, fixed zoom, inclusive XYZ tile range, geographic bounds and available layers. |
| [manifest.json](../public/data/v1/manifest.json) | Verify dataset versions, credits, dates, counts, sizes and SHA-256 digests using [the schema](../schemas/manifest.schema.json). |
| [sources.json](../public/data/v1/sources.json) | Review redistribution terms, operational limits and providers. |
| [status.json](../public/data/v1/status.json) | Read the status of each packaged layer, its upstream timestamp and any GTFS service end date. |
| `tiles/{z}/{x}/{y}.pbf` | Read a single raw Mapbox Vector Tile, using XYZ coordinates with the origin at the northwest corner. |
| `attractions/{region_id}.json` | Read a mirror of the regional records from [sights.ts](../src/sights.ts). |
| `transport/{region_id}.geojson`, `hiking/{region_id}.geojson` | Read the licensed overlay collections listed for this region. |
| `search/places.json`, `search/metadata.json` | Read the [search index](search.md), its source dates and checksums. |

Coordinates in the catalog use WGS84 longitude first. The bounding box is west, south, east, north. For tile sets, each file has an individual checksum. The aggregate checksum covers raw file contents concatenated in manifest order. The feature count includes all tile layers and can include repeated features near boundaries. `generated_at` identifies local generation. `source_updated_at` can be unknown. In that case consult the individual attraction retrieval dates. The source catalog leaves `published_at` null because publication is a separate operation. Use the Pages run and `release.txt` to identify a live build.

## Offline validation

Run these commands from the repository root with Node 24 and Python 3.12. Node reads the trusted TypeScript attraction module directly. The validator uses local files only.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/build_data/requirements.txt
python scripts/build_data/validate.py
python -m unittest discover -s tests/data
python -m unittest discover -s tests/transport
```

To regenerate the mirrors and metadata after changes to local layers, run `python scripts/build_data/update.py --index`, repeat validation and inspect the diff. This operation does not contact any provider. Validation recomputes hashes, paths, feature counts and source records. It rejects missing previously indexed datasets, orphan vector tiles, inconsistent bounds, unsafe file types, files larger than 50,000,000 bytes and a data tree larger than 700,000,000 bytes. The release workflow checks the whole site against the same size ceiling.

## Basemap refresh

[OpenFreeMap](https://openfreemap.org/) publishes planet archives. The update scripts select byte ranges from the redistributable PMTiles archive listed in [files.txt](https://btrfs.openfreemap.com/files.txt). The builder checks the archive's OSM date, HTTP 206 response and exact Content-Range, then decodes bounded GZIP blocks. At most two workers request blocks, with retries for transient errors. The complete planet file never enters the repository. The website serves individual XYZ files, so it needs no PMTiles range support on Pages.

```sh
python scripts/build_data/update.py --check
python scripts/build_data/update.py
python scripts/build_data/validate.py
```

The first command reports the installed and upstream release IDs. The second skips downloading unchanged tile sets when both the release and requested XYZ paths match. For a reproducible refresh of a known archive use `python scripts/build_data/update.py --version 20261122_124456_pt` while the source still offers that archive. The builder stages a tree beside `public/data/v1`, checks for concurrent edits and validates it before replacing the installed tree. A download or validation error leaves the installed basemap intact. Use a clean branch for multi-source updates because each source has a separate staging step.

## Add a region

1. Add one record to [areas.json](../scripts/build_data/areas.json). Choose a unique lowercase ID with letters, digits and hyphens, a local name, ISO country code, `center` as `[longitude, latitude]`, `z` and `radius_km`. Begin with a small area. The packer rounds out to whole XYZ tile boundaries.
2. Use zoom 0–14 and remain within Web Mercator's latitude limits. Split an area crossing 180° into two separate records. The packer allows at most 100 tiles per window and 1,000 distinct tiles per release, with a combined compressed archive selection of at most 200,000,000 bytes. Keep area sizes small enough for street data and the site budget.
3. Run the basemap refresh. Add an appropriate initial radius and display names to [destinations.ts](../src/destinations.ts), and any useful search aliases to [search.ts](../src/search.ts). Check the new center against the actual data, including any local place record duplicated in GeoNames.
4. Add sourced attractions in [sights.ts](../src/sights.ts) and record their evidence in [attractions.md](attractions.md). For optional GTFS and walking data, follow [transport.md](transport.md) and enable the ID in the corresponding area lists in [data.ts](../src/data.ts). Register any new provider and its license in [providers.json](../scripts/build_data/providers.json).
5. Regenerate the index, run the tests and visually inspect the map, label placement and exports. Verify the existing regions are still available before merging.

## Review scheduled changes

[Review data updates](../.github/workflows/refresh.yml) runs at 05:47 UTC daily, subject to GitHub scheduling delays. It checks the PID feed and basemap version daily, refreshes the basemap and walking sources on Tuesdays and rebuilds GeoNames on the first day of each month. A manual run can select one layer, all sources, or the offline index. Attraction descriptions require editorial review. Consider checking them every one to three months, retaining each actual retrieval date until it is reviewed.

The job has read-only repository access. Unchanged data produces no artifact. When files change, the job validates the proposed data, runs tests and builds the app. It then retains a delta under `terraguide-data-<run_id>-<attempt>` for three days. If any source or check fails, the live site remains on the last deployed snapshot. Inspect the Actions summary to identify the base commit and pending change size.

Download the artifact from your own workflow run to a separate directory. On a clean branch based on the `base_commit` in `review.json`, verify the file list and hashes, then review provider dates, licenses, line counts and region bounds. For example, set `REVIEW` to the extracted artifact directory and run the following from the repository root.

```sh
python - "$REVIEW" <<'PY'
import hashlib, json, pathlib, subprocess, sys
root = pathlib.Path(sys.argv[1]).resolve()
report = json.loads((root / "review.json").read_text())
if report["base_commit"] != subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip():
    raise SystemExit("Wrong base revision")
for item in report["files"]:
    path = (root / item["path"]).resolve()
    if not path.is_relative_to(root / "public/data/v1") or not path.is_file():
        raise SystemExit("Unexpected path")
    data = path.read_bytes()
    if len(data) != item["bytes"] or hashlib.sha256(data).hexdigest() != item["sha256"]:
        raise SystemExit(f"Corrupt file {path}")
    print(item["path"], len(data))
PY
```

Apply only the reviewed files under `public/data/v1/` to that branch. Keep `review.json` outside the website. Repeat offline validation, run the full [release checks](operations.md) and merge through a pull request. An accepted merge to `main` triggers Pages publication. If the main branch has advanced or a data provider has changed its terms, generate and review a fresh proposal.

# Destination search and local GPX import

The browser searches without sending the typed query to a geocoder. It loads a static GeoNames index. The map renderer has separate coverage and network requirements. A matching town name alone does not establish that its streets or attractions are available offline.

## Inputs

| Input | Interpretation |
| --- | --- |
| `Cesky Krumlov`, `Paříž`, `Tokyo`, `東京` | Name or selected alias, insensitive to case and Latin accents |
| `Santa Maria, Kapverdy`, `London, CA` | Name filtered by country name in Czech or English, or by two-letter country code |
| `50.0873, 14.414` | Decimal latitude followed by longitude |
| `50,0873; 14,414` | Decimal commas with a semicolon between coordinates |
| `50.07, 14.39, 50.10, 14.44` | Southwest then northeast corners in latitude, longitude order |
| `bbox:14.39,50.07,14.44,50.10` | Explicit GIS order of west, south, east, north |

The search API returns a centre and optional `bounds` in longitude-first GIS order. When west exceeds east, the bounds cross the antimeridian. The maximum absolute latitude is 85.05112878° for Web Mercator. Coordinates have no inferred country.

The map centres from [areas.json](../scripts/build_data/areas.json) are built into the application. Selected Czech, English and local variants are in [search.ts](../src/search.ts). Search ranks full matches before prefixes, whole-word starts and substring matches. It breaks ties by the supplied order, with the bundled areas first and GeoNames records in descending population order. This catalogue omits addresses, many small settlements outside Czechia and most name variants.

## Data and monthly refresh

The source is [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). TerraGuide filters and adapts the data. Keep that credit and both links with redistributed extracts. The data source provides no guarantee of completeness or accuracy.

The builder combines [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip) with [CZ.zip](https://download.geonames.org/export/dump/CZ.zip). It keeps populated places, drops historic, abandoned and destroyed settlements, deduplicates by GeoNames ID and excludes records replaced by bundled map centres. The local name Plzeň replaces Pilsen, which remains searchable. A small editorial list adds alternate spellings and selected Czech and local names.

Run from the repository root with Python 3.10 or later. A monthly rebuild is sufficient for ordinary use.

```sh
python3 scripts/search/build.py --cache ../geonames-cache
npm test -- tests/search.test.ts
```

For a reproducible offline rebuild add `--offline` to the first command. Keep downloaded archives outside the repository. After a successful refresh, regenerate and validate the [data catalogue](data.md) before publishing.

The [metadata](../public/data/v1/search/metadata.json) includes the actual record count, geographic extent, SHA-256 checksums, generation time and upstream Last-Modified timestamps. The combined source date uses the older of the two archive dates. Online refreshes reject missing dates or archives older than the current release. An offline rebuild with missing date files records an unknown source date. Reprocessing an identical pair preserves the original generation time. The browser reads each `places.json` row as `[name, countryCode, longitude, latitude, ...aliases]`. Validate with the checked-in tests, which never contact outside services.

## GPX

The importer reads GPX 1.0 or 1.1 track segments and routes, including files with no namespace. It takes longitude and latitude from each point and preserves disconnected segments as separate lines. It ignores waypoints, extensions, textual notes and segments with fewer than two points. No road routing or elevation computation is implied. Files with incorrect coordinates, DTDs or unsupported processing instructions are rejected. Limits are 5,000,000 UTF-8 bytes, 50,000 points and 150,000 XML tag delimiters. GPX parsing runs locally. Viewing the surrounding area may request basemap tiles for that location.

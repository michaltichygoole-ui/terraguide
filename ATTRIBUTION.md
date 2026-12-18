# TerraGuide credits

Use the credits for the sources shown in your map. Keep each link or its printed equivalent legible when resizing, cropping or republishing an export.

## Map and guide

- Basemap and OSM points — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · [© OpenMapTiles](https://openmaptiles.org/) · [OpenFreeMap](https://openfreemap.org/).
- Services and pedestrian paths — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Geofabrik, BBBike and OpenStreetMap Italia, [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). [Derived files and dates](docs/mobility.md).
- Ranking signals — Wikidata and Wikimedia Pageviews, [CC0](https://creativecommons.org/publicdomain/zero/1.0/). [Method and snapshot](docs/ranking.md).
- Map data: [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) | Trails: [© Waymarked Trails](https://hiking.waymarkedtrails.org/) [(CC BY-SA 3.0)](https://creativecommons.org/licenses/by-sa/3.0/de/). Online overlay only.
- Regional hiking routes and guideposts — [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Geofabrik, BBBike or OpenStreetMap Italia. [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
- [Krkonoše contours](docs/contours.md) — produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
- Public transit from PID — [ROPID · PID GTFS (modified)](https://pid.cz/o-systemu/opendata/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Destination search — [GeoNames](https://www.geonames.org/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), filtered and adapted by TerraGuide.
- Selected facts and positions — [Wikidata](https://www.wikidata.org/) · [CC0](https://creativecommons.org/publicdomain/zero/1.0/), with source links attached to individual places. See [editorial provenance](docs/attractions.md) for OSM exceptions.

For a printed map with PID lines and a GeoNames destination, the following credit can accompany the map.

> © OpenStreetMap contributors · www.openstreetmap.org/copyright · © OpenMapTiles · OpenFreeMap<br>
> GeoNames (geonames.org), adapted by TerraGuide · ROPID, PID GTFS (modified), pid.cz/o-systemu/opendata/<br>
> OpenMapTiles schema, GeoNames and PID · CC BY 4.0 · creativecommons.org/licenses/by/4.0/

[Data licenses](DATA_LICENSES.md) describe the source files, modifications, reuse and attribution requirements.

## Design and software

TerraGuide contributors created the map styles, primary logo, Prague landmark illustrations and short bilingual descriptions under [Apache 2.0](LICENSE).

The interface uses [Preact](https://preactjs.com/) and [Lucide](https://lucide.dev/) icons, including icons derived from [Feather](https://feathericons.com/). [Inter](https://rsms.me/inter/) by the Inter Project Authors ships locally via Fontsource under the SIL Open Font License 1.1. The map uses Mapbox vector-tile and pbf to decode geography. Printing uses pdf-lib, its fontkit fork and qrcode.

The [software notices](public/licenses/THIRD_PARTY.txt) include the license texts for installed production dependencies. Contributors can regenerate the file after `npm ci` with `node scripts/notices.mjs`. Build tools and development dependencies retain their respective licenses.

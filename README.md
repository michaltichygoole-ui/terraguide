# TerraGuide

**Open Tourist Map Generator** · [Česky](README.cs.md) · [GitHub Pages](https://michaltichygoole-ui.github.io/terraguide/) · [Sample guide](public/examples/prague-guide.pdf)

Turn a destination or GPX track into a printable tourist map. Choose the places you want to visit, put them in order and download a guide that uses the same numbers as the map. The editor runs in your browser without an account, API key or paid AI service.

![TerraGuide map editor with numbered landmarks in Prague](public/preview.png)

## Make your first map

1. Search for a city, landmark or coordinate pair such as `50.0873, 14.414`. You can also import GPX, select a rectangle or grant location access.
2. Pick a map type and radius. Try **City Explorer** for central Prague or **Hiking Explorer** around Karlštejn. Open **Advanced settings** to change the map language independently of the interface. Both support English and Czech.
3. In **Places**, reorder or remove sights. Add a personal point, write a note or move a label. Select **Preview** to check the print layout.
4. Choose **Export map** for PDF, PNG or JPEG, or **Travel guide** for a PDF with a closer view and place descriptions. GeoJSON, GPX and KML carry selected points and imported track segments.

**My maps** saves editable projects on the device. You can also download a JSON backup. To use the map offline, download the regional data separately and check the intended view before leaving. A shared link or QR code includes the destination and center coordinates. It omits custom points, notes and track vertices. [Sharing details](docs/storage.md) · [Offline use](docs/offline.md) · [Privacy](PRIVACY.md)

## Sample maps and coverage

[Prague map PDF](public/examples/prague.pdf) · [Prague guide PDF](public/examples/prague-guide.pdf) · [Prague map PNG](public/examples/prague.png)

Each link below opens a map PDF. The 12 regional extracts cover selected areas around each destination. Together they include 104 sights with short, sourced descriptions in both languages.

| Area | Sample PDFs | Additional coverage |
| --- | --- | --- |
| Prague and Central Bohemia | [Prague](public/examples/prague.pdf) · [Karlštejn](public/examples/karlstejn.pdf) | Walking routes, guideposts and selected PID lines |
| South Bohemia and Krkonoše | [Český Krumlov](public/examples/cesky-krumlov.pdf) · [Krkonoše, Czech side](public/examples/krkonose.pdf) | Walking routes and guideposts |
| Other European cities | [Rome](public/examples/rome.pdf) · [Paris](public/examples/paris.pdf) · [Barcelona](public/examples/barcelona.pdf) · [Vienna](public/examples/vienna.pdf) · [London](public/examples/london.pdf) | OSM stops where available |
| Outside Europe | [Santa Maria, Sal](public/examples/santa-maria.pdf) · [Tokyo](public/examples/tokyo.pdf) · [New York](public/examples/new-york.pdf) | OSM stops where available |

The [local index](docs/search.md) covers 50,751 settlements. Outside the 12 packaged areas, the editor can request online vector tiles from OpenFreeMap. Detail and points of interest vary. The first [data catalog](docs/data.md) occupies about 90 MB. The editor loads map tiles as needed.

### Limits in 0.1.0

- The initial [Prague Integrated Transport (PID)](https://pid.cz/) feed covers 14–27 December 2026. The map shows selected route shapes and straight-line distances to stops. Check the operator for departures. Walking directions are unavailable.
- Print defaults to A4 at 300 DPI. The PDF embeds a raster map rendered from vectors at the chosen resolution. The 42-megapixel page limit permits A0 at 150 DPI. For a print frame extending beyond a downloaded region, reconnect or reduce the radius.
- Further work includes wider regional coverage, more languages, terrain contours, multi-sheet atlases and route-based itineraries. [Change log](CHANGELOG.md)

## Run locally

Use Node.js 24 and npm. The checked-in data is ready to use.

```sh
git clone https://github.com/michaltichygoole-ui/terraguide.git
cd terraguide
npm ci
npm run dev
```

Open the address printed by Vite. To test offline behavior, run `npm run build` and `npm run preview` on localhost. Run `npm test` for the application unit tests. The full checks also use Python 3.12 and Playwright.

- [Architecture and extension points](docs/architecture.md) · [Measured performance](docs/operations.md#measured-performance)
- [Build, test, deploy to GitHub Pages and roll back](docs/operations.md)
- [Render maps from the command line or GitHub Actions](docs/batch.md)
- [Add a region](docs/data.md) · [Process GTFS and hiking routes](docs/transport.md) · [Check attraction sources](docs/attractions.md)
- [Geographic formats](docs/exchange.md) · [Czech user guide](docs/guide.cs.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Credits and licenses

[Apache 2.0](LICENSE) covers the original application, artwork and editorial text. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0, via [OpenFreeMap](https://openfreemap.org/) and [Geofabrik](https://www.geofabrik.de/). The [© OpenMapTiles](https://openmaptiles.org/) schema, adapted [GeoNames](https://www.geonames.org/) index and modified [ROPID transit data](https://pid.cz/o-systemu/opendata/) use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Wikidata](https://www.wikidata.org/) structured facts use CC0.

[Data licenses](DATA_LICENSES.md) · [Attribution](ATTRIBUTION.md) · [Software notices](public/licenses/THIRD_PARTY.txt)

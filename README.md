# TerraGuide

**Tourist maps and trip planning · 0.2.1** · [Česky](README.cs.md) · [GitHub Pages](https://michaltichygoole-ui.github.io/terraguide/) · [Sample guide](public/examples/prague-guide.pdf)

Turn a destination or GPX track into a printable tourist map. Choose the places you want to visit, put them in order and download a guide that uses the same numbers as the map. The editor runs in your browser without an account, API key or paid AI service.

![TerraGuide map editor with numbered landmarks in Prague](public/preview.png)

## Make your first map

1. Search for a city, landmark or coordinate pair such as `50.0873, 14.414`. You can also import GPX, select a rectangle or grant location access.
2. Pick a map type and radius. Try **City Explorer** for central Prague or **Hiking Explorer** around Karlštejn. Open **Advanced settings** to change the map language independently of the interface. Both support English and Czech.
3. In **Places**, reorder or remove sights. Add a personal point, write a note or move a label. Select **Preview** to check the print layout.
4. Choose **Export map** for PDF, PNG or JPEG, or **Travel guide** for a PDF with a closer view and place descriptions. GeoJSON, GPX and KML carry selected points, imported track segments and routed walking paths.

**My maps** saves editable projects on the device. You can also download a JSON backup. To use the map offline, download the regional data separately and check the intended view before leaving. A shared link or QR code includes the destination and center coordinates. It omits custom points, notes and track vertices. [Sharing details](docs/storage.md) · [Offline use](docs/offline.md) · [Privacy](PRIVACY.md)

## Try a trip

- In **Settings → Sight selection**, pick one of five levels of tourist appeal and combine interests such as **History** and **Photography**. Open a sight to inspect its [TerraGuide Score](docs/ranking.md). **Pin** keeps it in the selection when you raise the cutoff.
- Open [Rome](https://michaltichygoole-ui.github.io/terraguide/#rome), select **Plan a trip**, enter three days and your daily limits, then choose **Build itinerary**. Check any unscheduled stops. Use **Day route** to inspect a walk or download a **PDF guide**. [How itineraries work](docs/itineraries.md)
- In Prague, open **What’s nearby?** and try **Free toilets only**. Benches and drinking water are also available. [Practical services](docs/services.md) use [separate symbols](docs/cartography.md) and do not take numbered sight slots.

## Sample maps and coverage

**0.2.0 PDFs** · [Prague A4](https://michaltichygoole-ui.github.io/terraguide/examples/v2/prague.pdf) · [Prague services and toilets](https://michaltichygoole-ui.github.io/terraguide/examples/v2/prague-services.pdf) · [Three days in Rome](https://michaltichygoole-ui.github.io/terraguide/examples/v2/rome-guide.pdf) · [Vienna for seniors](https://michaltichygoole-ui.github.io/terraguide/examples/v2/vienna-senior.pdf) · [Barcelona with children](https://michaltichygoole-ui.github.io/terraguide/examples/v2/barcelona-family.pdf) · [Santa Maria](https://michaltichygoole-ui.github.io/terraguide/examples/v2/santa-maria.pdf) · [Sal island](https://michaltichygoole-ui.github.io/terraguide/examples/v2/sal.pdf) · [Krkonoše](https://michaltichygoole-ui.github.io/terraguide/examples/v2/krkonose.pdf)

These samples use partial regional data with external map requests blocked. The earlier 0.1.0 examples remain available below.


[Prague map PDF](public/examples/prague.pdf) · [Prague guide PDF](public/examples/prague-guide.pdf) · [Prague map PNG](public/examples/prague.png)

Each link below opens a map PDF. The 13 regional extracts cover selected areas around each destination. Together they include 110 sights with short, sourced descriptions in both languages.

| Area | Sample PDFs | Additional coverage |
| --- | --- | --- |
| Prague and Central Bohemia | [Prague](public/examples/prague.pdf) · [Karlštejn](public/examples/karlstejn.pdf) | Walking routes, guideposts and selected PID lines |
| South Bohemia and Krkonoše | [Český Krumlov](public/examples/cesky-krumlov.pdf) · [Krkonoše, Czech side](public/examples/krkonose.pdf) | Walking routes and guideposts |
| Other European cities | [Rome](public/examples/rome.pdf) · [Paris](public/examples/paris.pdf) · [Barcelona](public/examples/barcelona.pdf) · [Vienna](public/examples/vienna.pdf) · [London](public/examples/london.pdf) | OSM stops where available |
| Outside Europe | [Santa Maria, Sal](public/examples/santa-maria.pdf) · [Tokyo](public/examples/tokyo.pdf) · [New York](public/examples/new-york.pdf) | OSM stops where available |

The [local index](docs/search.md) covers 50,751 settlements. Outside the 13 packaged areas, the editor can request online vector tiles from OpenFreeMap. Detail and points of interest vary. The [basemap catalog](docs/data.md) occupies about 95 MB. [Services and walking networks](docs/mobility.md) add 94 MB before compression. The editor fetches the walking network on demand. The 13 packages contain 344,222 service records, including the overlap between Santa Maria and Sal island.

### Hiking and printing in 0.2.1

- Turn on **Settings → Map layers → Hiking trails**. A route icon also switches the layer on phones. [Waymarked Trails](https://hiking.waymarkedtrails.org/) shows worldwide hiking routes where recorded in OpenStreetMap. The browser remembers manual changes. Printing and offline use draw on [11 regional extracts](docs/transport.md).
- Try [Krkonoše](https://michaltichygoole-ui.github.io/terraguide/#krkonose) with [contours](docs/contours.md). Export a **Vector PDF map** or choose **Vector PDF atlas 2 × 2** for an overview and four detailed sheets with 10% overlap. Both formats include an index. They use Latin fonts and omit artwork, service symbols and QR codes.
- Add verified hours and weekdays to the [trip planner](docs/itineraries.md). The schedule includes waiting and overnight openings. Check holidays and exceptional closures separately.

### Limits

- Walking routes use mapped paths within a single region. Access distances to the network are straight-line estimates. Without network coverage the walking limit cannot be verified. Check entrances, opening hours and actual access before leaving.
- The initial [Prague Integrated Transport (PID)](https://pid.cz/) feed covers 14–27 December 2026. The map shows selected route shapes and straight-line distances to stops. Check the operator for departures.
- Print defaults to A4 at 300 DPI. The standard PDF embeds a raster map rendered from vectors at the chosen resolution. The 42-megapixel page limit permits A0 at 150 DPI. For a print frame extending beyond a downloaded region, reconnect or reduce the radius.

[Selection benchmarks](docs/performance.md) · [Data updates](docs/mobility.md) · [Change log](CHANGELOG.md)

## Run locally

Use Node.js 24 and npm. The checked-in data is ready to use.

```sh
git clone https://github.com/michaltichygoole-ui/terraguide.git
cd terraguide
npm ci
npm run dev
```

Open the address printed by Vite. To test offline behavior, run `npm run build` and `npm run preview` on localhost. Use `npm run lint` for code checks and `npm test` for unit tests. After building and installing Chromium for Playwright, run `npm run samples` to generate eight PDFs in `dist/examples/v2/`. The full checks also use Python 3.12 and Playwright.

- [Architecture and extension points](docs/architecture.md) · [Measured performance](docs/operations.md#measured-performance)
- [Build, test, deploy to GitHub Pages and roll back](docs/operations.md)
- [Render maps from the command line or GitHub Actions](docs/batch.md)
- [Add a region](docs/data.md) · [Process GTFS and hiking routes](docs/transport.md) · [Check attraction sources](docs/attractions.md)
- [Geographic formats](docs/exchange.md) · [Czech user guide](docs/guide.cs.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Credits and licenses

[Apache 2.0](LICENSE) covers the original application, artwork and editorial text. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL 1.0, via [OpenFreeMap](https://openfreemap.org/), [Geofabrik](https://www.geofabrik.de/), [BBBike](https://download.bbbike.org/osm/bbbike/) and [OpenStreetMap Italia](https://osmit-estratti.wmcloud.org/). The [© OpenMapTiles](https://openmaptiles.org/) schema, adapted [GeoNames](https://www.geonames.org/) index and modified [ROPID transit data](https://pid.cz/o-systemu/opendata/) use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Wikidata](https://www.wikidata.org/) structured facts use CC0.

[Data licenses](DATA_LICENSES.md) · [Attribution](ATTRIBUTION.md) · [Software notices](public/licenses/THIRD_PARTY.txt)

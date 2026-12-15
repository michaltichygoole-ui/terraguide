# TerraGuide architecture

TerraGuide runs as a static Vite application. The browser handles editing, map drawing and exports. Python prepares the [regional data](data.md) in advance. GitHub Actions verifies and publishes the resulting site. Keep asset paths relative to the application base so a build works under a GitHub Pages project path.

## From a destination to a map

1. [The Preact entry point](../src/main.tsx) initializes the editable `Config` from the URL fragment or defaults. [Editor](../src/Editor.tsx) updates that configuration. [Search](search.md) combines bundled destinations, a local settlement index, coordinate parsing and a separate lookup of curated sights. A search result can lie outside the packaged map coverage.
2. [MapView](../src/MapView.tsx) converts the current center, radius and screen dimensions into a [Web Mercator projection](../src/geo.ts). Geographic coordinate pairs use WGS84 longitude then latitude. Radii use metres. Label offsets use drawing coordinates. The projection accounts for editor panels, wraps longitude at the antimeridian and computes the scale bar from ground resolution at the center.
3. [The data loader](../src/data.ts) selects overlays by the region containing the center. It resolves each XYZ tile against the packaged zoom and tile ranges, then requests uncovered tiles from OpenFreeMap when available. Up to four tile requests run concurrently. [The worker](../src/tile.worker.ts) decodes vector geometry into grouped path strings and label candidates. The main thread builds and caches Canvas `Path2D` objects. A change of view cancels pending work and prevents stale results from replacing the current scene.
4. `placesFor` combines [curated records](attractions.md) with nearby named tile features. The [ranking module](ranking.md) scores the available evidence against traveller interests and applies density, pinning and diversity preferences. The function checks IDs, aliases and proximity, applies exclusions and ordering, incorporates custom points and assigns numbers. Services and stops form a separate symbol layer. Nearest-stop distances are straight-line estimates. [Route overlays](transport.md) preserve available geometry and feed validity.

## Local trip planning

- [Regional supplements](mobility.md) store services and walking graphs separately. [The loader](../src/mobility.ts) caches up to two service packs. [Nearby search](../src/Nearby.tsx) filters [service records](services.md) independently of the sight limit. Explicitly adding a service as a stop creates a numbered personal point.
- [The planner](../src/Planner.tsx) passes selected stops and validated trip preferences to [a worker](../src/trip.worker.ts). The worker loads one regional network on demand. [The router](../src/route.ts) uses directed Dijkstra searches for distances and path geometry. [The scheduler](itineraries.md) evaluates day assignments against time and walking budgets. Estimated access distances remain separate from routed geometry.
- An active itinerary retains its numbered selection and original print frame while the user moves around the map. Project files store preferences and edits. Recalculate routes after reopening. [The gallery](../scripts/examples.mjs) exercises these features using the same offline data in the production build.

## Drawing and export

[The renderer](../src/draw.ts) draws the basemap, route geometry, numbered markers, illustrations, service symbols and labels. Its [layout rules](cartography.md) use a spatial grid. The renderer reserves rectangles for occupied areas, tries alternate label positions and returns hit targets for pointer interaction. Dense views may show a marker without its full name. The list and print index retain the name.

[The export adapter](../src/exporter.ts) uses one selection for the overview, detail map and guide. Each print frame gets its own projection and loads tiles for its physical aspect ratio. A print frame can extend beyond a downloaded area. Missing data stops the export to prevent blank sections.

[The print composer](../src/print.ts) lays out pages in millimetres. PDF pages embed raster maps drawn at the selected resolution, with embedded fonts for supported page text. Unsupported text lines use a browser-rendered bitmap. The 42-megapixel page limit bounds raster allocations. [Geographic exports](exchange.md) preserve selected points, imported segments and routed legs. [Batch rendering](batch.md) calls the same browser code through Playwright with external tile requests blocked.

## Extending the editor

- **Styles and layers.** Register IDs in [data.ts](../src/data.ts), add names in [destinations.ts](../src/destinations.ts), and update the palette or feature rules in [draw.ts](../src/draw.ts). Templates set layer and style defaults. Check editor controls, export legends and CLI validation when adding options.
- **Languages.** The interface preference is separate from the map language in `Config.lang`. Czech and English currently use paired strings. A new locale requires updating the language type, controls, [UI helpers](../src/ui.tsx), tile name fallback, descriptions, [dialogs](../src/Windows.tsx), print text and project validation. Verify glyph coverage in the browser and PDF.
- **Storage.** [Projects](storage.md) live in IndexedDB or exported JSON. Shared links omit private notes and tracks but expose the map center. [The build script](../scripts/seal.mjs) generates a service worker with file hashes. [Offline controls](../src/offline.ts) manage first-party regional packages independently of projects. Keep external tiles outside the offline cache.

Follow [the verification and publishing procedure](operations.md) after changes. Test both a wide screen and a phone, then reopen a downloaded region offline and export a guide.

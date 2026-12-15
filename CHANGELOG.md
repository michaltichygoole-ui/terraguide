# Change log

## 0.1.0 — initial development version

### Editor

- Added local search for 50,751 settlements, selected landmarks, coordinates and bounding boxes. The editor also accepts GPX tracks and a browser location fix with permission.
- Added eight map templates, ten visual styles, independent Czech and English map and interface settings, numbered sights and eight original Prague landmark illustrations.
- Added personal points and notes, label positioning, selection and ordering controls, local project storage, JSON backups and share links.

### Maps and guides

- Added browser rendering from OSM vector tiles with a geographic scale bar and label collision checks.
- Added PDF maps and guides, PNG and JPEG, print preview, optional QR codes, and GeoJSON, GPX and KML downloads.
- Added offline installation, downloads for 12 regional extracts and a local batch renderer for the bundled data.

### Data and publishing

- Added 104 documented sights with original Czech and English descriptions, four Czech walking overlays and two PID transit overlays. The initial PID feed is valid from 14 to 27 December 2026.
- Added a versioned source registry, data manifests, checksums and validation. Scheduled refreshes produce changed files for review.
- Added automated application and data checks, a manual map generation workflow and a GitHub Pages deployment workflow.

### Known limits

Regional packages cover selected rectangles. Additional interactive map views depend on online tile availability. PDF maps embed raster cartography. Live departures, pedestrian routing, elevation contours and multi-sheet atlases remain outside this version.

### Next tasks

1. Review the [scheduled data updates](docs/data.md) before the PID snapshot expires. Compare a known stop and line in both covered areas, refresh the dated sample maps and validate the new catalog.
2. Expand [offline coverage](docs/offline.md) with a Brno package and check a wide print view offline. Measure the storage and bandwidth costs before adding larger Czech areas. Test downloads and 300 DPI export on physical Android and iOS devices.
3. Extract the Czech and English string pairs into locale catalogs. Check missing keys, supported fonts and long labels in the editor and guide before accepting further translations.
4. Add licensed elevation data and test contours against known elevations in Krkonoše. Build route-based itineraries from a walkable network, including tests for disconnected paths and access restrictions.
5. Add a vector output mode and a shared scale across overlapping atlas sheets. Verify the sheet index, edge labels, credits and memory use with large-format print fixtures.

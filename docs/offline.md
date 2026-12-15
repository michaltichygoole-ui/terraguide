# Using TerraGuide without a connection

1. Visit the production site over HTTPS in the browser you will take on your trip. On a development computer use `npm run build` followed by `npm run preview` on localhost.
2. Select a bundled destination and download its region while connected. Wait for the region to appear in the downloaded list. Save an editable project separately if you want to keep custom points and settings.
3. Switch off the network and reopen the same site in the same browser profile. Open the saved project or choose the destination again. Test the desired print format as well as the screen view before leaving.
4. Use the browser's install or add-to-home-screen command if available. The installation UI varies by browser. TerraGuide can also reopen offline as a regular browser tab.

Visiting a map caches the local files used by that view. An explicit region download also includes the other bundled tiles and available layers for the region. Only complete, explicitly requested packages appear in the downloaded list. Package sizes depend on the data version. The bundled snapshot ranges from approximately 0.54 MB for Santa Maria to 34.89 MB for Paris, plus the shared application. Each of the 13 explicit downloads includes [services and a walking network](mobility.md). Opening just the map can leave the graph uncached. Test a new itinerary without a network connection before travel. [Package sizes and coverage](data-coverage.md).

The coverage of each package is a rectangle at a fixed source zoom. View bounds change with screen size, print orientation and the zoom level. A wide map or print frame can extend outside the package. Reduce the radius or recenter the map if part of the background is unavailable. The application stores no third-party online map tiles for offline use. The global search index can find destinations where no package exists.

Reopen a saved map to regenerate the guide using the cached data. A downloaded PDF or image can be opened directly on the device. Confirm transit data dates in the app or the export before relying on them. The geographic overlays describe a snapshot and cannot provide current departures.

## Removal and privacy

Removing a package also removes its local map files from Cache Storage, except files needed by another downloaded package. A map that is currently open can stay visible from memory. Opening the same area later while connected can cache its tiles again. Files fetched before a cancellation or connection failure can be reused on retry. The application code, fonts, search index and metadata remain available after removing a package.

Browser site-data controls can clear the entire cache and the separate project library. First save private projects as JSON backups, as described in [project storage](storage.md). Devices can evict data when short of space. Private browsing and some managed devices restrict persistent storage. The browser's HTTP cache is separate from application-managed storage.

## Release mechanics

- [scripts/seal.mjs](../scripts/seal.mjs) runs after Vite. It verifies all regional file hashes against the [data manifest](../public/data/v1/manifest.json), generates `dist/sw.js` from the exact published file list and rejects a static site larger than 700,000,000 bytes including the worker.
- [src/offline.ts](../src/offline.ts) registers the worker only in supported production builds. Cache names include the worker scope. Requests for external origins, unlisted assets and byte ranges pass through to the browser. The service worker checks SHA-256 integrity on network retrieval. Up to four files are fetched at once per package.
- Every release has a distinct application cache. Regional files use their content hashes as cache keys. An update reuses unchanged maps and stages required changed files for previously selected packages. Installation must succeed before the new worker can take over. When installation fails, the last active version continues to serve its data. Close all tabs and installed app windows for the site, then reopen to activate a waiting update.
- Search, fonts, scripts, print modules, illustrations and metadata are available after successful installation. The app can draw before its worker takes control. On first installation the app asks the worker to cache the bundled map assets requested during startup.
- An explicit region is marked as saved only after its files are cached. The downloaded list checks that all required files are still present. A failed or cancelled job can be retried. Removing a region leaves saved projects intact.

## Verification

Run the production build and open it over localhost. In browser developer tools, verify a worker under the expected site path and examine Cache Storage. Download Karlštejn, go offline, reload the site at `#karlstejn`, and check the map, trails, transport and PDF generation. Reconnect and remove the package. Confirm that the downloaded list no longer shows it. A package download interrupted by a lost network connection should never be reported as complete.

## Checking a package

Open **My maps** for the estimated storage left for this site when the browser exposes that estimate. Each region lists its uncompressed size, basemap and network dates, and any hiking or PID overlay. **Check packages and updates** asks the browser to check the published worker and counts the explicitly downloaded regions whose required cache entries are present. This checks file presence. The SHA-256 integrity check takes place when the files are fetched. A pending release stages updates to downloaded regions automatically. Close all TerraGuide tabs after it finishes and reopen to activate it. Keep a PDF of your itinerary for reading without recalculation.

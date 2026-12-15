# Saving a project and sharing a view

| Action | What it preserves | Where it goes |
| --- | --- | --- |
| Save on this device | The current project, including private points, notes and GPX segments | IndexedDB for the current site and browser profile |
| Download a JSON project | The same editable settings and personal data | A local file chosen by the user |
| Share a link or QR code | Destination, center, radius, template, map style, layers, landmark limit, map language, label size and accent color | The part of the URL after `#` |

A shared link omits custom points, notes, GPX tracks, title, hidden items, manual ordering and label offsets. It **does reveal the destination and the center coordinates**, which may be a GPS position. Review the map area before sharing. A QR code carries the same information. A printed map, guide or geographic export may visibly include personal details.

The 0.2 project reader accepts older projects with missing optional sections. It validates profiles, pinned IDs, service preferences, visits and trip budgets. Recalculate the itinerary after opening the project. The viewer discards precomputed routes on import and rebuilds them against the available graph. Share links omit these settings.

A link opens the map with the current published data. The list of sights can change after a data update. Keep a PDF or PNG if the exact appearance matters.

## Local library

Each save creates a new snapshot. Entries appear newest first. Deleting an entry removes that snapshot from the current browser. It does not erase exported files. Project storage and offline map tile caches have separate lifecycles.

The library uses the `maps` object store in the `terraguide` IndexedDB database, version 1. Browser storage belongs to an origin. Sites hosted at different paths of the same origin can have access to the same storage. There is no application-level encryption, account sync or server backup. Private browsing, site-data cleanup, browser storage pressure and a change of origin can all affect availability. Download a JSON backup before clearing site data or changing devices. Treat the backup as private.

## Project format

The JSON file is a UTF-8 serialization of `Config` from [src/data.ts](../src/data.ts). The loader in [src/storage.ts](../src/storage.ts) reconstructs the approved fields. Imported points use `type: "user"` and their own unique ID beginning with `user`. Linked sources and custom attributions are discarded on import. Colors are six-digit RGB values with a leading `#`.

Coordinates in tracks are pairs ordered as longitude then latitude. Track segments stay separate. Coordinates must fit Web Mercator. The loader accepts at most 5,000,000 bytes, 50,000 total track points, 100 custom points and a landmark limit from 1 to 100. A project stores settings and geometry. Map tiles, fonts and other assets come from the app and data packages.

## Links

The twelve prebuilt areas support short fragments such as `#prague`, `#cesky-krumlov` and `#krkonose`. Configured views use version 1 URL parameters in the fragment. The fragment is visible in the address bar and browser history. The browser excludes it from the HTTP request for the page. Loading the area can still request map tiles that identify the area. Invalid fragments fall back to the initial map.

Run `npm test -- tests/storage.test.ts` to check the project reader, sharing rules, example links and malformed inputs.

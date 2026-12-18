# Privacy in TerraGuide

TerraGuide is a static application. It has no user accounts, analytics beacons or application server collecting a history of your movements. Destination search, imported GPX parsing and ordinary map exports run in your browser. A maintainer can separately run a batch job on GitHub Actions.

## What stays on the device

- The browser downloads a searchable settlement index. It matches your typed query locally.
- Location access is optional. The location control asks the browser for permission unless the browser already has a decision for this site. Revoke permission in your browser's site settings.
- A saved project can contain a map center, custom locations, notes, tracks, pinned places and services, traveller profiles, accessibility preferences, trip dates, daily budgets and start or end locations. The app computes paths and nearby searches locally. A worker can load the selected regional network from the hosting provider. Profile and routing choices are never submitted to an external routing service. Saved maps use the browser's IndexedDB database named `terraguide`. Files exported to your device remain wherever you save them.
- The service worker can store the application shell and local regional data in browser caches. An offline package can reveal the region you selected to another person with access to the browser profile. These caches are subject to browser storage quotas and eviction.

Delete saved maps when you no longer need them. To clear all browser-held projects, settings and caches, remove site data for the hosting origin. This can affect other applications on the same origin. On a project page under `michaltichygoole-ui.github.io`, origin-level storage is shared with other pages on that hostname. Use a separate browser profile or an isolated host for sensitive projects. Delete downloaded files and shared copies separately.

## Requests that can reveal a place

The hosting provider receives ordinary requests for application assets, indexes, regional files and tiles. File paths and tile coordinates may identify a viewed area. On GitHub Pages, GitHub logs visitor IP addresses for security. See [GitHub Pages data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) and [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

When a view extends beyond local coverage or needs a different tile zoom, the browser can request the tile index and vector tiles from `tiles.openfreemap.org`. The provider and its infrastructure may receive your IP address, browser headers and the tile addresses requested. This can disclose an approximate location, including an area around a GPS fix or an imported track. The application does not add these remote tiles to its own offline packages. Normal browser HTTP caching may apply. See [OpenFreeMap’s terms](https://openfreemap.org/tos/).

With **Hiking trails** enabled, the browser requests visible tiles from `tile.waymarkedtrails.org` even within a downloaded region when online. The provider can receive an IP address, the referring origin and tile coordinates that reveal the viewed area. Hiking and nature presets can enable this layer. Switch it off to stop requests. The browser remembers manual changes in localStorage under `tg-hiking`. Explicit project or link settings take precedence. Only local trail data is included in offline packages and map files. Entered opening times stay in the local project.

Opening a source or navigation link contacts that provider. A navigation link can contain an explicit point or destination. Review the destination before following such links.

## Before sharing

A [share link or QR code](docs/storage.md) exposes map settings and coordinates. Its fragment after `#` includes the view center, radius, layers and style. It can also include a place name and bounding box. Custom points, notes, imported track vertices, profiles, service filters, pinned items and itinerary settings are omitted. The centered view can still identify a sensitive place. A URL fragment stays out of the initial HTTP request, but anyone with the link can read it. Browser history and messaging services can retain full links. Loading a shared map also triggers requests for the area.

Project JSON files, maps and geographic exports can contain personal locations or notes. Inspect each file before sending it. For private destinations, use local rendering. Treat GitHub Actions parameters, workflow logs, issues, pull requests and artifacts on a public repository as public information.

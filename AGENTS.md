# Working on TerraGuide

TerraGuide is a static browser application. Keep it independent of other repositories. Preserve deployment below a project subpath, the local data mode and the separation between published data and personal files.

## Source layout

- `src/data.ts` loads vector tiles and overlays, matches stops and selects attractions.
- `src/geo.ts`, `src/tile.worker.ts` and `src/draw.ts` handle geographic calculations, decoding and canvas cartography.
- `src/search.ts`, `src/sights.ts` and `src/storage.ts` cover search, editorial data and local projects.
- `src/exporter.ts`, `src/print.ts` and `src/exchange.ts` build map and guide outputs. Keep marker numbers consistent between the screen, print legend, guide and geographic files.
- `public/data/v1/` holds published extracts and manifests. Edit inputs in `scripts/` and the underlying source modules, then regenerate derived metadata.
- `scripts/seal.mjs` finalizes the production worker and checks the deployment size. Build artifacts in `dist/` are disposable.

## Verification

Follow [CONTRIBUTING.md](CONTRIBUTING.md) for installation and test commands. Use local fixtures for routine tests. Run `npm test` and `npm run build` after application changes. Exercise affected flows with `npm run e2e`. Check the production preview for offline behavior.

After data changes, run `python scripts/build_data/update.py --index`, `python scripts/build_data/validate.py` and the relevant Python tests. Use `--index` for local work. Calling the updater without options can fetch a new release. Preserve the last valid snapshot on failure.

## Data quality and privacy

- Use WGS84 longitude then latitude internally. Preserve disconnected geometry and indicate straight-line distances. Avoid implied departures, unverified opening hours and invented site histories.
- Keep source timestamps distinct from build dates and retain [attribution](ATTRIBUTION.md) in exports. Review licenses before publishing new inputs.
- Keep imports and share links untrusted. Keep user projects, GPS records, tokens and raw archives out of the repository and public builds.
- Never add remote interactive tile URLs to service-worker precaching. Respect source operating limits and use distribution archives for batch data preparation.

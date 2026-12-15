# Contributing to TerraGuide

Use a small branch for one feature, fix or region. Describe the affected map or workflow, the expected result and the check that reproduces the problem. Public issues and test fixtures should use public landmarks or synthetic tracks.

## Run locally

Use Node.js 24, npm, Python 3.12 and a system time-zone database. From the repository root, install the locked application dependencies and the data tools in an isolated environment.

```sh
npm ci
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/build_data/requirements.txt -r scripts/transport/requirements.txt
npm run dev
```

Open the local address printed by Vite. To test offline installation, run `npm run build` and `npm run preview` and visit localhost. The production worker is disabled in development.

## Before opening a pull request

Run the following checks after activating the virtual environment. The browser suite needs Chromium. Install it once with `npx playwright install chromium` on a system with its runtime libraries.

```sh
npm test
python scripts/build_data/validate.py
python -m unittest discover -s tests/data
python -m unittest discover -s tests/transport
npm run build
npm run e2e
```

Keep tests local. Check representative desktop and mobile layouts, a high-density city center, a rural view, and a view without transport data when changing map rendering. Compare numbers, scale, diacritics and credits in the preview and an exported document. Include screenshots if the visual result changes.

## Working with data

- [Regional data](docs/data.md) covers individual areas, updates and manifests.
- [Destination search](docs/search.md) explains the settlement index and GPX input.
- [Editorial records](docs/attractions.md) document coordinates, sources and bilingual copy.
- [Transport and hiking](docs/transport.md) covers GTFS validation, availability, route geometry and refresh commands.
- [Geographic exports](docs/exchange.md) describes the metadata and segment guarantees.

Preserve author and license details in [the provider registry](scripts/build_data/providers.json). Verify redistribution rights before committing new files. Regenerate catalogs and checksums from changed payloads with `python scripts/build_data/update.py --index`, then validate. Review changed files and compressed and uncompressed sizes. Keep raw source archives, generated personal maps, credentials and development environments out of Git.

For dependency changes, commit the updated lockfile, run `node scripts/notices.mjs`, and review the [software notices](public/licenses/THIRD_PARTY.txt). Document any bundled license texts missing from package distributions in `docs/licenses/` and include them in the generator.

The main branch [deploys to GitHub Pages](docs/operations.md) after checks. Data refresh jobs produce review artifacts. Inspect output and provenance before merging. See [SECURITY.md](SECURITY.md) for private vulnerability reporting and [DATA_LICENSES.md](DATA_LICENSES.md) for terms. Original code and prose contributed here are covered by the [Apache 2.0 license](LICENSE).

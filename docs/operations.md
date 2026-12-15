# Running and publishing TerraGuide

TerraGuide serves a static directory. The normal editor and exports run in the browser. The publication and refresh jobs run separately on GitHub Actions. No personal access token belongs in the application, the site archive or the repository.

## Reproduce the checks

Use Node.js 24 with npm, Python 3.12 with a time-zone database and a Chromium browser. From a clean checkout on Linux, run these commands.

```sh
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r scripts/build_data/requirements.txt
npm ci
python scripts/build_data/validate.py
python -m scripts.mobility.validate
python -m unittest discover -s tests/data
python -m unittest discover -s tests/transport
npm run lint
npm test
npm run build
npx playwright install --with-deps chromium
npm run e2e
npm run samples
python scripts/build_data/validate.py dist/data/v1
npx vite preview --host 127.0.0.1
```

The Playwright installation step installs Linux packages and may require administrator privileges. With the system dependencies in place, use `npx playwright install chromium` instead. For interactive development use `npx vite --host 127.0.0.1`. Serve the build over HTTP on localhost or HTTPS on a deployed host so the browser can fetch local files, initialize workers and use offline storage. The production tree is `dist/`. The relative Vite base also works under a repository path.

## Deploy to GitHub Pages

The canonical project is [michaltichygoole-ui/terraguide](https://github.com/michaltichygoole-ui/terraguide). Its expected Pages address is [michaltichygoole-ui.github.io/terraguide/](https://michaltichygoole-ui.github.io/terraguide/). In a fork, adjust the canonical URL, sitemap, robots file, Open Graph metadata and any hard-coded public links or QR destinations for your own host.

1. In the repository's **Settings → Pages**, set **Build and deployment → Source** to **GitHub Actions**. Allow the pinned GitHub-owned actions in this repository. Restrict deployments to `main` in the `github-pages` environment.
2. Push a development branch and open a pull request. The [verification workflow](../.github/workflows/ci.yml) runs on pull requests and pushes to `develop`. It reads source code, validates the local snapshots, tests the app and runs Chromium against the built site. Check its output before merging.
3. On each push to `main`, [Publish TerraGuide](../.github/workflows/deploy.yml) calls this same verification workflow and packages the tested `dist/` tree with a `release.txt` identifying the commit. The validation step rejects missing files, symlinks, inconsistent data and oversized builds. A failed build never enters the deployment job. Only that job gets Pages write and OpenID Connect permissions. One publication runs at a time.
4. The deployment job uses GitHub's returned URL. It retries the SHA, home page and catalog checks during propagation. The site may already be live if these checks fail. Review the error and verify the site before retrying or rolling back.

To rerun the current main revision after fixing a Pages setting, use **Actions → Publish TerraGuide → Run workflow → main**. The equivalent commands below require GitHub CLI access to Actions.

```sh
gh workflow run deploy.yml --ref main
gh run list --workflow deploy.yml --limit 3
```

When a build succeeds, compare the live deployment with the branch head and inspect its data. Run from a clone with the canonical repository as `origin`.

```sh
site=https://michaltichygoole-ui.github.io/terraguide
git fetch origin main
sha=$(git rev-parse origin/main)
test "$(curl -fsSL "$site/release.txt?revision=$sha")" = "$sha"
curl -fsSL "$site/data/v1/status.json?revision=$sha" | python -m json.tool
```

## Restore a known good version

Recover the complete app and dataset from a successful Pages run. This approach creates a reviewable commit and preserves repository history. Start from a clean working tree. Set `GOOD_SHA` to the verified commit from the last successful deployment. Review changes made since then before continuing, especially credential and security fixes.

```sh
git fetch origin main
git switch -c restore-terraguide origin/main
git log --oneline "$GOOD_SHA"..HEAD
git restore --source="$GOOD_SHA" --staged --worktree -- .
git diff --cached --stat
```

Run the checks above. If the restored files are correct, publish a review branch and merge it after inspection.

```sh
git commit -m "Restore verified TerraGuide release $GOOD_SHA"
git push -u origin restore-terraguide
gh pr create --base main --head restore-terraguide --fill
```

Verify the new deployment SHA on a fresh browser session. Existing tabs can still use the previous service worker. Open the app online, close all tabs for the site and reopen it to let the new worker take control. Updates include the current versions of previously downloaded regional packs.

See also [0.2 performance and release checks](performance.md).

## Measured performance

The [first public build](https://github.com/michaltichygoole-ui/terraguide/commit/e4597946b80185fafd9df1d92e52603eb450a1c7) was measured on GitHub Pages using headless Chromium 156 on Linux, Czech locale and an unthrottled network. Three new Playwright browser contexts opened the default Prague map at 1270 × 802 CSS pixels. Each context started with empty site storage. DNS, connection and CDN caches may have been warm. These wall-clock times include browser automation overhead.

| Action | Median | Range |
| --- | ---: | ---: |
| Start navigation to visible destination field | 0.83 s | 0.82–1.55 s |
| Start navigation to ready Prague map | 1.78 s | 1.76–2.84 s |
| Open export dialog to visible preview | 0.94 s | 0.75–1.12 s |
| Request A4 PDF at 300 DPI to completed download | 1.45 s | 1.22–1.47 s |

One additional run used Chromium touch emulation at 390 × 844 CSS pixels and a device scale factor of 2. The map took 2.41 s and the PDF took 1.42 s. This checks the mobile layout on the same host. Physical phones can have different memory limits and CPU speeds. In a separate offline check, Český Krumlov opened in a new tab in 1.42 s after downloading the region and disabling network access.

To repeat the measurements, use the selectors in the [editor tests](../tests/browser/app.spec.ts) and [export tests](../tests/browser/export.spec.ts). Start a monotonic timer before navigation. Record the first visible destination field and the first visible element matching `[data-ready=true]` relative to that start. Time the export click until the dialog canvas appears, then the download click until the file is available on disk. Keep the 1.5 km radius, ten sights and default print settings. Report the browser, viewport, connection, revision and sample count alongside results. Repeated local tests can run against the production preview without contacting remote map providers.

The initial build contains 110.85 MB of static files. The service worker installs 39 shared files totaling 3.84 MB before compression. Regional map files load on demand. Downloading all regional packages is optional. The sample PDFs and images stay outside the installation cache.

## Capacity and cost

[GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) checked on 14 December 2026 specify the following.

| Item | Provider guidance | Project practice |
| --- | --- | --- |
| Source repository | 1 GB recommended | Keep upstream archives out of Git. Monitor history as tile versions accumulate. |
| Published site | 1 GB maximum | The CI ceiling is 700,000,000 bytes for the entire site, including web assets. |
| Pages deployment | 10-minute timeout | Build and test first. Upload a single tested artifact with one-day retention. |
| Bandwidth | Soft limit of 100 GB per month | Load individual tiles and regional layers on demand. Check usage before extending coverage. |
| Builds | Soft limit of 10 per hour, with an exception for custom Actions publication | Serialize publication and keep data refresh jobs separate. |

The initial catalog uses approximately 90 MB. Serving the entire catalog to every visitor would use 100 GB in about 1,100 transfers before compression and caching. An ordinary visit requests a much smaller subset. GitHub may also apply request rate limits. Visit the [current Actions billing documentation](https://docs.github.com/en/billing/concepts/product-billing/github-actions) for current repository and runner terms. This project uses standard Linux runners. It does not configure paid hosting or paid APIs.

Use `git count-objects -vH`, `du -sh dist public/data/v1` and the Actions size summary to monitor growth. If history or bandwidth approaches a limit, review tile counts, zoom and publication frequency. Consider a separate, properly licensed data host before expanding geographic coverage. The [data update guide](data.md) explains how to inspect pending changes without replacing the live site.

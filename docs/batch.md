# Batch maps and guides

## Local rendering

Use Node.js 24 and the checked-in lockfile. Run the following in the project root.

```sh
npm ci
npx playwright install chromium
npm run build
npm run render -- --destination prague --format pdf,png,guide --lang cs --dpi 300
```

On Linux the renderer detects `/usr/bin/chromium` outside CI. You may set `CHROMIUM` to an absolute path for another compatible installation. On a minimal Linux runner, `npx playwright install --with-deps chromium` also installs system libraries.

The command uses Vite Preview on a temporary loopback port and the print engine from `dist/`. Build again after changes to code or data. The browser blocks external requests and disables service workers during batch runs. The city index can resolve towns outside the local map coverage, but a complete print frame must fit the packaged vector tiles. A request outside the pack fails. Reduce the radius or [add a data pack](../scripts/build_data/areas.json). The automated workflow does not download public interactive tiles.

The default directory is `generated/maps`. The example above writes `prague.pdf`, `prague.png`, and `prague-guide.pdf`. JPEG uses the extension `.jpg`. Only one map renders at a time. Chromium downloads each result into a temporary file. The renderer checks the file signature and byte count before replacing an earlier result with the same name. Errors stop the batch with a nonzero exit code. Earlier successful files remain in place. Choose distinct `--out` directories for variants of the same destination.

### Examples

Generate A4 samples for every region in the checked-in catalogue.

```sh
npm run render -- --all --lang cs --format png,pdf --dpi 150 --out generated/samples
```

Render two hiking guides with marked trails, numbered places and labels.

```sh
npm run render -- --destination karlstejn --destination krkonose \
  --format guide --lang en --template hiking --theme outdoor \
  --layers sights,hiking,labels --count 10 --paper A4 --dpi 200
```

Generate a map around central Prague and a second map from a bounding box.

```sh
npm run render -- --destination '50.0873,14.414' --radius 900 \
  --template transit --format jpeg --paper A3 --landscape --dpi 200
npm run render -- --destination 'bbox:14.40,50.08,14.42,50.09' --format png
```

### Parameters

Use `npm run render -- --help` for every accepted template, style and layer key.

| Option | Selection |
| --- | --- |
| `--destination` | Bundled ID, city name, latitude/longitude pair or `bbox:west,south,east,north`. Quote values with spaces. For a leading minus sign, use `--destination=-33.92,151.2`. City names select the first local match. Use an ID or coordinates to disambiguate. Repeat up to 50 times. |
| `--all` | All [built-in regions](../scripts/build_data/areas.json). Use this instead of `--destination`. |
| `--radius` | Integer metres from 150 to 100000, replacing the default extent or the extent calculated from bounding corners. A box sets the centre and covering radius. Paper proportions determine the final crop. |
| `--format` | Comma-separated `pdf`, `guide`, `png`, `jpeg`. The default is `pdf`. The guide is a separate PDF. |
| `--lang` | `cs` by default, or `en`. |
| `--template`, `--theme`, `--layers` | Destination defaults apply when omitted. Explicit style and layer settings override template defaults. Layer keys are comma-separated. |
| `--count` | Maximum number of sights from 1 to 100. Actual count depends on available data. |
| `--paper`, `--landscape` | ISO A0 to A5. A4 portrait by default. |
| `--dpi` | 150, 200, 300 or 600. Defaults to 300. The 42 megapixel ceiling limits A0 to 150, A1 to 200, A2 and A3 to 300, A4 and A5 to 600. |
| `--qr` | Include a QR code pointing to the project’s public map. The link encodes the map location. Review the site URL in [exporter.ts](../src/exporter.ts) before deploying a fork. |
| `--out` | Path relative to the project. Each segment starts with a letter or digit and uses ASCII letters, digits, hyphens, underscores or periods. Symbolic links are rejected. |

## GitHub Actions

Authorized maintainers can select **Actions → Generate maps and guides → Run workflow** and specify a destination or `all`. Select paper orientation using the paper dropdown. Leave optional fields blank or set to `auto` to keep defaults. The workflow accepts the same format, language, layer and style keys as the local renderer. QR codes are off for this workflow.

The [workflow](../.github/workflows/generate-map.yml) has read-only repository access. It runs only on manual dispatch and uploads a single archive under **Artifacts** for three days. No generated map is committed to Git or deployed to Pages. Public repository logs, workflow inputs, file names and artifacts can expose the requested location. Use local rendering for private destinations.

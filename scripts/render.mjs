#!/usr/bin/env node
/** Render the compiled browser app against packaged data, one map at a time. */
import { randomUUID, createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { lstat, mkdir, readFile, rename, unlink } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { chromium } from '@playwright/test'
import { preview } from 'vite'
import { examples } from './examples.mjs'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const help = `npm run samples    Build the release gallery in dist/examples/v2
npm run render -- --destination prague --format pdf,png,guide
npm run render -- --all --lang cs --dpi 150 --format png --out generated/maps

  --destination PLACE   Repeatable. City, region ID, latitude,longitude or bbox:w,s,e,n
  --all                 All regions from scripts/build_data/areas.json
  --format LIST         pdf,guide,png,jpeg (default pdf)
  --lang cs|en          Map and guide language (default cs)
  --template NAME       city,heritage,hiking,transit,holiday,nature,cycling,custom
  --theme NAME          classic,modern,history,nature,outdoor,minimal,contrast,dark,mono,transport
  --layers LIST         sights,transit,hiking,food,hotel,service,bike,labels,art
  --radius METRES       150 to 100000, subject to local data coverage
  --count NUMBER        Maximum number of sights (1 to 100)
  --paper SIZE          A0 to A5, Letter or Legal (default A4)
  --dpi NUMBER          150, 200, 300 or 600 (default 300), up to 42 megapixels
  --landscape           Use landscape orientation
  --qr                  Add QR link to the public interactive map
  --out DIRECTORY       Output directory relative to checkout (default generated/maps)
  --help                Show this help
`

function check(condition, message) {
  if (!condition) throw new Error(message)
}

function validate(request) {
  const match = (key, supported) => {
    check(supported.includes(request[key]), 'Invalid --' + key + '. Choose ' + supported.join(', ') + '.')
  }
  const csv = (key, supported) => {
    const parts = request[key].split(',').map(s => s.trim())
    check(parts.every(p => supported.includes(p)), 'Invalid --' + key + '. Choose from ' + supported.join(', ') + '.')
    return [...new Set(parts)]
  }
  match('lang', ['cs', 'en'])
  match('paper', ['A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'Letter', 'Legal'])
  match('dpi', ['150', '200', '300', '600'])
  const dpi = Number(request.dpi)
  const maxDpi = request.paper==='Letter'?600:request.paper==='Legal'?300:[150, 200, 300, 300, 600, 600][Number(request.paper[1])]
  check(dpi <= maxDpi, request.paper + ' at ' + dpi + ' DPI exceeds the 42 MP limit. Use ' + maxDpi + ' DPI or less.')
  request.dpi = dpi
  if (request.template !== undefined) match('template', ['city', 'heritage', 'hiking', 'transit', 'holiday', 'nature', 'cycling', 'custom'])
  if (request.theme !== undefined) match('theme', ['classic', 'modern', 'history', 'nature', 'outdoor', 'minimal', 'contrast', 'dark', 'mono', 'transport'])
  if (request.layers !== undefined) request.layers = csv('layers', ['sights', 'transit', 'hiking', 'food', 'hotel', 'service', 'bike', 'labels', 'art'])
  for (const [key, min, max] of [['radius', 150, 100000], ['count', 1, 100]]) {
    if (request[key] === undefined) continue
    check(/^\d{1,6}$/.test(request[key]) && Number(request[key]) >= min && Number(request[key]) <= max,
      'Expected an integer from ' + min + ' to ' + max + ' for --' + key + '.')
    request[key] = Number(request[key])
  }
  return csv('format', ['pdf', 'guide', 'png', 'jpeg'])
}

async function options() {
  const { values } = parseArgs({ options: {
    help: { type: 'boolean', short: 'h' },
    destination: { type: 'string', multiple: true },
    all: { type: 'boolean' },
    format: { type: 'string', default: 'pdf' },
    lang: { type: 'string', default: 'cs' },
    template: { type: 'string' },
    theme: { type: 'string' },
    layers: { type: 'string' },
    radius: { type: 'string' },
    count: { type: 'string' },
    paper: { type: 'string', default: 'A4' },
    dpi: { type: 'string', default: '300' },
    landscape: { type: 'boolean', default: false },
    qr: { type: 'boolean', default: false },
    out: { type: 'string', default: 'generated/maps' },
  } })
  if (values.help) return
  const { all, destination, out, ...request } = values
  check(Boolean(all) !== Boolean(destination), 'Supply --destination or --all. See --help for examples.')
  const destinations = all
    ? JSON.parse(await readFile(join(root, 'scripts/build_data/areas.json'), 'utf8')).map(area => area.id)
    : destination.map(d => d.trim())
  check(destinations.length >= 1 && destinations.length <= 50, 'Use 1 to 50 destinations in each run.')
  for (const place of destinations) {
    // oxlint-disable-next-line no-control-regex -- Strip or reject control characters in untrusted input.
    check(place.length > 0 && place.length <= 256 && !/[\x00-\x1f\x7f<>]/.test(place), 'Invalid destination.')
  }
  const formats = validate(request)
  check(out.length <= 200 && out.split('/').every(part => /^[a-z0-9][a-z0-9_.-]*$/i.test(part)),
    'Choose a relative output path within the project, e.g. generated/maps.')
  return { destinations: [...new Set(destinations)], request, formats, out }
}

async function outputDirectory(out) {
  let directory = root
  for (const part of out.split('/')) {
    directory = join(directory, part)
    await mkdir(directory).catch(error => { if (error.code !== 'EEXIST') throw error })
    check((await lstat(directory)).isDirectory(), 'Expected a directory without symbolic links.')
  }
  return directory
}

function basename(place, used) {
  let slug = place.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-').slice(0, 68).replace(/^-|-$/g, '')
  if (!slug || used.has(slug) || used.has(slug + '-guide') || /^(con|nul|prn|aux|com\d|lpt\d)$/i.test(slug)) {
    slug = (slug || 'map') + '-' + createHash('sha256').update(place).digest('hex').slice(0, 10)
  }
  while (used.has(slug) || used.has(slug + '-guide')) slug += '-2'
  used.add(slug)
  used.add(slug + '-guide')
  return slug
}

async function render(page, request, filename) {
  const started = performance.now()
  const file = await page.evaluate(async opts => {
    const blob = await window.terraExport(opts)
    if (!(blob instanceof Blob) || !blob.size || blob.size > 256 * 1024 ** 2) throw Error('Invalid export size')
    const magic = opts.format === 'png' ? [137, 80, 78, 71, 13, 10, 26, 10]
      : opts.format === 'jpeg' ? [255, 216, 255] : [37, 80, 68, 70, 45]
    const header = new Uint8Array(await blob.slice(0, magic.length).arrayBuffer())
    if (!magic.every((b, i) => header[i] === b)) throw Error('Unexpected export format')
    return { url: URL.createObjectURL(blob), size: blob.size }
  }, request)

  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 15_000 }),
    page.evaluate(url => {
      const link = document.createElement('a')
      link.href = url
      link.download = 'map'
      link.click()
    }, file.url),
  ])
  const staging = filename + '.' + randomUUID() + '.tmp'
  try {
    await download.saveAs(staging)
    check((await lstat(staging)).size === file.size, 'Incomplete download.')
    await rename(staging, filename)
  } finally {
    await download.delete()
    await page.evaluate(url => URL.revokeObjectURL(url), file.url)
    await unlink(staging).catch(error => { if (error.code !== 'ENOENT') throw error })
  }
  console.info(relative(root, filename), file.size + ' bytes', Math.round(performance.now() - started) + ' ms')
}

async function main() {
  const gallery = process.argv.length === 3 && process.argv[2] === '--examples'
  const batch = gallery ? {request:{lang:'cs'},out:'dist/examples/v2'} : await options()
  if (!batch) return console.info(help)
  check(existsSync(join(root, 'dist/index.html')), 'Run npm run build before rendering.')
  const directory = await outputDirectory(batch.out)
  const site = await preview({
    root, logLevel: 'error',
    preview: { host: '127.0.0.1', port: 0, strictPort: true, open: false, cors: false },
  })
  let browser
  try {
    const url = site.resolvedUrls.local[0]
    const origin = new URL(url).origin
    const executablePath = process.env.CHROMIUM || (!process.env.CI && existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
    browser = await chromium.launch({ executablePath })
    const context = await browser.newContext({ serviceWorkers: 'block', locale: batch.request.lang === 'cs' ? 'cs-CZ' : 'en-US' })
    // Public interactive tile endpoints are outside the batch renderer's data contract.
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort('blockedbyclient'))
    const page = await context.newPage()
    page.on('pageerror', err => console.error(err.message))
    await page.goto(url)
    await page.waitForFunction(() => typeof window.terraExport === 'function', undefined, { timeout: 15_000 })
    if(gallery) {
      for (const [name,opts] of Object.entries(examples)) {
        await render(page,{lang:'cs',paper:'A4',format:'pdf',dpi:150,...opts},join(directory,name+'.pdf'))
      }
      return
    }
    const used = new Set()
    const suffix = { png: '.png', jpeg: '.jpg', pdf: '.pdf', guide: '-guide.pdf' }
    for (const destination of batch.destinations) {
      const name = basename(destination, used)
      for (const format of batch.formats) {
        const path = join(directory, name + suffix[format])
        const timeout = setTimeout(() => { void page.close().catch(() => {}) }, 180_000)
        try {
          await render(page, { ...batch.request, destination, format }, path)
        } catch (error) {
          throw new Error(relative(root, path) + ' failed. ' + (page.isClosed() ? 'Rendering timed out.' : error.message))
        } finally {
          clearTimeout(timeout)
        }
      }
    }
  } finally {
    await browser?.close()
    await site.close()
  }
}

main().catch(error => {
  // Avoid multiline workflow commands in diagnostics from user-supplied input.
  // oxlint-disable-next-line no-control-regex -- Strip or reject control characters in untrusted input.
  console.error('TerraGuide render failed. ' + error.message.replace(/[\x00-\x1f\x7f]+/g, ' '))
  process.exitCode = 1
})

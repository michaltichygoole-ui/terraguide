import { type PrintOptions, printMap, previewMap } from './print'
import {
  type Scene,
  type Config,
  type Layer,
  type Lang,
  type Theme,
  type Template,
  placesFor,
  loadScene,
  defaults,
  getRegions,
  templateSettings,
} from './data'
import { draw, artworks, palettes } from './draw'
import { distance, projection } from './geo'
import { exchange } from './exchange'
import { findPlaces, loadPlaces, bundledPlaces } from './search'
import { shareLink } from './storage'
import { destination, local, templateName, layerName } from './destinations'
export type Format = 'pdf' | 'guide' | 'jpeg' | 'png' | 'gpx' | 'kml' | 'geojson'
export type Sheet = {
  format: Format
  paper: PrintOptions['paper']
  dpi: number
  margin: number
  legend: boolean
  landscape: boolean
  qr: boolean
}
export const blankSheet: Sheet = {
  format: 'pdf',
  paper: 'A4',
  dpi: 300,
  margin: 10,
  legend: true,
  landscape: false,
  qr: true,
}
export const site = 'https://michaltichygoole-ui.github.io/terraguide/'
export function credits(c: Config, s: Scene) {
  const pid = c.layers.includes('transit') && s.transport?.metadata
  return [
    '© OpenStreetMap contributors · openstreetmap.org/copyright · © OpenMapTiles · OpenFreeMap',
    'Wikidata · CC0',
    'GeoNames (adapted) · geonames.org · CC BY 4.0 · creativecommons.org/licenses/by/4.0',
    pid ? pid.attribution + ' (' + pid.valid_from + ' – ' + pid.valid_until + ')' : '',
    c.layers.includes('hiking') && s.hiking ? 'Geofabrik · ODbL 1.0' : '',
  ]
    .filter(Boolean)
    .join('   /   ')
}
export async function makeDocument(
  c: Config,
  s: Scene,
  sheet: Sheet,
  signal: AbortSignal,
  progress?: (n: number, m: number) => void,
  batch = false,
) {
  const { list, extras } = placesFor(c, s)
  const cs = c.lang === 'cs',
    title = c.title || local(c.place, c.lang)
  const base = await getRegions()
  const attribution = credits(c, s)
  const key: NonNullable<PrintOptions['key']> = []
  const notes: NonNullable<PrintOptions['notes']> = []
  const cols = palettes[c.theme]
  if (list.length) key.push({ label: layerName(c.lang, 'sights'), color: c.accent, symbol: 'point' })
  key.push(
    { label: cs ? 'Vodní plochy' : 'Water', color: cols[4], symbol: 'line' },
    { label: cs ? 'Parky a lesy' : 'Parks & woods', color: cols[3] },
  )
  if (c.layers.includes('transit') && s.transport) {
    const pid = s.transport.metadata
    notes.push({
      title: 'PID · ' + pid.valid_from + ' – ' + pid.valid_until,
      text: cs
        ? 'Vybrané průběhy linek podle dat PID. Uvedené vzdálenosti k zastávkám jsou vzdušnou čarou. Aktuální spoje ověřte na pid.cz.'
        : 'Selected shapes from the PID feed. Distances to stops are straight-line estimates. Check departures at pid.cz.',
    })
    const routes = new Set<string>()
    for (const { properties: r } of s.transport.features) {
      if (r.kind === 'route' && r.mode === 'metro' && !routes.has(r.ref)) {
        routes.add(r.ref)
        key.push({ label: 'Metro ' + r.ref, color: r.color })
      }
    }
  }
  if (c.layers.includes('hiking') && s.hiking) {
    const names = new Set<string>(),
      colors = new Set<string>()
    for (const { geometry: g, properties: r } of s.hiking.features) {
      if (
        g.type === 'LineString' &&
        g.coordinates.some(([lon, lat]) => distance(c.view, { lon, lat }) <= c.view.radius)
      ) {
        if (r.name) names.add(r.name)
        colors.add(r.color)
      }
    }
    for (const color of [...colors].slice(0, 5)) key.push({ label: cs ? 'Pěší trasa' : 'Trail', color })
    if (names.size)
      notes.push({ title: layerName(c.lang, 'hiking'), text: [...names].slice(0, 4).join(' · ') })
  }
  for (const [k, col] of [
    ['food', '#cc6922'],
    ['service', '#26778c'],
    ['hotel', '#8457b8'],
  ] as const) {
    const matches = extras.filter((it) => it.group === k && distance(it, c.view) < c.view.radius)
    if (matches.length) {
      key.push({ label: layerName(c.lang, k), color: col, symbol: 'point' })
      notes.push({
        title: layerName(c.lang, k),
        text: matches
          .slice(0, 6)
          .map((i) => i.name)
          .join(' · '),
      })
    }
  }
  if (c.tracks.length) key.push({ label: 'GPX', color: '#9358c5' })
  const opts: PrintOptions = {
    ...sheet,
    lang: c.lang,
    title,
    subtitle: templateName(c.lang, c.template),
    url: sheet.qr ? shareLink(c, batch ? site : location.href) : undefined,
    places: list.map((it) =>
      it.type === 'user' ? { ...it, source: cs ? 'Vlastní poznámka' : 'Personal note' } : it,
    ),
    key,
    notes,
    attribution,
    updated: s.online ? undefined : s.reg?.source_updated_at,
    signal,
    progress,
    async drawMap(canvas, mm, detail) {
      signal.throwIfAborted()
      const dpr = mm / 4.55
      const view = { ...c.view, radius: c.view.radius * (detail ? 0.57 : 1.04) }
      const p = projection(view, canvas.width / dpr, canvas.height / dpr, 0, 0, true)
      const frame = await loadScene(view, base, p, signal)
      if (frame.missed || !frame.tiles.length)
        throw Error(
          cs
            ? 'Chybí část mapového podkladu. Zmenšete výřez nebo zkontrolujte připojení.'
            : 'Some map data is missing. Reduce the area or check the connection.',
        )
      draw(canvas, dpr, c, frame, p, list, extras, true)
    },
  }
  return {
    preview: () => previewMap(opts, sheet.format === 'guide' ? 'guide' : 'map'),
    output: async () => {
      const f = sheet.format
      if (f === 'gpx' || f === 'kml' || f === 'geojson')
        return exchange(f, title, list, c.tracks, attribution)
      return printMap(opts, f)
    },
  }
}
interface BatchRequest {
  destination: string
  lang?: Lang
  template?: Template
  theme?: Theme
  radius?: number
  count?: number
  layers?: Layer[]
  paper?: Sheet['paper']
  dpi?: number
  landscape?: boolean
  format: Format
  qr?: boolean
}
export async function batchExport(req: BatchRequest) {
  const place =
    bundledPlaces().find((p) => p.id === req.destination) ||
    findPlaces(await loadPlaces(), req.destination, 1)[0]
  if (!place) throw Error('Unknown destination')
  const c = destination(place, { ...defaults, lang: req.lang || 'en' })
  if (req.template) Object.assign(c, templateSettings(req.template))
  if (req.radius) c.view.radius = req.radius
  if (req.theme) c.theme = req.theme
  if (req.layers) c.layers = req.layers
  if (req.count) c.count = req.count
  const sheet = {
    ...blankSheet,
    paper: req.paper || 'A4',
    landscape: !!req.landscape,
    format: req.format,
    qr: !!req.qr,
    dpi: req.dpi || 300,
  }
  const signal = new AbortController().signal
  await Promise.all([document.fonts.ready, artworks()])
  const s = await loadScene(c.view, await getRegions(), projection(c.view, 800, 800), signal)
  if (s.missed || !s.tiles.length) throw Error('Data unavailable for ' + req.destination)
  return (await makeDocument(c, s, sheet, signal, undefined, true)).output()
}

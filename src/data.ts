import { selectPlaces, type Selection, type Rating } from './ranking'
import { practical, type ServicePack, type Service, type ServiceSettings } from './services'
import { getServices } from './mobility'
import type { Trip, TripSettings } from './trip'
import type { Raw, Label } from './tile.worker'
import { type View, type Projection, type Coord, inv, clamp, distance } from './geo'
import { sights, type Sight } from './sights'
import type { Place } from './search'
import { bundledPlaces } from './search'
export type Lang = 'cs' | 'en'
export const templates = [
  'city',
  'heritage',
  'hiking',
  'transit',
  'holiday',
  'nature',
  'cycling',
  'custom',
] as const
export const styles = [
  'classic',
  'modern',
  'history',
  'nature',
  'outdoor',
  'minimal',
  'contrast',
  'dark',
  'mono',
  'transport',
] as const
export const layers = [
  'sights',
  'transit',
  'hiking',
  'contours',
  'food',
  'hotel',
  'service',
  'bike',
  'labels',
  'art',
] as const
export type Layer = (typeof layers)[number]
export type Template = (typeof templates)[number]
export type Theme = (typeof styles)[number]
export type Edit = { name?: string; note?: string; minutes?: number; day?: number; required?: boolean }
export type Item = {
  rating?: Rating
  service?: Service
  minutes?: number
  required?: boolean
  day?: number
  note?: string
  altName?: string
  lon: number
  lat: number
  id: string
  name: string
  description: string
  url?: string
  type: string
  date?: string
  source?: string
  group?: string
  number?: number
  transit?: string
  mode?: string
  color?: string
}
export type Config = {
  selection?: Selection
  services?: ServiceSettings
  trip?: TripSettings
  itinerary?: Trip
  activeDay?: number
  edits?: Record<string, Edit>
  bilingual?: boolean
  place: Place
  view: View
  template: Template
  theme: Theme
  lang: Lang
  count: number
  layers: Layer[]
  custom: Item[]
  tracks: Coord[][]
  hidden: string[]
  order: string[]
  title: string
  size: number
  offsets: Record<string, Coord>
  accent: string
}
export const defaults: Config = {
  place: bundledPlaces()[0],
  view: { lon: 14.414, lat: 50.0873, radius: 1500 },
  template: 'city',
  theme: 'classic',
  lang: 'cs',
  count: 10,
  layers: ['sights', 'transit', 'labels', 'art'],
  custom: [],
  tracks: [],
  hidden: [],
  order: [],
  title: '',
  size: 1,
  offsets: {},
  accent: '#116551',
}
export function templateSettings(template: Template): Partial<Config> {
  const settings: Record<Template, [Theme, ...Layer[]]> = {
    city: ['classic', 'transit'],
    heritage: ['history'],
    hiking: ['outdoor', 'hiking', 'service'],
    transit: ['transport', 'transit'],
    holiday: ['modern', 'food', 'hotel', 'service'],
    nature: ['nature', 'hiking'],
    cycling: ['outdoor', 'bike', 'service'],
    custom: ['classic'],
  }
  if (template === 'custom') return { template }
  const [theme, ...all] = settings[template]
  return { template, theme, layers: ['sights', 'labels', 'art', ...all] }
}
export type RouteProps = {
  kind: 'route' | 'stop' | 'guidepost'
  mode: string
  osm_id?: number
  name: string
  ref: string
  color: string
  lines?: string[]
  ele?: string
  offset?: number
}
type Overlay = {
  metadata: {
    source: string
    attribution: string
    valid_from?: string
    valid_until?: string
    source_updated_at: string
  }
  features: {
    properties: RouteProps
    geometry: { type: 'Point'; coordinates: Coord } | { type: 'LineString'; coordinates: Coord[] }
  }[]
}
export type Region = {
  id: string
  layers: string[]
  name: string
  z: number
  tiles: number[]
  bounding_box: number[]
  center: Coord
  source_updated_at: string
}
export type Tile = {
  x: number
  y: number
  z: number
  labels: Label[]
  extent: number
  rawPaths?: Record<string, string>
  paths: Record<string, Path2D>
  remote: boolean
}
export type Scene = {
  tiles: Tile[]
  mobility?: ServicePack
  mobilityError?: boolean
  transport?: Overlay
  hiking?: Overlay
  reg?: Region
  missed: number
  online: boolean
}
export type ScenePt = Label & { lon: number; lat: number }
const base = import.meta.env.BASE_URL + 'data/v1/'
export async function getRegions(): Promise<Region[]> {
  return (await (await fetch(base + 'regions.json')).json()).regions
}
let worker: Worker,
  seq = 0
const waiting = new Map<number, { ok: (raw: Raw) => void; fail: (e: Error) => void }>()
function unpack(buffer: ArrayBuffer) {
  if (!worker) {
    worker = new Worker(new URL('./tile.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }) => {
      const promise = waiting.get(data.id)
      if (data.error) promise?.fail(new Error('Invalid vector tile'))
      else promise?.ok(data.raw)
      waiting.delete(data.id)
    }
    worker.onerror = () => {
      waiting.forEach((p) => p.fail(new Error('Worker failed')))
      waiting.clear()
    }
  }
  return new Promise<Raw>((ok, fail) => {
    const id = ++seq
    waiting.set(id, { ok, fail })
    worker.postMessage({ id, buffer }, [buffer])
  })
}
const cache = new Map<string, Promise<Tile>>()
let remote = ''
async function remoteURL() {
  if (!remote) {
    const res = await fetch('https://tiles.openfreemap.org/planet', { signal: AbortSignal.timeout(8500) })
    const url = (await res.json()).tiles[0]
    if (!/^https:\/\/tiles\.openfreemap\.org\/planet\/[a-z0-9_]+\/\{z\}\/\{x\}\/\{y\}\.pbf$/.test(url))
      throw Error('Tile URL')
    remote = url.split('{')[0]
  }
  return remote
}
async function tile(x: number, y: number, z: number, local: boolean, vector: boolean): Promise<Tile> {
  const xx = (x + 2 ** z) % 2 ** z
  const key = (local ? base + 'tiles/' : remote) + [z, xx, y].join('/') + '.pbf'
  let value = vector ? undefined : cache.get(key)
  if (value) return { ...(await value), x }
  value = (async () => {
    const res = await fetch(key, { signal: AbortSignal.timeout(12000) })
    if (!res.ok) throw Error('Tile not found')
    const buf = await res.arrayBuffer()
    if (buf.byteLength > 9000000 || !buf.byteLength) throw Error('Invalid length')
    const { labels, paths, extent } = await unpack(buf)
    return {
      x,
      y,
      z,
      labels,
      extent,
      remote: !local,
      rawPaths: vector ? paths : undefined,
      paths: vector ? {} : Object.fromEntries(Object.entries(paths).map(([k, d]) => [k, new Path2D(d)])),
    }
  })()
  // A vector export needs the path strings only until the document is written.
  if (vector) return value
  cache.set(key, value)
  if (cache.size > 42) cache.delete(cache.keys().next().value!)
  try {
    return await value
  } catch (e) {
    cache.delete(key)
    throw e
  }
}
const overlays = new Map<string, Overlay>()
async function overlay(reg: Region | undefined, mode: 'transport' | 'hiking') {
  if (!reg?.layers.includes(mode)) return
  const url = base + mode + '/' + reg.id + '.geojson'
  if (!overlays.has(url)) {
    const r = await fetch(url, { signal: AbortSignal.timeout(12000) })
    if (!r.ok) throw Error('No overlay')
    overlays.set(url, await r.json())
  }
  return overlays.get(url)
}
export function regionFor(v: View, regions: Region[]) {
  return regions.find(({ bounding_box: [w, s, e, n] }) => v.lon >= w && v.lon < e && v.lat >= s && v.lat < n)
}
export async function loadScene(
  v: View,
  regions: Region[],
  p: Projection,
  signal: AbortSignal,
  progress?: (n: number, m: number) => void,
  vector = false,
): Promise<Scene> {
  const reg = regionFor(v, regions)
  let z = reg?.z || clamp(Math.round(Math.log2(p.scale / 560)), 0, 14)
  while (z > 0 && (Math.max(p.width, p.height) * 2 ** z) / p.scale > 5.5) z--
  const n = 2 ** z,
    jobs: { x: number; y: number; local: boolean }[] = []
  for (
    let y = Math.max(0, Math.floor(p.y0 * n));
    y <= Math.min(n - 1, Math.floor((p.y0 + p.height / p.scale) * n));
    y++
  ) {
    for (let x = Math.floor(p.x0 * n); x <= Math.floor((p.x0 + p.width / p.scale) * n); x++) {
      const local = regions.some(
        (r) => r.z === z && x >= r.tiles[0] && x <= r.tiles[2] && y >= r.tiles[1] && y <= r.tiles[3],
      )
      jobs.push({ x, y, local })
    }
  }
  const online = jobs.some((j) => !j.local)
  let missed = 0,
    done = 0
  let mobilityError = false
  const supplemental = reg
    ? getServices(reg.id).catch(() => {
        mobilityError = true
        return undefined
      })
    : undefined
  const packs = Promise.all([
    overlay(reg, 'transport').catch(() => {
      missed++
      return undefined
    }),
    overlay(reg, 'hiking').catch(() => {
      missed++
      return undefined
    }),
  ])
  if (online && !remote) await remoteURL().catch(() => {})
  const tiles: Tile[] = [],
    total = jobs.length
  async function read() {
    while (jobs.length) {
      signal.throwIfAborted()
      const { x, y, local } = jobs.shift()!
      try {
        if (!local && !remote) throw Error('No connection')
        tiles.push(await tile(x, y, z, local, vector))
      } catch {
        missed++
      }
      if (!signal.aborted) progress?.(++done, total)
    }
  }
  await Promise.all(Array.from({ length: 4 }, read))
  const [transport, hiking] = await packs
  tiles.sort((a, b) => a.y - b.y || a.x - b.x)
  const mobility = await supplemental
  return { tiles, transport, hiking, reg, online, missed, mobility, mobilityError }
}
export function points(scene: Scene, v: View) {
  const all: ScenePt[] = []
  for (const t of scene.tiles) {
    for (const l of t.labels) {
      if (!['poi', 'mountain_peak'].includes(l.layer)) continue
      const [lon, lat] = inv((t.x + l.x / t.extent) / 2 ** t.z, (t.y + l.y / t.extent) / 2 ** t.z)
      if (Math.abs(lat - v.lat) * 111000 > v.radius * 2.7 || distance({ lon, lat }, v) > v.radius * 2.7)
        continue
      all.push({ ...l, lon, lat })
    }
  }
  return all
}
const kinds: Record<string, string> = {
  castle: 'hrad|castle',
  attraction: 'turistická zajímavost|attraction',
  museum: 'muzeum|museum',
  gallery: 'galerie|gallery',
  monument: 'památka|monument',
  theatre: 'divadlo|theatre',
  place_of_worship: 'sakrální stavba|place of worship',
  park: 'park|park',
  zoo: 'zoo|zoo',
  viewpoint: 'vyhlídka|viewpoint',
  peak: 'vrchol|peak',
  beach: 'pláž|beach',
  garden: 'zahrada|garden',
  memorial: 'památník|memorial',
  ruins: 'zřícenina|ruins',
  artwork: 'umělecké dílo|artwork',
  waterfall: 'vodopád|waterfall',
  archaeological_site: 'archeologické naleziště|archaeological site',
  aquarium: 'akvárium|aquarium',
  tower: 'věž|tower',
}
export function prioritize(s: Pick<Sight, 'type'> | { type: string }, template: Template) {
  if (
    ['nature', 'hiking', 'cycling'].includes(template) &&
    ['viewpoint', 'nature', 'park', 'view', 'peak', 'garden', 'waterfall'].includes(s.type)
  )
    return 20
  if (
    template === 'heritage' &&
    ['castle', 'church', 'museum', 'monument', 'place_of_worship'].includes(s.type)
  )
    return 20
  if (template === 'holiday' && s.type === 'beach') return 20
  return 0
}
const facilities: Record<string, string> = {
  bus_stop: 'autobusová zastávka|bus stop',
  station: 'stanice|station',
  stop: 'zastávka|stop',
  tram_stop: 'tramvajová zastávka|tram stop',
  bus: 'autobusová zastávka|bus stop',
  subway: 'metro|metro',
  railway: 'železniční zastávka|railway stop',
  restaurant: 'restaurace|restaurant',
  cafe: 'kavárna|café',
  bakery: 'pekárna|bakery',
  hotel: 'hotel|hotel',
  lodging: 'ubytování|accommodation',
  pharmacy: 'lékárna|pharmacy',
  information: 'informace|information',
  atm: 'bankomat|ATM',
  hospital: 'nemocnice|hospital',
  parking: 'parkování|parking',
  grocery: 'potraviny|groceries',
  shelter: 'přístřešek|shelter',
}
function asItem(p: ScenePt, lang: Lang, scene: Scene): Item {
  const name = lang === 'cs' ? p.cs : p.en,
    type = kinds[p.sub] ? p.sub : p.cls
  const desc =
    (kinds[type] || facilities[p.sub] || facilities[type])?.split('|')[lang === 'cs' ? 0 : 1] ||
    p.sub.replaceAll('_', ' ') ||
    type
  return {
    id: 'osm' + (p.id ?? p.lon + '-' + p.lat),
    lon: p.lon,
    lat: p.lat,
    name: name || desc,
    description: desc.charAt(0).toUpperCase() + desc.slice(1) + '.',
    type,
    source: 'OpenStreetMap',
    date: scene.online ? undefined : scene.reg?.source_updated_at,
    url: 'https://www.openstreetmap.org/?mlat=' + p.lat + '&mlon=' + p.lon + '#map=18/' + p.lat + '/' + p.lon,
  }
}
export function nearStop(p: Pick<Item, 'lon' | 'lat'>, stops: Item[], lang: Lang) {
  let near: Item | undefined,
    d = Infinity
  for (const s of stops) {
    const m = distance(p, s)
    if (m < d) {
      near = s
      d = m
    }
  }
  return near
    ? near.name +
        ' · ' +
        Math.round(d) +
        (lang === 'cs' ? ' m vzdušnou čarou' : ' m straight-line') +
        (near.description ? ' · ' + near.description : '')
    : undefined
}
const nameDiff = (a: string, b: string) => b && a.toLowerCase() !== b.toLowerCase()
export function placesFor(c: Config, scene: Scene) {
  const cs = c.lang === 'cs',
    v = c.view,
    all = points(scene, v)
  const extras: Item[] = [],
    stops: Item[] = []
  const wanted = (k: Layer) => c.layers.includes(k)
  for (const overlay of [scene.transport, scene.hiking]) {
    if (!overlay) continue
    for (const { properties: p, geometry: g } of overlay.features) {
      if (g.type !== 'Point') continue
      const [lon, lat] = g.coordinates
      const stop = p.kind === 'stop'
      const it: Item = {
        lon,
        lat,
        mode: p.mode,
        name: p.name || p.ref || (cs ? 'Rozcestník' : 'Guidepost'),
        description: [stop ? '' : p.ref, p.ele ? p.ele + ' m' : '', p.lines?.join(', ')]
          .filter(Boolean)
          .join(' · '),
        id: p.kind + lon + lat,
        type: p.kind,
        group: stop ? 'transit' : 'hiking',
        source: stop ? 'PID' : 'OpenStreetMap',
        color: p.color,
        date: overlay.metadata.source_updated_at?.slice(0, 10),
      }
      if (stop) stops.push(it)
      if (wanted(stop ? 'transit' : 'hiking')) extras.push(it)
    }
  }
  const possible: { item: Item; rank: number; aliases: string[] }[] = []
  for (const p of all) {
    const group: Layer | undefined = ['restaurant', 'cafe', 'bar', 'fast_food', 'bakery', 'beer'].includes(
      p.cls,
    )
      ? 'food'
      : ['lodging', 'campsite', 'hotel'].includes(p.cls)
        ? 'hotel'
        : ['pharmacy', 'information', 'atm', 'hospital', 'parking', 'grocery', 'shelter'].includes(p.cls)
          ? 'service'
          : !scene.transport && ['railway', 'bus'].includes(p.cls)
            ? 'transit'
            : undefined
    if (group) {
      const it = { ...asItem(p, c.lang, scene), group }
      if (group === 'transit' && p.name) stops.push(it)
      if (wanted(group)) extras.push(it)
    }
    const food = c.selection?.profiles.includes('food') && ['restaurant', 'cafe', 'bakery'].includes(p.cls)
    if (!p.name || !(kinds[p.sub] || kinds[p.cls] || food)) continue
    const d = distance(v, p)
    if (d > v.radius) continue
    const item = asItem(p, c.lang, scene)
    if (c.bilingual && nameDiff(item.name, p.name)) item.altName = p.name
    possible.push({ item, rank: p.rank, aliases: [p.name, p.cs, p.en] })
  }
  extras.push(...practical(c, scene, all, stops))
  const authored = sights
    .filter((p) => distance(v, p) <= v.radius)
    .map((p) => ({
      ...p,
      source: p.url.includes('wikidata') ? 'Wikidata' : 'OpenStreetMap',
      name: cs ? p.name : p.en,
      description: cs ? p.csText : p.enText,
      altName: c.bilingual && nameDiff(p.name, p.en) ? (cs ? p.en : p.name) : undefined,
      aliases: [p.name, p.en],
    }))
  const { selected, catalog } = selectPlaces(c, authored, possible)
  const applyEdits = (it: Item) => (c.edits?.[it.id] ? { ...it, ...c.edits[it.id] } : it)
  const final = [...(wanted('sights') ? selected : []), ...c.custom].map(applyEdits)
  if (c.order.length) {
    const rank = new Map(c.order.map((id, i) => [id, i]))
    final.sort((a, b) => (rank.get(a.id) ?? 1000) - (rank.get(b.id) ?? 1000))
  }
  const list = final.map((it, i) => ({
    ...it,
    number: i + 1,
    transit: wanted('transit') ? nearStop(it, stops, c.lang) : undefined,
  }))
  return { list: c.itinerary?.selection ?? list, extras, stops, catalog: catalog.map(applyEdits) }
}

import areas from '../scripts/build_data/areas.json'

type Point = [lon: number, lat: number]
export type Bounds = [west: number, south: number, east: number, north: number]

export interface Place {
  name: string
  country: string
  lon: number
  lat: number
  id?: string
  aliases?: string[]
  bounds?: Bounds
}

const aliases: Record<string, string[]> = {
  prague: ['Prague', 'Prag', 'Praga', 'Praha 1', 'Прага', '布拉格'],
  'cesky-krumlov': ['Krumau', 'Český Krumlov'],
  karlstejn: ['Karlstein', 'Hrad Karlštejn', 'Karlštejn Castle'],
  krkonose: ['Giant Mountains', 'Karkonosze', 'Riesengebirge', 'KRNAP'],
  rome: ['Rome', 'Řím', 'Rom', 'Рим'],
  paris: ['Paříž', 'París', 'Parigi', 'Париж'],
  barcelona: ['Barcelone', 'Barcellona'],
  vienna: ['Vídeň', 'Vienna', 'Viedeň', 'Vienne', 'Viena', 'Вена'],
  london: ['Londýn', 'Londres', 'Londra', 'Londyn', 'Лондон'],
  'santa-maria': ['Santa Maria Sal', 'Santa Maria na ostrově Sal'],
  sal: ['Ilha do Sal', 'Ostrov Sal', 'Sal Island'],
  tokyo: ['Tokyo', 'Tokio', 'Tōkyō', '東京都', 'Токио'],
  'new-york': ['NYC', 'New York City', 'Manhattan', 'Nueva York', 'Нью-Йорк'],
}

/** Always present, even before the full city index has loaded. */
export function bundledPlaces(): Place[] {
  return areas.map(({ id, name, country, center: [lon, lat] }) => ({
    id, name, country, lon, lat, aliases: aliases[id],
  }))
}

const mercatorLimit = 85.05112878
const valid = (lon: number, lat: number) => Number.isFinite(lon) && Number.isFinite(lat)
  && Math.abs(lon) <= 180 && Math.abs(lat) <= mercatorLimit

const label = (name: unknown): name is string =>
  // oxlint-disable-next-line no-control-regex -- Strip or reject control characters in untrusted input.
  typeof name === 'string' && name.length > 0 && name.length <= 128 && !/[<>\x00-\x1f\x7f]/.test(name)

export async function loadPlaces(): Promise<Place[]> {
  const places = bundledPlaces()
  const response = await fetch(import.meta.env.BASE_URL + 'data/v1/search/places.json')
  if (!response.ok) throw new Error('Place index unavailable')
  const rows: unknown = await response.json()
  if (!Array.isArray(rows) || rows.length > 80_000) throw new Error('Invalid place index')
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 4 || row.length > 16) continue
    const [name, country, lon, lat, ...other] = row
    if (!label(name) || typeof country !== 'string' || !/^[A-Z]{2}$/.test(country)
      || !valid(lon, lat) || !other.every(label)) continue
    const place: Place = { name, country, lon, lat }
    if (other.length) place.aliases = other
    places.push(place)
  }
  return places
}

function normalize(text: string): string {
  if (/^[A-Za-z0-9]+(?: [A-Za-z0-9]+)*$/.test(text)) return text.toLowerCase()
  return text.toLowerCase().normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1').normalize('NFC')
    .replaceAll('ł', 'l').replaceAll('ß', 'ss').replaceAll('ø', 'o')
    .replace(/[-_’'\s]+/g, ' ').trim()
}

const normalized = new WeakMap<Place, string[]>()
const countryNames = new Map<string, string[]>()
const regions = typeof Intl.DisplayNames === 'function'
  ? ['cs', 'en'].map(lang => new Intl.DisplayNames(lang, { type: 'region' })) : []
const extraCountries: Record<string, string[]> = {
  CV: ['Kapverdy', 'Cabo Verde', 'Cape Verde', 'Sal'],
  US: ['USA', 'United States of America'], GB: ['UK', 'Británie', 'Anglie', 'England'],
  CZ: ['Czech Republic', 'Česká republika'],
}

function inCountry(country: string, query: string): boolean {
  if (!query) return true
  if (!/^[A-Z]{2}$/.test(country)) return false
  let values = countryNames.get(country)
  if (!values) {
    const names = [country, ...(extraCountries[country] ?? [])]
    for (const locale of regions) {
      const name = locale.of(country)
      if (name) names.push(name)
    }
    values = names.map(normalize)
    countryNames.set(country, values)
  }
  return query.length === 2 ? values.includes(query) : values.some(value => value.startsWith(query))
}

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/

function coordinates(input: string): Place | undefined {
  const bbox = /^bbox\s*:/i.test(input)
  const raw = input.replace(/^bbox\s*:\s*/i, '').replaceAll('−', '-')
  // Decimal commas require a semicolon between values.
  const parts = raw.includes(';') ? raw.split(';').map(s => s.trim().replace(',', '.'))
    : raw.split(/\s*,\s*|\s+/)
  if (parts.some(value => !decimal.test(value))) return
  const values = parts.map(Number)
  if (!bbox && values.length === 2) {
    const [lat, lon] = values
    if (valid(lon, lat)) return { name: `${lat}, ${lon}`, country: '', lon, lat }
  }
  if (values.length === 4) {
    // Explicit GIS bbox uses longitude first, plain pairs use latitude first.
    const [w, s, e, n] = bbox ? values : [values[1], values[0], values[3], values[2]]
    if (!valid(w, s) || !valid(e, n) || s >= n || w === e || Math.abs(e - w) === 360) return
    const mid = (w + e + (w > e ? 360 : 0)) / 2
    return { name: input, country: '', lon: mid > 180 ? mid - 360 : mid, lat: (s + n) / 2,
      bounds: [w, s, e, n] }
  }
}

/** Input order breaks ties. The supplied index starts with featured centres, then population rank. */
export function findPlaces(places: Place[], query: string, limit = 8): Place[] {
  const raw = query.trim()
  if (!raw || raw.length > 256 || !Number.isInteger(limit) || limit < 1) return []
  const point = coordinates(raw)
  if (point) return [point]
  const [term, country = '', extra] = raw.split(',').map(normalize)
  if (!term || extra !== undefined) return []
  const matches: Place[][] = [[], [], [], []]
  for (const place of places) {
    let labels = normalized.get(place)
    if (!labels) {
      labels = [place.name, ...place.aliases ?? []].map(normalize)
      normalized.set(place, labels)
    }
    let score = 4
    for (const value of labels) {
      const index = value.indexOf(term)
      if (index < 0) continue
      score = Math.min(score, value === term ? 0 : index === 0 ? 1 : value[index - 1] === ' ' ? 2 : 3)
    }
    if (score < 4 && matches[score].length < limit && inCountry(place.country, country)) {
      matches[score].push(place)
      if (matches[0].length === limit) break
    }
  }
  return matches.flat().slice(0, limit)
}

/** The complement of the largest empty longitude gap is the minimum covering arc. */
export function geoBounds(segments: Point[][]): Bounds {
  const longitudes: number[] = []
  let south = Infinity
  let north = -Infinity
  for (const segment of segments) {
    for (const [lon, lat] of segment) {
      if (!valid(lon, lat)) throw new RangeError('Outside Web Mercator')
      longitudes.push(lon === 180 ? -180 : lon)
      south = Math.min(south, lat)
      north = Math.max(north, lat)
    }
  }
  if (!longitudes.length) throw new RangeError('Empty geometry')
  longitudes.sort((a, b) => a - b)
  let west = longitudes[0]
  let east = longitudes[longitudes.length - 1]
  let gap = west + 360 - east
  for (let i = 1; i < longitudes.length; i++) {
    const d = longitudes[i] - longitudes[i - 1]
    if (d > gap) {
      gap = d
      west = longitudes[i]
      east = longitudes[i - 1]
    }
  }
  return [west, south, east, north]
}

/** Extract only numeric coordinates from GPX. Never add imported XML to the page. */
export function parseGPX(xml: string): Point[][] {
  if (xml.length > 5_000_000 || new TextEncoder().encode(xml).length > 5_000_000)
    throw new RangeError('GPX exceeds 5 MB')
  if (/<!\s*(?:DOCTYPE|ENTITY)|<\?(?!xml\s)/i.test(xml)) throw new Error('Unsafe GPX')
  let tags = 0
  for (let i = 0; i < xml.length; i++)
    if (xml[i] === '<' && ++tags > 150_000) throw new RangeError('GPX is too complex')

  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  const ns = root.namespaceURI
  if (doc.doctype || doc.getElementsByTagNameNS('*', 'parsererror').length || root.localName !== 'gpx'
    || (ns && !/^http:\/\/www\.topografix\.com\/GPX\/1\/[01]$/.test(ns))) throw new Error('Invalid GPX')
  function* children(parent: Element, localName: string) {
    for (let el = parent.firstElementChild; el; el = el.nextElementSibling) {
      if (el.localName === localName && el.namespaceURI === ns) yield el
    }
  }
  const segments: Point[][] = []
  let count = 0
  function segment(parent: Element, kind: string) {
    const points: Point[] = []
    for (const point of children(parent, kind)) {
      if (++count > 50_000) throw new RangeError('GPX exceeds 50,000 points')
      const x = point.getAttribute('lon')?.trim() ?? ''
      const y = point.getAttribute('lat')?.trim() ?? ''
      if (!decimal.test(x) || !decimal.test(y) || !valid(Number(x), Number(y)))
        throw new RangeError('Invalid GPX position')
      points.push([Number(x), Number(y)])
    }
    if (points.length > 1) segments.push(points)
  }
  for (const track of children(root, 'trk'))
    for (const part of children(track, 'trkseg')) segment(part, 'trkpt')
  for (const route of children(root, 'rte')) segment(route, 'rtept')
  if (!segments.length) throw new Error('No GPX track or route')
  return segments
}

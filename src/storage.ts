import { parseSelection } from './ranking'
import { parseServices } from './services'
import { parseTrip } from './trip'
import type { Edit } from './data'
import { defaults, layers, styles, templates, type Config, type Item } from './data'
import { destination } from './destinations'
import type { Coord } from './geo'
import { bundledPlaces, type Place } from './search'

const bundles = bundledPlaces()
const maxBytes = 5_000_000

function check(valid: unknown): asserts valid {
  if (!valid) throw new Error('Invalid TerraGuide project')
}

function record(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value))
  return value as Record<string, unknown>
}

function number(value: unknown, min: number, max: number) {
  check(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max)
  return value
}

const lon = (x: unknown) => number(x, -180, 180)
const lat = (y: unknown) => number(y, -85.051129, 85.051129)

function text(value: unknown, max = 256, allowEmpty = false) {
  check(typeof value === 'string' && value.length <= max && (allowEmpty || value.trim().length))
  // oxlint-disable-next-line no-control-regex -- Strip or reject control characters in untrusted input.
  check(!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]|<\s*[!/?a-z]/i.test(value))
  return value
}

function choice<T extends string>(value: unknown, choices: readonly T[]): T {
  check(typeof value === 'string' && choices.includes(value as T))
  return value as T
}

function list(value: unknown, max: number): unknown[] {
  check(Array.isArray(value) && value.length <= max)
  return value
}

function color(value: unknown) {
  check(typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value))
  return value
}

function id(value: unknown) {
  check(typeof value === 'string' && /^[a-z0-9+_.-]{1,128}$/i.test(value))
  check(!Object.hasOwn(Object.prototype, value) && value !== 'prototype')
  return value
}

function place(value: unknown): Place {
  const p = record(value)
  check(typeof p.country === 'string' && /^(?:[A-Z]{2})?$/.test(p.country))
  const result: Place = { name: text(p.name), country: p.country, lon: lon(p.lon), lat: lat(p.lat) }
  if (p.id !== undefined) {
    check(bundles.some((b) => b.id === p.id))
    result.id = id(p.id)
  }
  if (p.aliases !== undefined) result.aliases = list(p.aliases, 64).map((a) => text(a))
  if (p.bounds !== undefined) {
    const box = list(p.bounds, 4)
    check(box.length === 4)
    result.bounds = [lon(box[0]), lat(box[1]), lon(box[2]), lat(box[3])]
    check(result.bounds[1] < result.bounds[3])
  }
  return result
}

function customPoint(value: unknown): Item {
  const point = record(value)
  const key = id(point.id)
  check(point.type === 'user' && /^user[a-z0-9._-]+$/i.test(key))
  const item: Item = {
    type: 'user',
    id: key,
    name: text(point.name),
    lon: lon(point.lon),
    lat: lat(point.lat),
    description: text(point.description, 4096, true),
  }
  if (point.color !== undefined) item.color = color(point.color)
  return item
}

function readEdits(input: unknown) {
  const entries = Object.entries(record(input))
  check(entries.length <= 1000)
  const result: Record<string, Edit> = {}
  for (const [key, value] of entries) {
    const raw = record(value),
      edit: Edit = {}
    if (raw.name !== undefined) edit.name = text(raw.name, 120)
    if (raw.note !== undefined) edit.note = text(raw.note, 2000, true)
    if (raw.minutes !== undefined) edit.minutes = number(raw.minutes, 1, 1440)
    if (raw.day !== undefined) edit.day = number(raw.day, 1, 14)
    if (raw.required !== undefined) {
      check(typeof raw.required === 'boolean')
      edit.required = raw.required
    }
    check(Number.isInteger(edit.minutes ?? 1) && Number.isInteger(edit.day ?? 1))
    result[id(key)] = edit
  }
  return result
}

// Build a fresh object. Source attribution, links and arbitrary properties from files
// are never attached to a user's points, even when present in the input JSON.
function validate(value: unknown): Config {
  const c = record(value)
  const view = record(c.view)
  const count = number(c.count, 1, 100)
  check(Number.isInteger(count))
  const custom = list(c.custom, 100).map(customPoint)
  check(new Set(custom.map((p) => p.id)).size === custom.length)
  let remaining = 50_000
  const tracks = list(c.tracks, 25_000).map((segment) => {
    const points = list(segment, remaining)
    check(points.length >= 2)
    remaining -= points.length
    return points.map((point): Coord => {
      check(Array.isArray(point) && point.length === 2)
      return [lon(point[0]), lat(point[1])]
    })
  })
  const offsets: Record<string, Coord> = {}
  const entries = Object.entries(record(c.offsets))
  check(entries.length <= 1000)
  for (const [key, pair] of entries) {
    check(Array.isArray(pair) && pair.length === 2)
    offsets[id(key)] = [number(pair[0], -10000, 10000), number(pair[1], -10000, 10000)]
  }
  const visible = list(c.layers, layers.length).map((k) => choice(k, layers))
  check(new Set(visible).size === visible.length)
  return {
    ...(c.selection !== undefined ? { selection: parseSelection(c.selection) } : {}),
    ...(c.services !== undefined ? { services: parseServices(c.services) } : {}),
    ...(c.trip !== undefined ? { trip: parseTrip(c.trip) } : {}),
    ...(c.edits !== undefined ? { edits: readEdits(c.edits) } : {}),
    ...(typeof c.bilingual === 'boolean' ? { bilingual: c.bilingual } : {}),
    place: place(c.place),
    view: { lon: lon(view.lon), lat: lat(view.lat), radius: number(view.radius, 50, 100_000) },
    template: choice(c.template, templates),
    theme: choice(c.theme, styles),
    lang: choice(c.lang, ['cs', 'en']),
    count,
    layers: visible,
    custom,
    tracks,
    hidden: list(c.hidden, 1000).map(id),
    order: list(c.order, 1000).map(id),
    title: text(c.title, 256, true),
    size: number(c.size, 0.4, 3),
    offsets,
    accent: color(c.accent),
  }
}

export function parseConfig(input: string): Config {
  check(
    typeof input === 'string' &&
      input.length <= maxBytes &&
      new TextEncoder().encode(input).length <= maxBytes,
  )
  return validate(JSON.parse(input))
}

/** Public view only. Keep the settings in a fragment, outside the HTTP request. */
export function shareLink(c: Config, base: string = location.href): string {
  const url = new URL(base)
  check(['http:', 'https:'].includes(url.protocol) && !url.username && !url.password)
  url.search = ''
  const params = new URLSearchParams({
    v: '1',
    x: String(c.view.lon),
    y: String(c.view.lat),
    r: String(c.view.radius),
    l: c.lang,
    t: c.template,
    s: c.theme,
    n: String(c.count),
    m: c.layers.join('.'),
    a: c.accent.slice(1),
    f: String(c.size),
  })
  if (c.place.id) {
    params.set('d', c.place.id)
  } else {
    params.set('name', c.tracks.length ? 'GPX' : c.place.name)
    params.set('country', c.place.country)
    params.set('px', String(c.place.lon))
    params.set('py', String(c.place.lat))
    if (c.place.bounds) params.set('box', c.place.bounds.join(','))
  }
  url.hash = params.toString()
  return url.href
}

function decimal(raw: string | null) {
  check(raw && /^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(raw))
  return Number(raw)
}

export function readLink(hash: string): Config | undefined {
  if (!hash || hash.length > 4096) return
  const fragment = hash.replace(/^#/, '')
  const preset = bundles.find((p) => p.id === fragment)
  if (preset) return validate(destination(preset, defaults))
  try {
    const params = new URLSearchParams(fragment)
    if (params.get('v') !== '1' || new Set(params.keys()).size !== params.size) return
    const id = params.get('d')
    const p =
      id !== null
        ? bundles.find((b) => b.id === id)
        : {
            name: params.get('name'),
            country: params.get('country'),
            lon: decimal(params.get('px')),
            lat: decimal(params.get('py')),
            bounds: params.get('box')?.split(',').map(decimal),
          }
    const mask = params.get('m')
    return validate({
      ...defaults,
      place: p,
      view: {
        lon: decimal(params.get('x')),
        lat: decimal(params.get('y')),
        radius: decimal(params.get('r')),
      },
      lang: params.get('l'),
      template: params.get('t'),
      theme: params.get('s'),
      count: decimal(params.get('n')),
      layers: mask === '' ? [] : mask?.split('.'),
      accent: '#' + params.get('a'),
      size: decimal(params.get('f')),
    })
  } catch {
    // Invalid fragments leave the initial map intact.
    return undefined
  }
}

type SavedMap = { id: string; date: string; config: Config }

async function run<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('terraguide', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('maps', { keyPath: 'id' })
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction('maps', mode)
      const request = action(tx.objectStore('maps'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error ?? new Error('Map storage failed'))
    })
  } finally {
    db.close()
  }
}

export async function savedMaps(): Promise<SavedMap[]> {
  const rows = await run('readonly', (store) => store.getAll())
  const maps: SavedMap[] = []
  for (const row of rows) {
    try {
      check(typeof row.date === 'string' && Number.isFinite(Date.parse(row.date)))
      maps.push({ id: id(row.id), date: row.date, config: validate(row.config) })
    } catch {
      /* One damaged entry should not hide the rest of the library. */
    }
  }
  return maps.sort((a, b) => b.date.localeCompare(a.date))
}

export async function saveMap(c: Config): Promise<void> {
  const row: SavedMap = { id: crypto.randomUUID(), date: new Date().toISOString(), config: validate(c) }
  await run('readwrite', (store) => store.add(row))
}

export async function deleteMap(id: string): Promise<void> {
  await run('readwrite', (store) => store.delete(id))
}

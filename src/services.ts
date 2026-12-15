import type { Config, Item, Lang, Scene, ScenePt } from './data'
import { clamp, distance, rad, wrap, type Coord } from './geo'

export type Service = {
  id: string
  kind: string
  name?: string
  tags: Record<string, string>
  lon: number
  lat: number
}
export type ServicePack = { date: string; services: Service[] }
const flags = ['publicOnly', 'customers', 'wheelchair', 'free', 'changing', 'backrest', 'covered'] as const
export type ServiceSettings = Partial<Record<(typeof flags)[number], boolean>> & {
  layers?: string[]
  pins?: string[]
  hidden?: string[]
}
const names: Record<string, string> = {
  toilets: 'WC|Toilets',
  bench: 'Lavičky|Benches',
  drinking_water: 'Pitná voda|Drinking water',
  rest: 'Odpočinek|Rest areas',
  pharmacy: 'Lékárny|Pharmacies',
  stop: 'Zastávky|Transit stops',
  supermarket: 'Supermarkety|Supermarkets',
  atm: 'Bankomaty|ATMs',
  shelter: 'Přístřešky|Shelters',
  restaurant: 'Restaurace|Restaurants',
  cafe: 'Kavárny|Cafés',
  waste_basket: 'Koše|Litter bins',
  picnic_site: 'Pikniková místa|Picnic sites',
  picnic_table: 'Piknikové stoly|Picnic tables',
  shower: 'Sprchy|Showers',
  bank: 'Banky|Banks',
  bureau_de_change: 'Směnárny|Currency exchanges',
  hospital: 'Nemocnice|Hospitals',
  clinic: 'Kliniky|Clinics',
  convenience: 'Potraviny|Convenience shops',
  bakery: 'Pekárny|Bakeries',
  playground: 'Hřiště|Playgrounds',
  information: 'Infocentra|Visitor information',
  parking: 'Parkoviště|Parking',
  charging_station: 'Dobíjení|Charging stations',
  bicycle_parking: 'Stojany na kola|Bicycle parking',
  bicycle_rental: 'Půjčovny kol|Bike hire',
  bathing_place: 'Koupání|Bathing areas',
  beach: 'Pláže|Beaches',
  elevator: 'Výtahy|Lifts',
  steps: 'Schody|Stairs',
  crossing: 'Přechody|Crossings',
  guidepost: 'Rozcestníky|Guideposts',
  spring: 'Prameny|Springs',
  water_tap: 'Kohoutky|Water taps',
  fountain: 'Fontány|Fountains',
  viewpoint: 'Vyhlídky|Viewpoints',
  library: 'Knihovny|Libraries',
  post_office: 'Pošty|Post offices',
  luggage_locker: 'Úschovny|Luggage lockers',
  water: 'Všechny zdroje vody|All water sources',
}
export const serviceKinds = Object.keys(names)
export function serviceName(kind: string, lang: Lang) {
  return Object.hasOwn(names, kind)
    ? names[kind].split('|')[lang === 'cs' ? 0 : 1]
    : kind.replaceAll('_', ' ')
}

function check(valid: unknown): asserts valid {
  if (!valid) throw Error('Invalid service settings')
}
export function parseServices(value: unknown): ServiceSettings {
  check(value && typeof value === 'object' && !Array.isArray(value))
  const s = value as Record<string, unknown>,
    out: ServiceSettings = {}
  for (const key of flags) {
    if (s[key] === undefined) continue
    check(typeof s[key] === 'boolean')
    out[key] = s[key]
  }
  for (const key of ['layers', 'pins', 'hidden'] as const) {
    const ids = s[key]
    if (ids === undefined) continue
    check(
      Array.isArray(ids) &&
        ids.length <= 500 &&
        ids.every(
          (v) =>
            typeof v === 'string' &&
            (key === 'layers' ? serviceKinds.includes(v) : /^svc-[a-zA-Z0-9._+-]{1,125}$/.test(v)),
        ),
    )
    out[key] = [...new Set(ids)]
  }
  return out
}

export function serviceLayers(c: Config) {
  return c.services?.layers ?? (c.layers.includes('service') ? ['toilets', 'drinking_water'] : [])
}
const restricted = (v: string) =>
  ['private', 'no', 'permit', 'employees', 'staff', 'residents', 'military', 'delivery'].includes(v)
export function toiletInfo({ tags: t }: Service) {
  const local = t['toilets:access']
  const access =
    restricted(t.access) || restricted(local)
      ? 'private'
      : local === 'customers' || (!local && t.access === 'customers')
        ? 'customers'
        : ['yes', 'public', 'permissive'].includes(local ?? (t.toilets ? '' : t.access))
          ? 'public'
          : 'unknown'
  // Amenities inside a business do not inherit its admission fee, step-free entry or hours.
  const attr = (k: string) => t['toilets:' + k] ?? (t.toilets && t.amenity !== 'toilets' ? undefined : t[k])
  const fee = attr('fee'),
    charge = attr('charge'),
    wheelchair = attr('wheelchair')
  return {
    access,
    charge,
    fee: fee === 'yes' || (!!charge && fee !== 'no') ? 'paid' : fee === 'no' && !charge ? 'free' : 'unknown',
    wheelchair: ['yes', 'no', 'limited'].includes(wheelchair ?? '') ? wheelchair : 'unknown',
    changing: attr('changing_table') === 'yes',
    hours: attr('opening_hours'),
  } as const
}

const isWater = (s: Service) => ['spring', 'drinking_water', 'water_tap', 'fountain'].includes(s.kind)
export function waterStatus(s: Service) {
  const tag = s.tags.drinking_water
  if (tag === 'no') return 'no'
  if (tag === 'conditional' || s.tags['drinking_water:conditional']) return 'conditional'
  if (tag === 'yes' || (!tag && s.kind === 'drinking_water')) return 'yes'
  return 'unknown'
}
const rest = ['picnic_site', 'picnic_table', 'shelter', 'bench']
export function matches(s: Service, kind: string, filters: ServiceSettings = {}) {
  if (
    s.kind !== kind &&
    !(kind === 'rest' && rest.includes(s.kind)) &&
    !(kind === 'water' && isWater(s)) &&
    !(kind === 'drinking_water' && isWater(s))
  )
    return false
  if (restricted(s.tags.access)) return false
  if (kind === 'toilets') {
    const info = toiletInfo(s)
    return (
      info.access !== 'private' &&
      (info.access !== 'customers' || !!filters.customers) &&
      (!filters.publicOnly || info.access === 'public') &&
      (!filters.free || info.fee === 'free') &&
      (!filters.wheelchair || info.wheelchair === 'yes') &&
      (!filters.changing || info.changing)
    )
  }
  if (kind === 'drinking_water') return waterStatus(s) === 'yes'
  if (rest.includes(s.kind)) {
    if (filters.covered && s.tags.covered !== 'yes' && s.kind !== 'shelter') return false
    if (filters.backrest && s.tags.backrest !== 'yes') return false
  }
  return true
}

export function description(s: Service, lang: Lang) {
  const t = (cs: string, en: string) => (lang === 'cs' ? cs : en)
  const details = [serviceName(s.kind, lang)]
  if (s.kind === 'toilets') {
    const wc = toiletInfo(s)
    details.push(
      {
        public: t('veřejné', 'public'),
        private: t('neveřejné', 'private'),
        customers: t('pro zákazníky', 'customers only'),
        unknown: t('přístup neověřen', 'access unknown'),
      }[wc.access],
    )
    details.push(
      wc.fee === 'free'
        ? t('zdarma', 'free')
        : wc.fee === 'paid'
          ? t('placené', 'paid')
          : t('poplatek neznámý', 'fee unknown'),
    )
    if (wc.charge) details.push(wc.charge)
    details.push(
      wc.wheelchair === 'yes'
        ? t('bezbariérové', 'wheelchair accessible')
        : wc.wheelchair === 'limited'
          ? t('omezený přístup vozíkem', 'limited wheelchair access')
          : wc.wheelchair === 'no'
            ? t('nepřístupné vozíkem', 'no wheelchair access')
            : t('bezbariérovost neznámá', 'wheelchair access unknown'),
    )
    if (wc.changing) details.push(t('přebalovací pult', 'changing table'))
    details.push(wc.hours || t('otevírací doba neznámá', 'hours unknown'))
  } else if (isWater(s)) {
    if (s.kind === 'drinking_water') details[0] = t('Zdroj vody', 'Water source')
    details.push(
      {
        yes: t('v OSM evidována jako pitná', 'mapped as drinking water'),
        no: t('nepitná', 'non-potable'),
        conditional: t('pitnost podmíněná', 'conditional use'),
        unknown: t('pitnost neověřena', 'potability unknown'),
      }[waterStatus(s)],
    )
  } else {
    if (s.tags.backrest === 'yes') details.push(t('s opěradlem', 'with backrest'))
    if (s.tags.covered === 'yes') details.push(t('kryté', 'covered'))
    if (s.tags.seats) details.push(s.tags.seats + t(' míst', ' seats'))
    if (s.tags.opening_hours) details.push(s.tags.opening_hours)
    if (s.tags.access === 'customers') details.push(t('pro zákazníky', 'customers only'))
  }
  return details.join(' · ')
}

// The vector tile schema loses access and fee tags. Never fill gaps in a
// supplementary extract with potentially restricted copies from that schema.
export function serviceCatalog(scene: Scene, all: ScenePt[], stops: Item[]) {
  if (scene.mobility) return scene.mobility.services
  const seen = new Set<string>(),
    services: Service[] = []
  for (const p of all) {
    if (p.layer !== 'poi') continue
    const kind = serviceKinds.includes(p.sub)
      ? p.sub
      : serviceKinds.includes(p.cls)
        ? p.cls
        : p.cls === 'grocery'
          ? 'convenience'
          : ['railway', 'bus'].includes(p.cls)
            ? 'stop'
            : ''
    if (!kind || (kind === 'stop' && stops.length)) continue
    const id = 'v' + kind + '.' + (p.id ?? p.lon + '.' + p.lat)
    if (seen.has(id)) continue
    seen.add(id)
    services.push({ id, lon: p.lon, lat: p.lat, kind, name: p.name, tags: {} })
  }
  for (const s of stops)
    services.push({ id: 's' + s.id, lon: s.lon, lat: s.lat, kind: 'stop', name: s.name, tags: {} })
  return services
}
export const serviceId = (s: Service) => 'svc-' + s.id
export function serviceItem(s: Service, scene: Scene, lang: Lang): Item {
  const { lon, lat } = s,
    raw = /^([nwr])(\d+)/.exec(s.id)
  const kind = s.kind === 'drinking_water' && waterStatus(s) !== 'yes' ? 'water' : s.kind
  const name = s.name || serviceName(kind, lang)
  const pid = scene.transport && s.id.startsWith('s')
  return {
    name,
    lon,
    lat,
    id: serviceId(s),
    type: s.kind,
    group: 'practical',
    service: s,
    description: description(s, lang),
    source: pid ? 'PID' : 'OpenStreetMap',
    date: pid
      ? scene.transport?.metadata.source_updated_at?.slice(0, 10)
      : (scene.mobility?.date ?? (scene.online ? undefined : scene.reg?.source_updated_at)),
    url: pid
      ? 'https://pid.cz/'
      : raw
        ? 'https://www.openstreetmap.org/' + { n: 'node', w: 'way', r: 'relation' }[raw[1]] + '/' + raw[2]
        : 'https://www.openstreetmap.org/?mlat=' + lat + '&mlon=' + lon + '#map=18/' + lat + '/' + lon,
  }
}
export function practical(c: Config, scene: Scene, all: ScenePt[], stops: Item[]): Item[] {
  const layers = serviceLayers(c),
    opts = c.services || {}
  if (!layers.length && !opts.pins?.length) return []
  const pins = new Set(opts.pins),
    hidden = new Set(opts.hidden)
  const selected: Item[] = []
  for (const s of serviceCatalog(scene, all, stops)) {
    if (
      !pins.has(serviceId(s)) &&
      (Math.abs(s.lat - c.view.lat) * 110000 > c.view.radius * 2.7 ||
        distance(c.view, s) > c.view.radius * 2.7 ||
        !layers.some((k) => matches(s, k, opts)))
    )
      continue
    if (
      hidden.has(serviceId(s)) ||
      restricted(s.tags.access) ||
      (s.kind === 'toilets' && toiletInfo(s).access === 'private')
    )
      continue
    selected.push(serviceItem(s, scene, c.lang))
  }
  return selected
}

// Evaluate only fully understood weekly OSM rules. Unknown syntax, holidays,
// solar hours, conditional and mixed exception rules never imply an open WC.
// The supplied wall clock is explicitly local to the destination.
export function openAt(hours: string | undefined, local: string): boolean | undefined {
  if (hours === '24/7') return true
  if (!hours || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) return
  const date = new Date(local + 'Z')
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 16) !== local) return
  const days = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
  const day = (date.getUTCDay() + 6) % 7,
    time = date.getUTCHours() * 60 + date.getUTCMinutes()
  const seen = new Set<number>()
  let open = false
  for (const rule of hours.split(';')) {
    const parsed =
      /^(?:((?:Mo|Tu|We|Th|Fr|Sa|Su)(?:-(?:Mo|Tu|We|Th|Fr|Sa|Su))?)\s+)?(\d\d:\d\d-\d\d:\d\d(?:,\s*\d\d:\d\d-\d\d:\d\d)*)$/.exec(
        rule.trim(),
      )
    if (!parsed) return
    const [a, b] = parsed[1]?.split('-') ?? ['Mo', 'Su']
    const start = days.indexOf(a),
      count = (days.indexOf(b || a) - start + 7) % 7
    for (let i = 0; i <= count; i++) {
      const d = (start + i) % 7
      if (seen.has(d)) return
      seen.add(d)
    }
    for (const period of parsed[2].split(',')) {
      const [h, m, k, n] = period.split(/[:-]/).map(Number)
      if (h >= 24 || m >= 60 || k > 24 || n >= 60 || (k === 24 && n !== 0)) return
      const from = h * 60 + m,
        to = k * 60 + n
      if (from === to) return
      const on = (d: number) => (d - start + 7) % 7 <= count
      if (on(day) && time >= from && (time < to || from > to)) open = true
      if (from > to && time < to && on((day + 6) % 7)) open = true
    }
  }
  return open
}

// Index the polyline by latitude. Each GPX segment starts a new independent
// chain. Projection is evaluated in a small local metric plane at the query.
export function alongRoute<T extends { lon: number; lat: number }>(
  items: T[],
  tracks: Coord[][],
  corridor = 100,
) {
  type Edge = { a: Coord; b: Coord; at: number; length: number }
  const index = new Map<number, Edge[]>(),
    wide: Edge[] = []
  let position = 0
  const band = (lat: number) => Math.floor((lat * 110000) / Math.max(100, corridor))
  for (const track of tracks)
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1],
        b = track[i]
      const length = distance({ lon: a[0], lat: a[1] }, { lon: b[0], lat: b[1] })
      if (length < 0.01) continue
      const edge = { a, b, length, at: position }
      position += length
      const lo = band(Math.min(a[1], b[1])) - 1,
        hi = band(Math.max(a[1], b[1])) + 1
      if (hi - lo > 100) wide.push(edge)
      else
        for (let j = lo; j <= hi; j++) {
          if (!index.has(j)) index.set(j, [])
          index.get(j)!.push(edge)
        }
    }
  const found: { item: T; distance: number; at: number }[] = []
  for (const item of items) {
    let best = Infinity,
      at = 0
    const scale = 111195 * Math.cos(item.lat * rad)
    function test({ a, b, length, at: start }: Edge) {
      const x = wrap(a[0] - item.lon) * scale,
        y = (a[1] - item.lat) * 111195
      const dx = wrap(b[0] - a[0]) * scale,
        dy = (b[1] - a[1]) * 111195
      const u = clamp(-(x * dx + y * dy) / (dx * dx + dy * dy), 0, 1)
      const meters = Math.hypot(x + dx * u, y + dy * u)
      if (meters < best) {
        best = meters
        at = start + u * length
      }
    }
    for (const e of index.get(band(item.lat)) ?? []) test(e)
    for (const e of wide) test(e)
    if (best <= corridor) found.push({ item, distance: best, at })
  }
  return found.sort((a, b) => a.at - b.at)
}

export function restStops<T>(hits: { item: T; at: number; distance: number }[], interval: number) {
  const groups = new Map<number, (typeof hits)[number]>()
  const cost = (h: (typeof hits)[number], i: number) => Math.abs(h.at - i * interval) + h.distance
  for (const hit of hits) {
    const i = Math.round(hit.at / interval)
    if (i < 1 || Math.abs(i * interval - hit.at) > interval * 0.35) continue
    const prev = groups.get(i)
    if (!prev || cost(hit, i) < cost(prev, i)) groups.set(i, hit)
  }
  return [...groups.values()]
}

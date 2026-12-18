import { type PrintOptions, type Program, printMap, previewMap } from './print'
import {
  type Scene,
  type Config,
  type Item,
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
import { distance, projection, wrap, type View, type Coord } from './geo'
import { defaultSelection, parseSelection, type Selection } from './ranking'
import evidence from './ranking-evidence.json'
import { dayColor, drawIcon, serviceColor, serviceGlyph } from './symbols'
import { describeDay, runTrip, visitDuration, type Day, type TripSettings } from './trip'
import {
  alongRoute,
  parseServices,
  serviceLayers,
  serviceName,
  toiletInfo,
  waterStatus,
  type ServiceSettings,
} from './services'
import { exchange } from './exchange'
import { contourCredit } from './contours'
import { findPlaces, loadPlaces, bundledPlaces } from './search'
import { shareLink } from './storage'
import { destination, local, templateName, layerName } from './destinations'
export type Format = 'pdf' | 'vector' | 'atlas' | 'guide' | 'jpeg' | 'png' | 'gpx' | 'kml' | 'geojson'
export type Sheet = {
  format: Format
  paper: PrintOptions['paper']
  dpi: number
  margin: number
  legend: boolean
  detail?: boolean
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
    c.lang === 'cs' && c.itinerary ? 'Wikimedia · statistiky' : c.itinerary ? 'Wikimedia · statistics' : '',
    'GeoNames (adapted) · geonames.org · CC BY 4.0 · creativecommons.org/licenses/by/4.0',
    pid ? pid.attribution + ' (' + pid.valid_from + ' – ' + pid.valid_until + ')' : '',
    c.layers.includes('hiking') && s.hiking
      ? s.hiking.metadata.attribution.replace(/^© OpenStreetMap contributors · /, '')
      : '',
    c.layers.includes('contours') && s.reg?.id === 'krkonose' ? contourCredit : '',
    s.mobility && (serviceLayers(c).length || c.services?.pins?.length || c.itinerary?.network)
      ? 'OSM · ODbL 1.0 · ' + s.mobility.date
      : '',
  ]
    .filter(Boolean)
    .join('   /   ')
}
type Spot = { lon: number; lat: number }

/** Find the most crowded cluster inside the current map. Use the same input
 * at all print resolutions and keep geographic coordinates across 180°. */
export function detailView(view: View, places: Spot[]): View {
  const inside = places.filter((s) => distance(view, s) <= view.radius)
  let best: Spot[] = []
  for (const a of inside) {
    const cluster = inside.filter((b) => distance(a, b) < view.radius * 0.42)
    if (cluster.length > best.length) best = cluster
  }
  if (best.length < 2) return { ...view, radius: view.radius * 0.57 }
  const lon = wrap(view.lon + best.reduce((sum, p) => sum + wrap(p.lon - view.lon), 0) / best.length)
  const lat = best.reduce((sum, p) => sum + p.lat, 0) / best.length
  const r = Math.max(...best.map((p) => distance({ lon, lat }, p))) * 1.16
  return { lon, lat, radius: Math.min(view.radius * 0.7, Math.max(r, view.radius * 0.22, 75)) }
}

function dayView(view: View, day: Day): View {
  const points: Coord[] = day.items.map((p) => [p.lon, p.lat])
  for (const segment of day.tracks) for (const p of segment) points.push(p)
  if (!points.length) return view
  let w = Infinity,
    s = Infinity,
    e = -Infinity,
    n = -Infinity
  for (const [lon, lat] of points) {
    w = Math.min(w, wrap(lon - view.lon))
    e = Math.max(e, wrap(lon - view.lon))
    s = Math.min(s, lat)
    n = Math.max(n, lat)
  }
  const centre = { lon: wrap(view.lon + (w + e) / 2), lat: (s + n) / 2 }
  const r = points.reduce((m, [lon, lat]) => Math.max(m, distance(centre, { lon, lat })), 0)
  return { ...centre, radius: Math.max(r * 1.12, Math.min(view.radius, 250)) }
}

export function tripClock(start: string, elapsed: number) {
  const [hours, minutes] = start.split(':').map(Number)
  const t = hours * 60 + minutes + Math.round(elapsed)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    pad(Math.floor(t / 60) % 24) + ':' + pad(t % 60) + (t >= 1440 ? ' (+' + Math.floor(t / 1440) + ')' : '')
  )
}

function labelFor(item: Item, lang: Lang) {
  const cs = lang === 'cs'
  if (item.service && serviceGlyph(item) === 'water')
    return {
      yes: cs ? 'Pitná voda dle OSM' : 'Drinking water per OSM',
      no: cs ? 'Nepitná voda' : 'Non-potable water',
      conditional: cs ? 'Podmíněná pitnost' : 'Conditional use',
      unknown: cs ? 'Pitnost neznámá' : 'Potability unknown',
    }[waterStatus(item.service)]
  if (item.service?.kind === 'toilets' && toiletInfo(item.service).wheelchair === 'yes')
    return cs ? 'Bezbariérové WC' : 'Accessible toilets'
  return serviceName(item.type, lang)
}

function journeys(c: Config, list: Item[], services: Item[], corridors: Set<string>[]): Program[] {
  const cs = c.lang === 'cs'
  const byID = new Map(list.map((item) => [item.id, item]))
  const start = c.trip?.startDate
  return (c.itinerary?.days ?? []).map((day, i) => {
    const notes: string[] = []
    const references: string[] = []
    const single = day.items.length === 1 && day.metres === 0
    const date = start
      ? new Date(Date.parse(start) + i * 86400000).toLocaleDateString(cs ? 'cs-CZ' : 'en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'long',
          timeZone: 'UTC',
        })
      : ''
    const stops = day.items.map((point, j) => {
      const current = byID.get(point.id)
      if (!current?.number)
        throw Error(cs ? 'Po změně míst přepočítejte výlet.' : 'Replan the trip after changing places.')
      return {
        number: current.number,
        name: current.name,
        time: tripClock(c.trip?.startTime ?? '09:00', day.arrivals[j]),
        duration: day.visits[j],
      }
    })
    if (!stops.length)
      notes.push(cs ? 'Na tento den nejsou naplánována žádná místa.' : 'No stops planned for this day.')
    else {
      const breaks = c.trip?.breakMinutes || 0
      const reserve = c.trip?.reserveMinutes || 0
      notes.push(
        (cs ? 'Přestávky ' : 'Breaks ') +
          breaks +
          (cs ? ' min · Rezerva ' : ' min · Buffer ') +
          reserve +
          (cs ? ' min. Otevírací dobu si před cestou ověřte.' : ' min. Check opening hours before visiting.'),
      )
      if (!day.routed && !single)
        notes.push(
          cs
            ? 'Pěší trasu nelze ověřit. Skutečná délka chůze může přesáhnout denní limit.'
            : 'Walking distances are unknown. The walk may exceed the daily limit.',
        )
    }
    if (services.length && day.tracks.length) {
      const hits = alongRoute(services, day.tracks, 100)
      corridors[i] = new Set(hits.map((hit) => hit.item.id))
      const closest = new Map<string, (typeof hits)[number]>()
      for (const hit of hits) {
        const key = labelFor(hit.item, c.lang)
        if (hit.distance < (closest.get(key)?.distance ?? Infinity)) closest.set(key, hit)
      }
      if (closest.size) {
        notes.push(
          cs
            ? 'Do 100 m od trasy vzdušnou čarou. Přístup může být delší.'
            : 'Within 100 m of the route in a straight line. Actual access may be longer.',
        )
        for (const { item, distance: gap, at } of [...closest.values()]
          .sort((a, b) => a.at - b.at)
          .slice(0, 5))
          references.push(
            (cs ? 'Po ' : 'At ') +
              Math.round(at) +
              ' m · ' +
              labelFor(item, c.lang) +
              (item.service?.name ? ' · ' + item.service.name : '') +
              ' · ' +
              Math.round(gap) +
              (cs ? ' m od trasy' : ' m off route') +
              ' · ' +
              item.lat.toFixed(5) +
              '°, ' +
              item.lon.toFixed(5) +
              '°',
          )
      } else
        notes.push(
          cs
            ? 'Do 100 m od trasy nejsou ve výběru evidovány služby.'
            : 'No selected services recorded within 100 m of the path.',
        )
    }
    return {
      day: i + 1,
      heading: (cs ? 'Den ' : 'Day ') + (i + 1) + (date ? '   /   ' + date : ''),
      color: dayColor(i + 1),
      summary: single
        ? (cs ? 'Jedna zastávka · Odhad ' : 'One stop · Est. ') + day.minutes + ' min'
        : describeDay(day, c.lang),
      stops,
      notes,
      services: references,
    }
  })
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
  const seen = new Set<string>()
  const labels = new Map<string, Item>()
  const services = extras.filter(
    (item) => item.group === 'practical' && distance(item, c.view) <= c.view.radius,
  )
  const detail = detailView(c.view, list)
  const guide = sheet.format === 'guide'
  const plan = c.itinerary
  const days = plan?.days ?? []
  const corridors: Set<string>[] = []
  const programs = guide ? journeys(c, list, services, corridors) : undefined
  const walking = days.filter((d) => d.metres).every((d) => d.routed)
  const distanceTotal = days.reduce((sum, d) => sum + d.metres, 0)
  const titleInfo = [templateName(c.lang, c.template)]
  if (guide && plan) {
    if (c.trip?.startDate) titleInfo.push(c.trip.startDate)
    titleInfo.push((cs ? 'Počet dní ' : 'Days ') + days.length)
    titleInfo.push((cs ? 'Vybraná místa ' : 'Selected places ') + list.length)
    if (distanceTotal) {
      const km = (distanceTotal / 1000).toLocaleString(cs ? 'cs-CZ' : 'en-GB', { maximumFractionDigits: 2 })
      titleInfo.push(
        km +
          ' km ' +
          (walking
            ? cs
              ? 'odhad po síti'
              : 'network estimate'
            : cs
              ? 'orientačně, bez ověřené trasy'
              : 'estimate, unverified path'),
      )
    }
    if (plan.omitted.length) {
      const omitted = new Set(plan.omitted.map((p) => p.id))
      notes.push({
        title: cs ? 'Mimo denní program' : 'Outside the schedule',
        text:
          (cs ? 'Čísla na mapě ' : 'Map numbers ') +
          list
            .filter((it) => omitted.has(it.id))
            .map((it) => it.number)
            .join(', ') +
          (cs
            ? '. Pro více zastávek prodlužte pobyt nebo změňte limity.'
            : '. Extend the visit or adjust the limits to include more stops.'),
      })
    }
  }
  if (guide && list.some((item) => item.rating)) {
    notes.push({
      title: 'TerraGuide Score',
      text: cs
        ? 'Skóre odhaduje význam místa z dostupných údajů a vašich zájmů. Místní tip doplňuje výběr pod zvolenou hranicí. Údaje Wikimedia k ' +
          evidence.checked +
          '.'
        : 'Scores estimate relevance from available data and your interests. Local suggestions fall below the selected threshold. Wikimedia data checked on ' +
          evidence.checked +
          '.',
    })
  }
  days.forEach((day, i) => {
    if (day.routed && day.tracks.length && (guide || !c.activeDay || c.activeDay === i + 1))
      key.push({ label: (cs ? 'Den ' : 'Day ') + (i + 1), color: dayColor(i + 1) })
  })
  const cols = palettes[c.theme]
  if (list.length) key.push({ label: layerName(c.lang, 'sights'), color: c.accent, symbol: 'point' })
  key.push(
    { label: cs ? 'Vodní plochy' : 'Water', color: cols[4], visible: () => seen.has('water') },
    { label: cs ? 'Parky a lesy' : 'Parks & woods', color: cols[3], visible: () => seen.has('green') },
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
        key.push({ label: 'Metro ' + r.ref, color: r.color, visible: () => seen.has('metro-' + r.ref) })
      }
    }
  }
  if (c.layers.includes('contours') && s.reg?.id === 'krkonose')
    key.push({ label: layerName(c.lang, 'contours') + ' · 50–200 m', color: '#74431f' })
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
    for (const color of [...colors].slice(0, 5))
      key.push({ label: cs ? 'Pěší trasa' : 'Trail', color, visible: () => seen.has('trail-' + color) })
    if (names.size)
      notes.push({ title: layerName(c.lang, 'hiking'), text: [...names].slice(0, 4).join(' · ') })
  }
  for (const k of ['food', 'service', 'hotel'] as const) {
    const matches = extras.filter((it) => it.group === k && distance(it, c.view) < c.view.radius)
    if (matches.length) {
      key.push({
        label: layerName(c.lang, k),
        color: serviceColor(matches[0]),
        visible: () => seen.has(k),
        icon: (ctx, x, y, r) => drawIcon(ctx, matches[0], x, y, r, c.theme === 'mono'),
      })
      notes.push({
        title: layerName(c.lang, k),
        text: matches
          .slice(0, 6)
          .map((i) => i.name)
          .join(' · '),
      })
    }
  }
  const counts = new Map<string, number>()
  for (const item of services) {
    const label = labelFor(item, c.lang)
    labels.set(label, item)
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  for (const [label, item] of labels)
    key.push({
      label,
      color: serviceColor(item),
      visible: () => seen.has('practical-' + label),
      icon: (ctx, x, y, r) => drawIcon(ctx, item, x, y, r, c.theme === 'mono'),
    })
  if (services.length || serviceLayers(c).length) {
    notes.push({
      title: (cs ? 'Služby ve výřezu' : 'Services in the area') + (s.mobility ? ' · ' + s.mobility.date : ''),
      text: [
        [...counts].map(([label, count]) => label + ' ' + count).join(' · '),
        s.mobility
          ? cs
            ? 'Výběr z OSM v zadaném poloměru.'
            : 'Selected OSM records in the chosen radius.'
          : cs
            ? 'Neúplné údaje ze základní mapy.'
            : 'Partial data from the basemap.',
        cs
          ? 'Přístup, poplatky i pitnost vody ověřte na místě.'
          : 'Confirm access, fees and water safety locally.',
      ]
        .filter(Boolean)
        .join('   '),
    })
  }
  if (c.tracks.length) key.push({ label: 'GPX', color: '#9358c5' })
  if ((sheet.detail ?? guide) && (sheet.format === 'pdf' || guide))
    key.push({ label: cs ? 'Detail mapy' : 'Map detail', color: '#116551' })
  const opts: PrintOptions = {
    ...sheet,
    lang: c.lang,
    title,
    subtitle: titleInfo.join('   /   '),
    programs,
    url: sheet.qr ? shareLink(c, batch ? site : location.href) : undefined,
    places: list.map((it) => {
      const parts = [(cs ? 'Odhad návštěvy ' : 'Estimated visit ') + visitDuration(it, c.trip) + ' min']
      if (it.rating) {
        parts.push('TerraGuide Score ' + it.rating.score + '/100')
        if (it.rating.local) parts.push(cs ? 'Místní tip' : 'Local suggestion')
        parts.push(...it.rating.reasons.slice(0, 2))
      }
      let nearest: Item | undefined,
        gap = Infinity
      if (guide)
        for (const service of services) {
          const d = distance(service, it)
          if (d < gap) {
            gap = d
            nearest = service
          }
        }
      return {
        ...it,
        source: it.type === 'user' ? (cs ? 'Vlastní poznámka' : 'Personal note') : it.source,
        context: parts.join(' · '),
        nearby: nearest
          ? labelFor(nearest, c.lang) +
            ' · ' +
            Math.round(gap) +
            (cs ? ' m vzdušnou čarou' : ' m straight-line')
          : undefined,
      }
    }),
    key,
    notes,
    attribution,
    updated: s.online ? undefined : s.reg?.source_updated_at,
    signal,
    progress,
    async drawMap(canvas, mm, closer, dayNumber, insetMm) {
      signal.throwIfAborted()
      const dpr = mm / 4.55
      const day = dayNumber ? days[dayNumber - 1] : undefined
      const view = day ? dayView(c.view, day) : closer ? detail : { ...c.view, radius: c.view.radius * 1.04 }
      const p = projection(view, canvas.width / dpr, canvas.height / dpr, 0, 0, true)
      const frame = await loadScene(view, base, p, signal)
      if (frame.missed || !frame.tiles.length)
        throw Error(
          cs
            ? 'Chybí část mapového podkladu. Zmenšete výřez nebo zkontrolujte připojení.'
            : 'Some map data is missing. Reduce the area or check the connection.',
        )
      const selected = day ? new Set(day.items.map((it) => it.id)) : undefined
      const filtered = selected ? list.filter((it) => selected.has(it.id)) : list
      const config = { ...c, view, activeDay: dayNumber ?? (guide ? undefined : c.activeDay) }
      // On walking pages, narrow the practical layer to the corridor, never
      // dropping explicit pins. Other service results remain in the overview.
      const corridor = dayNumber && corridors[dayNumber - 1]
      const dayExtras = corridor
        ? extras.filter(
            (it) => it.group !== 'practical' || corridor.has(it.id) || c.services?.pins?.includes(it.id),
          )
        : extras
      const hits = draw(canvas, dpr, config, frame, p, filtered, dayExtras, true)
      if (day || closer) return
      seen.clear()
      for (const { item } of hits) {
        if (item.group === 'practical') seen.add('practical-' + labelFor(item, c.lang))
        else if (item.group) seen.add(item.group)
      }
      for (const tile of frame.tiles) {
        if (tile.paths.water) seen.add('water')
        if (tile.paths.park || tile.paths.forest || tile.paths.grass) seen.add('green')
      }
      for (const overlay of [frame.hiking, frame.transport])
        for (const f of overlay?.features ?? []) {
          if (
            f.geometry.type === 'LineString' &&
            f.geometry.coordinates.some(([lon, lat]) => {
              const [x, y] = p.project(lon, lat)
              return x >= 0 && x < p.width && y >= 0 && y < p.height
            })
          )
            seen.add(overlay === frame.hiking ? 'trail-' + f.properties.color : 'metro-' + f.properties.ref)
        }
      if (insetMm) {
        const focus = projection(detail, insetMm[0] * 4.55, insetMm[1] * 4.55, 0, 0, true)
        const [x, y] = p.project(...focus.unproject(0, 0))
        const [right, bottom] = p.project(...focus.unproject(focus.width, focus.height))
        const ctx = canvas.getContext('2d')!
        ctx.save()
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        // Exclude the occupied rectangles so the locator never strikes
        // through a numbered marker or its label on the overview.
        for (const hit of hits) {
          const hw = hit.w / 2 + 2,
            hh = hit.h / 2 + 2
          if (
            Math.min(Math.abs(hit.x - x), Math.abs(hit.x - right)) > hw &&
            Math.min(Math.abs(hit.y - y), Math.abs(hit.y - bottom)) > hh
          )
            continue
          ctx.beginPath()
          ctx.rect(0, 0, p.width, p.height)
          ctx.rect(hit.x - hw, hit.y - hh, 2 * hw, 2 * hh)
          ctx.clip('evenodd')
        }
        ctx.lineWidth = 2.8
        ctx.strokeStyle = '#ffffff88'
        ctx.strokeRect(x, y, right - x, bottom - y)
        ctx.lineWidth = 1.5
        ctx.strokeStyle = '#116551'
        ctx.setLineDash([6, 4])
        ctx.strokeRect(x, y, right - x, bottom - y)
        ctx.restore()
      }
    },
  }
  return {
    preview: () =>
      previewMap(
        opts,
        guide ? 'guide' : sheet.format === 'jpeg' || sheet.format === 'png' ? sheet.format : 'map',
      ),
    output: async () => {
      const f = sheet.format
      if (f === 'gpx' || f === 'kml' || f === 'geojson')
        return exchange(
          f,
          title,
          list,
          [...c.tracks, ...days.flatMap((day) => (day.routed ? day.tracks : []))],
          attribution,
        )
      if (f === 'vector' || f === 'atlas') {
        const { vectorProjection, vectorPrint } = await import('./vectorPrint')
        const frame = await loadScene(c.view, base, vectorProjection(c, sheet), signal, undefined, true)
        if (frame.missed || !frame.tiles.length)
          throw Error(
            cs
              ? 'Chybí část podkladu pro tisk. Zmenšete výřez nebo ověřte připojení.'
              : 'Missing print tiles. Reduce the area or check the connection.',
          )
        return vectorPrint({
          c,
          scene: frame,
          list,
          title,
          attribution: credits(c, frame),
          sheet,
          atlas: f === 'atlas',
          signal,
          progress,
        })
      }
      return printMap(opts, f)
    },
  }
}
interface BatchRequest {
  selection?: Partial<Selection>
  services?: ServiceSettings
  trip?: TripSettings
  detail?: boolean
  bilingual?: boolean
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
  if (req.selection) c.selection = parseSelection({ ...defaultSelection, ...req.selection })
  if (req.services) c.services = parseServices(req.services)
  if (req.bilingual) c.bilingual = true
  const sheet = {
    ...blankSheet,
    paper: req.paper || 'A4',
    landscape: !!req.landscape,
    format: req.format,
    detail: req.detail,
    qr: !!req.qr,
    dpi: req.dpi || 300,
  }
  const signal = new AbortController().signal
  await Promise.all([document.fonts.ready, artworks()])
  const s = await loadScene(c.view, await getRegions(), projection(c.view, 800, 800), signal)
  if (s.missed || !s.tiles.length) throw Error('Data unavailable for ' + req.destination)
  if (req.trip) {
    c.trip = req.trip
    c.itinerary = await runTrip(placesFor(c, s).list, req.trip, s.reg?.id, signal)
  }
  return (await makeDocument(c, s, sheet, signal, undefined, true)).output()
}

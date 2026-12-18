import { distance, rad, type Coord } from './geo'
import type { Item } from './data'
import type { Day, Omission, Point, Trip, TripSettings } from './trip'

export type Graph = {
  nodes: Coord[]
  edges: [number, number, number, number][]
  date: string
}
type Snap = { node: number; gap: number }
const point = ([lon, lat]: Coord): Point => ({ lon, lat })
const indexKey = (x: number, y: number) => y * 400000 + x

/** Compact adjacency lists and an indexed min heap for repeated one-to-many searches. */
export class WalkNetwork {
  private nodes: Coord[]
  readonly date: string
  private grid = new Map<number, number[]>()
  private through: Uint8Array
  private first: Int32Array
  private next: Int32Array
  private to: Int32Array
  private cost: Float64Array
  private directed: Uint8Array
  private prev: Int32Array
  private dist: Float64Array
  private heap: Int32Array
  private at: Int32Array
  private size = 0

  constructor(g: Graph, avoidSteps = false) {
    const n = g.nodes.length,
      m = g.edges.length * 2
    if (!n || !m || n > 1_000_000 || m > 4_000_000) throw Error('Invalid graph size')
    this.nodes = g.nodes
    this.date = g.date
    this.first = new Int32Array(n).fill(-1)
    this.next = new Int32Array(m)
    this.to = new Int32Array(m)
    this.cost = new Float64Array(m)
    this.directed = new Uint8Array(m)
    this.prev = new Int32Array(n)
    this.dist = new Float64Array(n)
    this.heap = new Int32Array(n)
    this.at = new Int32Array(n)
    let arc = 0
    const used = new Uint8Array(n)
    // Keep tiny, disconnected fragments (for example courtyard paths) in the
    // graph. Prefer nearby nodes on the wider network for off-network POIs.
    const parent = Int32Array.from({ length: n }, (_, i) => i)
    const members = new Int32Array(n).fill(1)
    const root = (i: number) => {
      while (parent[i] !== i) i = parent[i]
      return i
    }
    let largest = 0
    const add = (a: number, b: number, d: number, oneWay: number) => {
      this.next[arc] = this.first[a]
      this.first[a] = arc
      this.to[arc] = b
      this.cost[arc] = d
      this.directed[arc++] = oneWay
      used[a] = used[b] = 1
    }
    for (const [a, b, d, flags] of g.edges) {
      if (
        ![a, b].every((i) => Number.isInteger(i) && i >= 0 && i < n) ||
        !Number.isFinite(d) ||
        d <= 0 ||
        !Number.isInteger(flags) ||
        flags < 0 ||
        flags > 7
      )
        throw Error('Invalid graph edge')
      if (avoidSteps && flags & 6) continue
      let x = root(a),
        y = root(b)
      if (x !== y) {
        if (members[x] > members[y]) [x, y] = [y, x]
        parent[x] = y
        members[y] += members[x]
        largest = Math.max(largest, members[y])
      }
      add(a, b, d, flags & 1)
      if (!(flags & 1)) add(b, a, d, 0)
    }
    this.through = new Uint8Array(n)
    g.nodes.forEach(([lon, lat], i) => {
      if (!(Math.abs(lon) <= 180 && Math.abs(lat) < 86)) throw Error('Invalid graph node')
      if (!used[i]) return
      this.through[i] = Number(members[root(i)] >= largest / 100)
      const key = indexKey(Math.floor(lon * 1000), Math.floor(lat * 1000))
      if (!this.grid.has(key)) this.grid.set(key, [])
      this.grid.get(key)!.push(i)
    })
  }

  snap(p: Point, limit = 75): Snap | undefined {
    const k = Math.floor(p.lon * 1000),
      l = Math.floor(p.lat * 1000)
    const ySpan = Math.ceil(limit / 110),
      xSpan = Math.ceil(limit / (110 * Math.max(0.07, Math.cos(p.lat * rad))))
    let best: Snap | undefined, main: Snap | undefined
    for (let x = k - xSpan; x <= k + xSpan; x++) {
      for (let y = l - ySpan; y <= l + ySpan; y++) {
        const ids = this.grid.get(indexKey(x, y))
        if (!ids) continue
        for (const node of ids) {
          const gap = distance(p, point(this.nodes[node]))
          if (gap > limit) continue
          if (!best || gap < best.gap) best = { node, gap }
          if (this.through[node] && (!main || gap < main.gap)) main = { node, gap }
        }
      }
    }
    if (!best || best.gap < 1) return best
    return main ?? best
  }

  // At most one entry per vertex. A shorter path moves its priority up in place.
  private relax(id: number, parent: number, d: number) {
    if (this.dist[id] <= d) return
    this.prev[id] = parent
    this.dist[id] = d
    let i = this.at[id] < 0 ? this.size++ : this.at[id]
    while (i > 0) {
      const up = (i - 1) >> 1
      const other = this.heap[up]
      if (this.dist[other] <= d) break
      this.heap[i] = other
      this.at[other] = i
      i = up
    }
    this.heap[i] = id
    this.at[id] = i
  }

  private pop() {
    const id = this.heap[0],
      last = this.heap[--this.size]
    let i = 0
    while (2 * i + 1 < this.size) {
      let child = 2 * i + 1
      if (child + 1 < this.size && this.dist[this.heap[child + 1]] < this.dist[this.heap[child]]) child++
      if (this.dist[last] <= this.dist[this.heap[child]]) break
      this.heap[i] = this.heap[child]
      this.at[this.heap[i]] = i
      i = child
    }
    this.heap[i] = last
    this.at[last] = i
    this.at[id] = -1
    return id
  }

  private search(starts: Snap[], stops: Set<number>, reversible = false) {
    this.size = 0
    this.dist.fill(Infinity)
    this.at.fill(-1)
    for (const { node, gap } of starts) this.relax(node, -1, gap)
    while (this.size && stops.size) {
      const a = this.pop()
      stops.delete(a)
      for (let i = this.first[a]; i >= 0; i = this.next[i]) {
        if (reversible && this.directed[i]) continue
        this.relax(this.to[i], a, this.dist[a] + this.cost[i])
      }
    }
  }

  costs(starts: Snap[], ends: Array<Snap | undefined>, reversible = false) {
    const ids = new Set<number>()
    for (const e of ends) if (e) ids.add(e.node)
    this.search(starts, ids, reversible)
    return ends.map((e) => (e ? this.dist[e.node] + e.gap : Infinity))
  }

  path(a: Snap | undefined, b: Snap | undefined): Coord[] | undefined {
    if (!a || !b || a.node === b.node) return
    this.search([a], new Set([b.node]))
    if (!Number.isFinite(this.dist[b.node])) return
    const track: Coord[] = []
    for (let i = b.node; i !== -1; i = this.prev[i]) track.push(this.nodes[i])
    return track.reverse()
  }

  distances(origin: Point | Coord[][], targets: Point[]) {
    const detour = Array.isArray(origin)
    const starts: Snap[] = []
    if (detour) {
      // Multi-source Dijkstra. A return journey retraces the same two-way edges.
      const vertices = origin.flat()
      const stride = Math.max(1, Math.ceil(vertices.length / 3000))
      for (let i = 0; i < vertices.length; i += stride) {
        const from = this.snap(point(vertices[i]), 25)
        if (from) starts.push(from)
      }
    } else {
      const from = this.snap(origin)
      if (from) starts.push(from)
    }
    const ends = targets.map((p) => this.snap(p))
    return this.costs(starts, ends, detour).map((d) =>
      Number.isFinite(d) ? Math.ceil(d * (detour ? 2 : 1)) : undefined,
    )
  }
}

const visits = new Map<string, number>([
  ['castle', 90],
  ['museum', 90],
  ['zoo', 120],
  ['gallery', 75],
  ['park', 45],
  ['garden', 40],
  ['nature', 30],
  ['beach', 60],
  ['view', 15],
  ['viewpoint', 15],
  ['peak', 20],
  ['church', 25],
  ['place_of_worship', 25],
  ['monument', 15],
  ['memorial', 10],
  ['bridge', 15],
  ['restaurant', 60],
  ['cafe', 30],
  ['user', 15],
])

export function visitDuration(item: Item, settings?: TripSettings): number {
  const override = settings?.visitMinutes
  const byType = override && Object.hasOwn(override, item.type) ? override[item.type] : undefined
  return (item.minutes ?? byType ?? visits.get(item.type) ?? 20) + (settings?.photoMinutes ?? 0)
}

type Sequence = { ids: number[]; metres: number; minutes: number }
const wallMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3))

/** A trip day lasts at most 24 h. Include the previous opening for overnight
 * visits and the next date when a late start crosses midnight. */
function openingSlots(items: Item[], settings: TripSettings) {
  const start = wallMinutes(settings.startTime ?? '09:00')
  const weekday = settings.startDate ? (new Date(settings.startDate).getUTCDay() + 6) % 7 : 0
  return items.map(({ id }) => {
    const hours = settings.openingHours?.[id]
    if (!hours) return
    const from = wallMinutes(hours.open) - start
    const to = wallMinutes(hours.close) - start + (hours.close < hours.open ? 1440 : 0)
    return Array.from({ length: settings.days }, (_, d) => {
      const slots: { from: number; to: number }[] = []
      for (let offset = -1; offset <= 1; offset++) {
        const day = ((weekday + d + offset + 7) % 7) + 1
        if (hours.weekdays && !hours.weekdays.includes(day)) continue
        const first = Math.max(0, from + offset * 1440)
        const last = Math.min(settings.dayMinutes, to + offset * 1440)
        if (last > first) slots.push({ from: first, to: last })
      }
      return slots
    })
  })
}

/** Reuse one directed distance matrix across all candidate insertions. */
export function planTrip(
  input: Item[],
  settings: TripSettings,
  network?: WalkNetwork,
  progress?: (n: number, m: number) => void,
): Trip {
  const seen = new Set<string>()
  const items = input.filter((item) => {
    if (seen.has(item.id)) return false
    seen.add(item.id)
    return true
  })
  const loc: Point[] = [...items]
  function anchor(coords?: Coord) {
    if (!coords) return
    const index = loc.findIndex((p) => p.lon === coords[0] && p.lat === coords[1])
    return index >= 0 ? index : loc.push(point(coords)) - 1
  }
  const start = anchor(settings.start)
  const end = settings.roundTrip ? undefined : anchor(settings.end)
  const snaps = loc.map((p, i) => network?.snap(p, i < items.length ? 100 : 75))
  const total = loc.length + items.length + settings.days
  progress?.(0, total)
  const matrix = loc.map((p, i) => {
    const snap = snaps[i]
    const row = network ? network.costs(snap ? [snap] : [], snaps) : loc.map((q) => distance(p, q))
    row[i] = 0
    progress?.(i + 1, total)
    return row
  })
  const durations = items.map((i) => visitDuration(i, settings))
  const slots = openingSlots(items, settings)
  const omitted: Item[] = []
  const reasons: Record<string, Omission> = {}
  const days: Sequence[] = Array.from({ length: settings.days }, () => ({ ids: [], metres: 0, minutes: 0 }))
  const maxMetres = settings.maxKm * 1000
  const pace = 60 / (settings.speed * 1000)
  const buffer = settings.breakMinutes + (settings.reserveMinutes ?? 0)
  const finish = (ids: number[]) => (settings.roundTrip ? (start ?? ids[0]) : end)
  function evaluate(ids: number[], day: number, times?: { arrivals: number[]; waits: number[] }): Sequence {
    let last = start,
      m = 0,
      spent = 0
    const pauseAt = Math.ceil(ids.length / 2)
    for (let j = 0; j < ids.length; j++) {
      const i = ids[j]
      if (last !== undefined) m += matrix[last][i]
      const arrival = spent + Math.ceil(m * pace) + (j >= pauseAt ? settings.breakMinutes : 0)
      const windows = slots[i]?.[day]
      let wait = 0
      if (windows) {
        const slot = windows.find((s) => Math.max(s.from, arrival) + durations[i] <= s.to)
        wait = slot ? Math.max(0, slot.from - arrival) : Infinity
      }
      times?.arrivals.push(arrival + wait)
      times?.waits.push(wait)
      spent += wait + durations[i]
      last = i
    }
    const to = finish(ids)
    if (last !== undefined && to !== undefined) m += matrix[last][to]
    return { ids, metres: Math.ceil(m), minutes: spent + buffer + Math.ceil(m * pace) }
  }

  // Seed separate days with far-apart sights. Prioritize required or fixed-day
  // visits. A missing score is neutral. Manual order breaks ties.
  const remaining = new Set(items.map((_, i) => i))
  const nearest = items.map(() => Infinity)
  // Prefer viable seeds over an isolated first point that would lock the
  // entire day to an unconnected fragment. Explicit choices remain first.
  const reachable = items.map(
    (_, i) =>
      network &&
      matrix[i].some(
        (d, j) => j !== i && j < items.length && (Number.isFinite(d) || Number.isFinite(matrix[j][i])),
      ),
  )
  let seeded = 0
  while (remaining.size) {
    let i = -1,
      best = -Infinity
    for (const j of remaining) {
      const item = items[j]
      const spread = seeded && seeded < days.length ? Math.min(nearest[j] / maxMetres, 1) * 70 : 0
      const priority =
        (item.required ? 1000 : 0) +
        (item.day ? 400 : 0) +
        (reachable[j] ? 180 : 0) +
        (slots[j] ? 100 : 0) +
        (item.rating?.score ?? 50) +
        spread
      if (priority > best) {
        best = priority
        i = j
      }
    }
    remaining.delete(i)
    const item = items[i]
    let choice: Sequence | undefined,
      target = 0,
      lowest = Infinity
    let reason: Omission = 'day'
    for (let d = 0; d < days.length; d++) {
      if (item.day && d + 1 !== item.day) continue
      const current = days[d]
      const duplicate = current.ids.some((id) => items[id].type === item.type)
      for (let pos = current.ids.length; pos >= 0; pos--) {
        const ids = current.ids.slice()
        ids.splice(pos, 0, i)
        const candidate = evaluate(ids, d)
        if (!Number.isFinite(candidate.metres)) {
          if (reason === 'day') reason = 'network'
          continue
        }
        if (candidate.metres > maxMetres) {
          if (reason !== 'time' && reason !== 'hours') reason = 'distance'
          continue
        }
        if (!Number.isFinite(candidate.minutes)) {
          if (reason !== 'time') reason = 'hours'
          continue
        }
        if (candidate.minutes > settings.dayMinutes) {
          reason = 'time'
          continue
        }
        // Penalize longer insertions, uneven daily loads and repeated categories.
        // Fixed-day choices are never moved by subsequent insertions.
        const cost =
          ((candidate.metres - current.metres) / maxMetres) * 3 +
          (candidate.minutes / settings.dayMinutes) * 0.6 +
          (candidate.metres / maxMetres) * 0.15 +
          (duplicate ? 0.045 : 0) +
          (current.ids.length ? 4 : 0) +
          ((current.ids.length * days.length) / items.length) * 0.7
        if (cost < lowest) {
          choice = candidate
          lowest = cost
          target = d
        }
      }
    }
    if (choice) {
      if (!days[target].ids.length) seeded++
      days[target] = choice
      for (const j of remaining) nearest[j] = Math.min(nearest[j], matrix[i][j], matrix[j][i])
    } else {
      omitted.push(item)
      reasons[item.id] = reason
    }
    progress?.(loc.length + items.length - remaining.size, total)
  }

  function buildDay(day: Sequence, d: number): Day {
    const tracks: Coord[][] = [],
      arrivals: number[] = [],
      waits: number[] = []
    // Use the same timetable for the displayed visit starts and the budget check.
    evaluate(day.ids, d, { arrivals, waits })
    let gaps = 0
    let last = start
    function leg(i: number) {
      if (last !== undefined && last !== i) {
        const path = network?.path(snaps[last], snaps[i])
        if (path) tracks.push(path)
        if (network) gaps += snaps[last]!.gap + snaps[i]!.gap
      }
      last = i
    }
    day.ids.forEach(leg)
    const to = finish(day.ids)
    if (day.ids.length && to !== undefined) leg(to)
    progress?.(loc.length + items.length + d + 1, total)
    return {
      items: day.ids.map((i) => items[i]),
      tracks,
      metres: day.metres,
      minutes: day.minutes,
      routed: !!tracks.length,
      visits: day.ids.map((i) => durations[i]),
      arrivals,
      ...(waits.some(Boolean) ? { waits } : {}),
      offsetMetres: Math.ceil(gaps),
    }
  }
  return { days: days.map(buildDay), network: !!network, date: network?.date, omitted, reasons }
}

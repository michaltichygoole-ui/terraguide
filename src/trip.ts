import type { Item, Lang } from './data'
import type { Coord } from './geo'
import { getMobilityIndex } from './mobility'
export { visitDuration } from './route'

// Wall-clock times at the destination. Weekdays use ISO numbering (Monday = 1).
export type OpeningHours = { open: string; close: string; weekdays?: number[] }
export type TripSettings = {
  days: number
  dayMinutes: number
  maxKm: number
  speed: number
  breakMinutes: number
  startTime?: string
  startDate?: string
  start?: Coord
  end?: Coord
  roundTrip?: boolean
  avoidSteps?: boolean
  photoMinutes?: number
  reserveMinutes?: number
  visitMinutes?: Record<string, number>
  openingHours?: Record<string, OpeningHours>
}
export const defaultTripSettings: TripSettings = {
  days: 1,
  dayMinutes: 480,
  maxKm: 10,
  speed: 4,
  breakMinutes: 30,
  startTime: '09:00',
}
export type Day = {
  items: Item[]
  tracks: Coord[][]
  metres: number
  minutes: number
  routed: boolean
  arrivals: number[]
  waits?: number[]
  visits: number[]
  offsetMetres: number
}
export type Omission = 'day' | 'network' | 'time' | 'distance' | 'hours'
export type Trip = {
  selection?: Item[]
  view?: import('./geo').View
  days: Day[]
  omitted: Item[]
  reasons: Record<string, Omission>
  network: boolean
  date?: string
}
export function omissionReason(reason: Omission, lang: Lang) {
  const messages = {
    day: ['Mimo zvolený počet dní', 'Outside the selected days'],
    network: ['Chybí pěší spojení v datech', 'No walking connection in the data'],
    distance: ['Překročen denní limit vzdálenosti', 'Over the daily distance limit'],
    time: ['Nedostatek času v programu', 'Not enough time in the day'],
    hours: ['Návštěva se nevejde do zadané otevírací doby', 'Visit does not fit the specified opening hours'],
  }
  return messages[reason][lang === 'cs' ? 0 : 1]
}
export function describeDay(day: Day, lang: Lang): string {
  const cs = lang === 'cs'
  if (!day.items.length) return cs ? 'Bez zastávek' : 'No stops'
  const km = (day.metres / 1000).toLocaleString(cs ? 'cs-CZ' : 'en-GB', { maximumFractionDigits: 2 })
  const label = day.routed
    ? cs
      ? 'po síti pěších cest'
      : 'walking network'
    : cs
      ? 'vzdušnou čarou, bez ověřené pěší trasy'
      : 'straight-line, no verified walking route'
  const gaps =
    day.routed && day.offsetMetres
      ? cs
        ? ' vč. odhadu přístupu ' + day.offsetMetres + ' m'
        : ' incl. estimated access ' + day.offsetMetres + ' m'
      : ''
  return (cs ? 'Odhad ' : 'Est. ') + day.minutes + ' min · ' + km + ' km ' + label + gaps
}

export function parseTrip(value: unknown): TripSettings {
  function check(valid: unknown): asserts valid {
    if (!valid) throw Error('Invalid trip settings')
  }
  function num(v: unknown, min: number, max: number, integer = true) {
    check(typeof v === 'number' && v >= min && v <= max && (!integer || Number.isInteger(v)))
    return v
  }
  function object(v: unknown) {
    check(v && typeof v === 'object' && !Array.isArray(v))
    return v as Record<string, unknown>
  }
  function time(v: unknown) {
    check(typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v))
    return v
  }
  const p = object(value)
  const result: TripSettings = {
    days: num(p.days, 1, 14),
    dayMinutes: num(p.dayMinutes, 1, 1440),
    maxKm: num(p.maxKm, 0.1, 200, false),
    speed: num(p.speed, 0.5, 12, false),
    breakMinutes: num(p.breakMinutes, 0, 1440),
  }
  for (const key of ['start', 'end'] as const) {
    const point = p[key]
    if (point === undefined) continue
    check(Array.isArray(point) && point.length === 2)
    result[key] = [num(point[0], -180, 180, false), num(point[1], -85.051129, 85.051129, false)]
  }
  if (p.startTime !== undefined) result.startTime = time(p.startTime)
  if (p.startDate !== undefined) {
    check(typeof p.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.startDate))
    const date = new Date(p.startDate)
    check(Number.isFinite(+date) && date.toISOString().slice(0, 10) === p.startDate)
    result.startDate = p.startDate
  }
  for (const key of ['roundTrip', 'avoidSteps'] as const) {
    if (p[key] === undefined) continue
    check(typeof p[key] === 'boolean')
    result[key] = p[key]
  }
  for (const key of ['photoMinutes', 'reserveMinutes'] as const) {
    if (p[key] !== undefined) result[key] = num(p[key], 0, 1440)
  }
  if (p.visitMinutes !== undefined) {
    const pairs = Object.entries(object(p.visitMinutes))
    check(pairs.length <= 100)
    result.visitMinutes = {}
    for (const [k, v] of pairs) {
      check(/^[a-z][a-z0-9_-]{0,40}$/.test(k) && !Object.hasOwn(Object.prototype, k) && k !== 'prototype')
      result.visitMinutes[k] = num(v, 1, 1440)
    }
  }
  if (p.openingHours !== undefined) {
    const pairs = Object.entries(object(p.openingHours))
    check(pairs.length <= 1000)
    result.openingHours = {}
    for (const [id, value] of pairs) {
      check(/^[a-z0-9+_.-]{1,128}$/i.test(id) && !Object.hasOwn(Object.prototype, id) && id !== 'prototype')
      const input = object(value)
      const hours: OpeningHours = { open: time(input.open), close: time(input.close) }
      check(hours.open !== hours.close)
      if (input.weekdays !== undefined) {
        const days = input.weekdays
        check(result.startDate && Array.isArray(days) && days.length > 0 && days.length <= 7)
        hours.weekdays = days.map((d) => num(d, 1, 7))
        check(new Set(hours.weekdays).size === days.length)
      }
      result.openingHours[id] = hours
    }
  }
  return result
}

export type Point = Pick<Item, 'lon' | 'lat'>
export type Job = {
  graph?: { url: string; date: string; edges: number; nodes: number }
  avoidSteps?: boolean
} & (
  | { kind: 'trip'; items: Item[]; settings: TripSettings }
  | { kind: 'nearby'; origin: Point | Coord[][]; targets: Point[] }
  | { kind: 'path'; origin: Point; target: Point }
)

// Keep at most one idle worker and release the decoded graph after a short
// pause. Each active job has its own worker, so cancellation is immediate.
let idle: { worker: Worker; timer: number; key: string } | undefined
function cachedWorker(key: string) {
  if (idle) {
    const previous = idle
    idle = undefined
    window.clearTimeout(previous.timer)
    if (previous.key === key) return previous.worker
    previous.worker.terminate()
  }
  return new Worker(new URL('./trip.worker.ts', import.meta.url), { type: 'module' })
}
function release(worker: Worker, key: string) {
  worker.onerror = worker.onmessage = worker.onmessageerror = null
  if (idle) {
    window.clearTimeout(idle.timer)
    idle.worker.terminate()
  }
  const timer = window.setTimeout(() => {
    worker.terminate()
    if (idle?.worker === worker) idle = undefined
  }, 45000)
  idle = { worker, timer, key }
}

async function run<T>(
  job: Job,
  region: string | undefined,
  signal: AbortSignal,
  progress?: (n: number, m: number) => void,
): Promise<T> {
  signal.throwIfAborted()
  if (region && /^[a-z0-9-]+$/.test(region)) {
    const stop = new Promise<never>((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
    })
    const catalog = await Promise.race([getMobilityIndex().catch(() => undefined), stop])
    if (catalog?.[region]?.edges) {
      const { date, nodes, edges } = catalog[region]
      job.graph = {
        url: new URL('mobility/' + region + '.graph.json', document.baseURI).href,
        date,
        nodes,
        edges,
      }
    }
  }
  signal.throwIfAborted()
  if (!job.graph && job.kind !== 'trip') return undefined as T
  return new Promise<T>((resolve, reject) => {
    const key = [job.graph?.url, job.graph?.date, !!job.avoidSteps].join('|')
    const worker = cachedWorker(key)
    function close(reuse = false) {
      signal.removeEventListener('abort', abort)
      if (reuse) release(worker, key)
      else worker.terminate()
    }
    function abort() {
      close()
      reject(signal.reason)
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }) => {
      if (data.progress) {
        progress?.(data.progress[0], data.progress[1])
        return
      }
      close(data.cached && !data.error)
      if (data.error) reject(Error('Trip calculation failed'))
      else resolve(data.result)
    }
    worker.onerror = worker.onmessageerror = () => {
      close()
      reject(Error('Trip worker failed'))
    }
    try {
      worker.postMessage(job)
    } catch (e) {
      close()
      reject(e)
    }
  })
}

export function runTrip(
  items: Item[],
  settings: TripSettings,
  region: string | undefined,
  signal: AbortSignal,
  progress?: (n: number, m: number) => void,
) {
  return run<Trip>(
    { kind: 'trip', items, settings: parseTrip(settings), avoidSteps: settings.avoidSteps },
    region,
    signal,
    progress,
  )
}
export function walkingDistances(
  origin: Point | Coord[][],
  targets: Point[],
  region: string | undefined,
  signal: AbortSignal,
  avoidSteps = false,
) {
  return run<Array<number | undefined> | undefined>(
    { kind: 'nearby', origin, targets, avoidSteps },
    region,
    signal,
  )
}
export function walkingPath(
  origin: Point,
  target: Point,
  region: string | undefined,
  signal: AbortSignal,
  avoidSteps = false,
) {
  return run<Coord[] | undefined>({ kind: 'path', origin, target, avoidSteps }, region, signal)
}

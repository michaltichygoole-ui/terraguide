import { describe, expect, it } from 'vitest'
import type { Item } from '../src/data'
import type { Coord } from '../src/geo'
import { planTrip, WalkNetwork, type Graph } from '../src/route'
import {
  defaultTripSettings as defaults,
  describeDay,
  omissionReason,
  parseTrip,
  runTrip,
  visitDuration,
  walkingDistances,
} from '../src/trip'

const graph: Graph = {
  nodes: [
    [0, 0],
    [0.001, 0],
    [0.001, 0.001],
    [0, 0.001],
    [0.0005, -0.001],
    [0.0005, 0.002],
    [0.003, 0],
  ],
  edges: [
    [0, 1, 120, 0],
    [1, 2, 130, 0],
    [2, 3, 118, 0],
    [3, 0, 500, 0],
    [4, 5, 350, 0],
    [1, 6, 240, 1],
  ],
  date: '2026-10-01',
}
function sight(i: number, extra: Partial<Item> = {}): Item {
  const [lon, lat] = graph.nodes[i]
  return { id: 'key' + i, lon, lat, name: String(i), type: 'view', description: '', number: i + 1, ...extra }
}

describe('Regional walking graph', () => {
  it('uses the shorter network path, respects direction and never joins a crossing without a node', () => {
    const w = new WalkNetwork(graph)
    expect(w.distances(sight(0), [sight(3), sight(5), sight(6)])).toEqual([368, undefined, 360])
    expect(w.path(w.snap(sight(0)), w.snap(sight(3)))).toEqual(graph.nodes.slice(0, 4))
    expect(w.path(w.snap(sight(6)), w.snap(sight(1)))).toBeUndefined()
    expect(w.distances(sight(5), [sight(0), sight(4)])).toEqual([undefined, 350])
  })
  it('avoids steps and rough edges without inventing a return path', () => {
    const w = new WalkNetwork({ ...graph, edges: [...graph.edges, [0, 3, 114, 2], [0, 2, 160, 4]] }, true)
    expect(w.distances(sight(0), [sight(3)])).toEqual([368])
    const line: Coord[][] = [[graph.nodes[0], graph.nodes[1]]]
    expect(w.distances(line, [sight(2), sight(3), sight(6)])).toEqual([260, 496, undefined])
  })
  it('does not silently snap a distant service to the graph and reports near offsets', () => {
    const w = new WalkNetwork(graph)
    expect(
      w.distances(sight(0), [
        { lon: 0.1, lat: 0 },
        { lon: 0.0001, lat: 0 },
      ]),
    ).toEqual([undefined, 12])
    expect(w.distances({ lon: 1, lat: 1 }, [sight(1)])).toEqual([undefined])
    expect(() => new WalkNetwork({ ...graph, edges: [[0, 100, 10, 0]] })).toThrow()
  })
  it('matches an independent shortest-path calculation on a deterministic directed graph', () => {
    const n = 30
    const nodes: Coord[] = Array.from({ length: n }, (_, i) => [i * 0.001, 0])
    const edges: Graph['edges'] = []
    const cost: number[][] = nodes.map((_, i) => nodes.map((_, j) => (i === j ? 0 : Infinity)))
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++) {
        if (i === j || (11 * i + 5 * j) % 7 > 1) continue
        const d = ((i * 37 + j * 3) % 29) + 1
        edges.push([i, j, d, 1])
        cost[i][j] = d
      }
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) cost[i][j] = Math.min(cost[i][j], cost[i][k] + cost[k][j])
    const w = new WalkNetwork({ date: graph.date, nodes, edges })
    const snaps = nodes.map((_, node) => ({ node, gap: 0 }))
    for (let i = 0; i < n; i++) expect(w.costs([snaps[i]], snaps)).toEqual(cost[i])
  })
})

describe('Visit planner', () => {
  it('counts waiting, walking, visits, breaks and the return with a visit ending exactly at closing', () => {
    const network = new WalkNetwork(graph)
    const settings = {
      ...defaults,
      reserveMinutes: 5,
      start: graph.nodes[0],
      roundTrip: true,
      dayMinutes: 67,
      openingHours: { key1: { open: '09:15', close: '09:30' } },
    }
    const day = planTrip([sight(1)], settings, network).days[0]
    expect(day).toMatchObject({ arrivals: [15], waits: [13], minutes: 67, metres: 240 })
    expect(planTrip([sight(1)], { ...settings, dayMinutes: 66 }, network).reasons.key1).toBe('time')
    expect(planTrip([sight(1)], { ...settings, photoMinutes: 1 }, network).reasons.key1).toBe('hours')
  })
  it('tries earlier insertions and rechecks every visit after the daily break moves', () => {
    const result = planTrip([sight(1), sight(0), sight(2)], {
      ...defaults,
      openingHours: {
        key1: { open: '10:00', close: '10:15' },
        key0: { open: '09:00', close: '09:20' },
        key2: { open: '10:00', close: '10:15' },
      },
    })
    const day = result.days[0]
    expect(day.items.map((p) => p.id)).toEqual(['key0', 'key1'])
    expect(day).toMatchObject({ arrivals: [0, 60], waits: [0, 13], minutes: 75 })
    expect(result.reasons.key2).toBe('hours')
    expect(omissionReason('hours', 'cs')).toContain('otevírací')
  })
  it('uses the destination calendar across New Year and respects explicit day locks', () => {
    const wednesday = { open: '09:00', close: '11:00', weekdays: [3] }
    const settings = {
      ...defaults,
      startDate: '2024-12-30',
      days: 3,
      openingHours: { key1: wednesday, key2: wednesday },
    }
    const result = planTrip([sight(1), sight(2, { required: true, day: 2 })], settings)
    expect(result.days.map((d) => d.items.map((p) => p.id))).toEqual([[], [], ['key1']])
    expect(result.reasons.key2).toBe('hours')
  })
  it('uses the weekday of opening for overnight hours and supports late trip starts', () => {
    const settings = {
      ...defaults,
      startDate: '2024-12-31',
      startTime: '00:45',
      openingHours: { key0: { open: '18:00', close: '01:00', weekdays: [1] } },
    }
    expect(planTrip([sight(0)], settings).days[0].arrivals).toEqual([0])
    expect(planTrip([sight(0)], { ...settings, startTime: '00:46' }).reasons.key0).toBe('hours')
    const overnight = planTrip([sight(0)], {
      ...settings,
      startTime: '23:30',
      openingHours: { key0: { open: '00:15', close: '02:00', weekdays: [3] } },
    })
    expect(overnight.days[0].arrivals).toEqual([45])
  })
  it('validates saved visit windows and requires a date for weekday restrictions', () => {
    const hours = { open: '11:30', close: '14:00' }
    const settings = {
      ...defaults,
      startDate: '2024-12-31',
      openingHours: { key0: { ...hours, weekdays: [1, 2] } },
    }
    expect(parseTrip(settings)).toEqual(settings)
    expect(() => parseTrip({ ...settings, startDate: undefined })).toThrow()
    for (const openingHours of [
      { key0: { ...hours, open: '24:00' } },
      { key0: { ...hours, close: '11:30' } },
      { key0: { ...hours, close: '15:60' } },
      { key0: { ...hours, weekdays: [0, 1] } },
      { key0: { ...hours, weekdays: [] } },
      { key0: { ...hours, weekdays: [4, 4] } },
      { constructor: hours },
      { ['__proto__']: hours },
    ])
      expect(() => parseTrip({ ...settings, openingHours })).toThrow()
  })
  it('honours time, distance, round-trip access and continuous visit numbering', () => {
    const w = new WalkNetwork(graph)
    const stops = [sight(1, { required: true }), sight(2), sight(3), sight(4)]
    const result = planTrip(stops, { ...defaults, maxKm: 0.6, start: graph.nodes[0], roundTrip: true }, w)
    expect(result.network).toBe(true)
    const d = result.days[0]
    expect(d.metres).toBe(500)
    expect(d.minutes).toBe(68)
    expect(d.tracks[0][0]).toEqual(graph.nodes[0])
    expect(d.tracks.at(-1)?.at(-1)).toEqual(graph.nodes[0])
    expect(d.items.map((it) => it.number)).toEqual([2, 3])
    expect(result.reasons).toEqual({ key3: 'distance', key4: 'network' })
    expect(describeDay(d, 'en')).toContain('walking network')
  })
  it('keeps unsatisfied required places explicit and never exceeds a time budget', () => {
    const result = planTrip([sight(0, { minutes: 81, required: true }), sight(2), sight(3)], {
      ...defaults,
      dayMinutes: 60,
      reserveMinutes: 5,
      photoMinutes: 5,
    })
    expect(result.days[0].minutes).toBe(55)
    expect(result.reasons.key0).toBe('time')
    expect(result.omitted.find((i) => i.id === 'key0')?.required).toBe(true)
    expect(omissionReason('time', 'cs')).toContain('času')
  })
  it('distinguishes no network from a complete walking route and supports category overrides', () => {
    const result = planTrip([sight(0), sight(1)], {
      ...defaults,
      visitMinutes: { view: 22 },
      photoMinutes: 3,
    })
    expect(result.network).toBe(false)
    expect(result.days[0]).toMatchObject({
      tracks: [],
      routed: false,
      visits: [25, 25],
      arrivals: [0, 57],
      metres: 112,
    })
    expect(describeDay(result.days[0], 'cs')).toContain('vzdušnou čarou')
    expect(visitDuration(sight(0, { minutes: 35 }), { ...defaults, visitMinutes: { view: 22 } })).toBe(35)
  })
  it('allocates distinct days, keeps required stops ahead of optional ones and honours day locks', () => {
    const stops = [
      sight(1),
      sight(0, { required: true }),
      sight(0),
      sight(3, { day: 2 }),
      sight(4, { day: 4 }),
    ]
    const counters: number[] = []
    const result = planTrip(stops, { ...defaults, days: 2, dayMinutes: 50 }, undefined, (i, n) =>
      counters.push(i / n),
    )
    expect(result.days.map((d) => d.items.map((i) => i.id))).toEqual([['key0'], ['key3']])
    expect(result.reasons).toEqual({ key1: 'time', key4: 'day' })
    expect(counters[0]).toBe(0)
    expect(counters.at(-1)).toBe(1)
    expect(counters).toEqual([...counters].sort((a, b) => a - b))
  })
  it('does not leak settings into paths or accept malformed saved preferences', async () => {
    const settings = { ...defaults, start: [0, 1], startDate: '2028-02-29', end: [4, 3], avoidSteps: true }
    expect(parseTrip({ ...settings, url: 'https://example.com/' })).toEqual(settings)
    for (const bad of [
      { days: 0 },
      { days: 2.1 },
      { maxKm: 0 },
      { speed: Infinity },
      { start: [42, 110] },
      { visitMinutes: JSON.parse('{"__proto__":10}') },
      { dayMinutes: 0 },
      { startDate: '2025-02-29' },
      { startTime: '24:00' },
      { roundTrip: 'no' },
    ])
      expect(() => parseTrip({ ...settings, ...bad })).toThrow()
    const c = new AbortController()
    await expect(walkingDistances(sight(0), [sight(1)], '../invalid', c.signal)).resolves.toBeUndefined()
    c.abort()
    await expect(runTrip([], defaults, 'prague', c.signal)).rejects.toMatchObject({ name: 'AbortError' })
  })
})

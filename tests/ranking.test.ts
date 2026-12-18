import { describe, expect, it } from 'vitest'
import { defaults, placesFor, type Config, type Item, type Scene } from '../src/data'
import { destination } from '../src/destinations'
import { bundledPlaces } from '../src/search'
import { sights } from '../src/sights'
import snapshot from '../src/ranking-evidence.json'
import {
  combineSignals,
  defaultSelection,
  parseSelection,
  profiles,
  readershipScore,
  selectionCapacity,
  selectPlaces,
  weights,
  type Selection,
} from '../src/ranking'

const config = (selection: Partial<Selection> = {}, count = 10): Config => ({
  ...defaults,
  count,
  selection: { ...defaultSelection, ...selection },
})
const empty: Scene = { tiles: [], missed: 0, online: false }
const poi = (id: string, type = 'church', lon = 14.41, name = 'Site ' + id) => ({
  item: { id, type, lon, lat: 50.0873, name, description: '' },
  rank: 2,
  aliases: [] as string[],
})
const many = Array.from({ length: 60 }, (_, i) => poi('p' + i, 'church', 14.4 + (i % 20) / 1000))
const ids = (items: Item[]) => items.map((p) => p.id)

describe('TerraGuide Score', () => {
  it('distinguishes known zero from missing data and shrinks single-signal extremes', () => {
    expect(Object.values(weights).reduce<number>((a, b) => a + b, 0)).toBe(100)
    const none = combineSignals({})
    const zero = combineSignals({ readership: 0 })
    const single = combineSignals({ readership: 100 })
    expect(none).toMatchObject({ score: 50, completeness: 0, confidence: 0 })
    expect(zero.completeness).toBeGreaterThan(none.completeness)
    expect(zero.score).toBeLessThan(none.score)
    expect(single.score).toBeGreaterThan(none.score)
    expect(single.score).toBeLessThan(80)
    expect(combineSignals({ rarity: NaN, culture: Infinity })).toEqual(none)
  })

  it('uses a bounded log scale and discounts correlation in confidence', () => {
    expect(readershipScore(0)).toBe(0)
    expect(readershipScore(800)).toBeGreaterThan(readershipScore(400))
    expect(readershipScore(Number.MAX_VALUE)).toBe(100)
    const signals = combineSignals({ languages: 80, readership: 80 })
    expect(signals.confidence).toBeLessThan(signals.completeness)
    expect(combineSignals({ international: 900, interests: 20 }).score).toBeLessThanOrEqual(100)
  })

  it('uses measured QID facts, no guessed views and no stacked heritage bonuses', () => {
    const data = Object.entries(snapshot.summary)
    expect(data.every(([id]) => sights.some((s) => s.id === id))).toBe(true)
    for (const [id, row] of data) {
      expect(row.languages).toBeGreaterThanOrEqual(0)
      const sight = sights.find((s) => s.id === id)!
      const item = { ...sight, description: sight.csText }
      const result = selectPlaces(config(), [item], []).catalog[0].rating!
      expect(result.signals.readership !== undefined).toBe('views' in row)
      expect(result.signals.international !== undefined && result.signals.culture !== undefined).toBe(false)
    }
    const castle = snapshot.summary.Q193369
    expect(castle.languages).toBeGreaterThan(10)
    expect(castle.views).toBeGreaterThan(0)
  })

  it('normalizes profile combinations without changing the general score', () => {
    const row = poi('bridge', 'bridge')
    const single = selectPlaces(config({ profiles: ['technical'] }), [], [row]).catalog[0].rating!
    const mixed = selectPlaces(config({ profiles: ['technical', 'family'] }), [], [row]).catalog[0].rating!
    const repeated = selectPlaces(config({ profiles: ['technical', 'technical'] }), [], [row]).catalog[0]
      .rating!
    expect(single.base).toBe(mixed.base)
    expect(mixed.score).toBeLessThan(single.score)
    expect(repeated).toEqual(single)
    const options = Object.keys(profiles) as Selection['profiles']
    expect(
      selectPlaces(config({ profiles: options }), [], [row]).catalog[0].rating!.score,
    ).toBeLessThanOrEqual(single.score)
  })

  it('keeps stable area highlights while allowing traveler interests to change the order', () => {
    const main = placesFor(config(), empty).list
    expect(ids(main).slice(0, 2)).toEqual(['Q193369', 'Q204871'])
    expect(ids(placesFor(config({ profiles: ['family'] }), empty).list)).not.toEqual(ids(main))
    const town = bundledPlaces().find((p) => p.id === 'cesky-krumlov')!
    expect(placesFor(destination(town, config()), empty).list[0].id).toBe('Q2164919')
  })
})

describe('Balanced selection', () => {
  it('respects a strict score cutoff and labels local fallback tips', () => {
    const flexible = selectPlaces(config({ level: 5 }), [], many)
    expect(flexible.selected).toHaveLength(7)
    expect(flexible.selected.every((i) => i.rating?.local)).toBe(true)
    const strict = selectPlaces(config({ strict: true, threshold: 100 }), [], many)
    expect(strict.selected).toEqual([])
    expect(strict.catalog).toHaveLength(many.length)
    expect(selectPlaces(config({ level: 1 }), [], many).selected.some((i) => i.rating?.local)).toBe(false)
  })

  it('retains explicit pins above a count limit and hides excluded candidates only on the map', () => {
    const settings = { strict: true, threshold: 100, pinned: ['p38', 'p39'] }
    const c = { ...config(settings, 1), hidden: ['p0'] }
    const result = selectPlaces(c, [], many)
    expect(ids(result.selected).sort()).toEqual(settings.pinned)
    expect(ids(result.catalog)).toContain('p0')
    const reranked = selectPlaces({ ...c, selection: { ...c.selection!, profiles: ['family'] } }, [], many)
    expect(ids(reranked.selected).sort()).toEqual(settings.pinned)
  })

  it('deduplicates ID and multilingual point aliases, preserving distinct sites within a complex', () => {
    const source = { ...poi('Q1', 'castle', 14.4, 'Regional Castle').item, aliases: ['Zámek ve městě'] }
    const tile = { ...poi('n7', 'attraction', 14.4001), aliases: ['Zamek ve meste'] }
    const museum = poi('n8', 'museum', 14.40002, 'Castle Museum')
    const tower = poi('n9', 'viewpoint', 14.40003, 'Castle Tower')
    const remote = poi('n10', 'castle', 14.41, 'Regional Castle')
    const rows = selectPlaces(config(), [source], [tile, museum, museum, tower, remote])
    expect(ids(rows.catalog).sort()).toEqual(['Q1', 'n10', 'n8', 'n9'])
  })

  it('checks aliases in order and keeps the best rank when several sites could match', () => {
    const first = poi('a', 'church', 14.41, 'Kostel sv. Jana')
    const second = poi('b', 'church', 14.41, 'Kostel sv. Petra')
    const duplicate = { ...poi('c'), rank: 1, aliases: ['Kostel', 'Kostel sv. Petra', 'Kostel sv. Jana'] }
    const result = selectPlaces(config(), [], [duplicate, second, first])
    expect(ids(result.catalog)).toEqual(['b', 'a'])
    expect(result.catalog[0].rating?.signals.osm).toBe(100)
  })

  it('preserves the ungrouped 0.2.0 order and scores across 12,000 tied and competing candidates', () => {
    const types = ['museum', 'bridge', 'church', 'castle', 'viewpoint', 'garden']
    const candidates = Array.from({ length: 12000 }, (_, i) => ({
      ...poi('p' + i, types[i % types.length], 14.4 + (i % 11) / 500),
      rank: 1 + (i % 23),
    }))
    const c = config(
      {
        profiles: ['history', 'senior', 'accessible'],
        pinned: ['p79', 'p8', 'p3'],
        threshold: 58,
        density: 'custom',
      },
      18,
    )
    const result = selectPlaces(
      { ...c, hidden: ['p8', 'p0', 'p138'], order: ['p5181', 'p6847'] },
      [],
      candidates,
    )
    expect(result.catalog).toHaveLength(candidates.length)
    const positions = [
      3, 79, 5181, 6847, 10074, 11040, 10212, 10350, 10028, 10810, 1104, 11178, 10005, 10557, 11730, 2070,
      11546, 11063,
    ]
    expect(ids(result.selected)).toEqual(positions.map((i) => 'p' + i))
    expect(result.selected.map((p) => p.rating?.score)).toEqual([
      59, 51, 56, 51, 64, 65, 64, 64, 61, 60, 64, 63, 63, 63, 64, 63, 61, 59,
    ])
  })

  it('demotes context-free names without deleting them', () => {
    const generic = poi('n1', 'church', 14.41, 'church')
    const named = poi('n2', 'church', 14.41, 'St Mary')
    const result = selectPlaces(config({}, 1), [], [generic, named])
    expect(ids(result.selected)).toEqual(['n2'])
    expect(ids(result.catalog)).toContain('n1')
  })

  it('prefers another neighborhood where comparable destinations compete', () => {
    const candidates = [poi('a'), poi('b'), poi('c', 'church', 14.43)]
    const c = config({}, 2)
    const result = selectPlaces(c, [], candidates)
    expect(ids(result.selected)).toEqual(['a', 'c'])
    const shifted = { ...c, view: { ...c.view, lon: c.view.lon + 0.00001 } }
    expect(ids(selectPlaces(shifted, [], [...candidates].reverse()).selected)).toEqual(ids(result.selected))
  })

  it('applies soft category limits independently of geography', () => {
    const candidates = [poi('a'), poi('b'), poi('c', 'museum'), poi('d', 'museum')]
    const diverse = selectPlaces(config({ diversity: true }, 2), [], candidates)
    expect(new Set(diverse.selected.map((p) => p.type)).size).toBe(2)
    expect(selectPlaces(config({ diversity: true }), [], many).selected).toHaveLength(10)
  })

  it('changes capacity for density, logical frame, text size, radius and level', () => {
    const c = config({ level: 1 }, 100)
    const items = many.map((p) => p.item)
    const reference = selectionCapacity(c, items)
    expect(selectionCapacity(c, items, 380, 660)).toBeLessThan(reference)
    expect(selectionCapacity({ ...c, size: 2 }, items)).toBeLessThan(reference)
    expect(selectionCapacity({ ...c, view: { ...c.view, radius: 80000 } }, items)).toBeLessThan(reference)
    expect(selectionCapacity(config({ density: 'minimal' }, 100), items)).toBeLessThan(reference)
    expect(selectionCapacity(config({ density: 'custom' }, 75), items)).toBe(75)
    expect(selectPlaces(config({ level: 3 }, 30), [], many).selected.length).toBeGreaterThan(15)
  })

  it('validates untrusted selection settings without accepting inherited keys or duplicate weights', () => {
    const parsed = parseSelection({ ...defaultSelection, profiles: ['budget', 'budget'], extra: 'secret' })
    expect(parsed.profiles).toEqual(['budget'])
    expect(parsed).not.toHaveProperty('extra')
    for (const invalid of [
      { pinned: ['__proto__'] },
      { profiles: ['constructor'] },
      { level: 6 },
      { threshold: NaN },
      { density: 'bogus' },
      { strict: 1 },
      { pinned: [null] },
    ]) {
      expect(() => parseSelection({ ...defaultSelection, ...invalid })).toThrow()
    }
  })
})

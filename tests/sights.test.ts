import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import areas from '../scripts/build_data/areas.json'
import { defaults, nearStop, placesFor, type Config, type Scene } from '../src/data'
import { distance, merc } from '../src/geo'
import { sights } from '../src/sights'

describe('Editorial sight catalogue', () => {
  it('covers the twelve initial destinations with at least five sights each', () => {
    for (const id of [
      'prague', 'cesky-krumlov', 'karlstejn', 'krkonose', 'rome', 'paris', 'barcelona',
      'vienna', 'london', 'santa-maria', 'tokyo', 'new-york',
    ]) {
      expect(sights.filter(s => s.region === id).length, id).toBeGreaterThanOrEqual(5)
    }
  })

  it('places each label inside its region and uses longitude then latitude', () => {
    for (const sight of sights) {
      const area = areas.find(a => a.id === sight.region)
      expect(area, sight.region).toBeDefined()
      const [lon, lat] = area!.center
      expect(distance({ lon, lat }, sight), sight.name).toBeLessThanOrEqual(area!.radius_km * 1000)
    }
    const bridge = sights.find(s => s.id === 'Q204871')!
    expect(bridge).toMatchObject({ name: 'Karlův most', en: 'Charles Bridge', type: 'bridge' })
    expect(distance(bridge, { lon: 14.4119, lat: 50.0864 })).toBeLessThan(30)
  })

  it('has unique source IDs and distinct locations within each destination', () => {
    expect(new Set(sights.map(s => s.id)).size).toBe(sights.length)
    for (const [i, a] of sights.entries()) {
      for (const b of sights.slice(0, i)) {
        if (a.region !== b.region) continue
        expect(distance(a, b), [a.name, b.name].join(' / ')).toBeGreaterThan(5)
      }
    }
  })

  it('binds every ID to a dated, direct link to its source', () => {
    const refs = readFileSync('docs/attractions.md', 'utf8')
    for (const { id, url, date } of sights) {
      expect(refs, id).toContain('[' + id + '](https://')
      expect(id).toMatch(/^[Qnw][1-9]\d*$/)
      expect(url).toBe(id.startsWith('Q')
        ? 'https://www.wikidata.org/wiki/' + id
        : 'https://www.openstreetmap.org/' + (id.startsWith('n') ? 'node/' : 'way/') + id.slice(1))
      expect(new Date(date).toISOString().slice(0, 10)).toBe(date)
    }
  })

  it('includes complete plain-text short descriptions for both supported guide languages', () => {
    for (const { name, en, csText, enText } of sights) {
      for (const field of [name, en, csText, enText]) {
        expect(field, name).toBe(field.trim())
        expect(field, name).toMatch(/^[^<>\n]+$/)
      }
      expect(csText, name).not.toBe(enText)
      for (const description of [csText, enText]) {
        const length = description.split(/\s+/).length
        expect(length, name).toBeGreaterThanOrEqual(15)
        expect(length, name).toBeLessThanOrEqual(30)
      }
    }
  })
})

describe('Editorial and tile selection', () => {
  const empty: Scene = { tiles: [], missed: 0, online: false }
  const bridge = sights.find(s => s.id === 'Q204871')!
  const [u, v] = merc(bridge.lon, bridge.lat)
  const n = 2 ** 14, x = Math.floor(u * n), y = Math.floor(v * n)
  const label = {
    x: Math.round((u * n - x) * 4096), y: Math.round((v * n - y) * 4096),
    name: bridge.name, en: bridge.en, cs: bridge.name, id: 101, cls: 'attraction',
    sub: 'attraction', layer: 'poi', rank: 1, angle: 0, length: 0,
  }
  const scene: Scene = {
    ...empty,
    tiles: [{ x, y, z: 14, paths: {}, remote: false, extent: 4096, labels: [label, { ...label }] }],
  }
  const config: Config = { ...defaults, count: 100, lang: 'cs', view: { lon: 14.414, lat: 50.0873, radius: 1500 } }

  it('prefers the sourced entry over repeated map points and localises the same ID', () => {
    for (const lang of ['cs', 'en'] as const) {
      const { list } = placesFor({ ...config, lang }, scene)
      const nearby = list.filter(item => distance(item, bridge) < 15)
      expect(nearby).toHaveLength(1)
      expect(nearby[0]).toMatchObject({
        id: bridge.id, url: bridge.url, name: lang === 'cs' ? bridge.name : bridge.en,
        description: lang === 'cs' ? bridge.csText : bridge.enText,
      })
      expect(list.every((item, i) => item.number === i + 1)).toBe(true)
      expect(list.every(item => distance(config.view, item) <= config.view.radius)).toBe(true)
    }
  })

  it('applies template and manual order, exclusions and the configured count', () => {
    const hiking = placesFor({ ...config, template: 'hiking', count: 1 }, empty)
    expect(hiking.list[0].type).toBe('view')
    const edited = placesFor({ ...config, hidden: ['Q193369'], order: ['Q732697', bridge.id], count: 5 }, empty)
    expect(edited.list).toHaveLength(5)
    expect(edited.list.slice(0, 2).map(p => p.id)).toEqual(['Q732697', bridge.id])
    expect(edited.list.some(p => p.id === 'Q193369')).toBe(false)
    expect(placesFor({ ...config, layers: [] }, scene).list).toEqual([])
  })

  it('uses the closest available stop and explicitly labels the straight-line distance', () => {
    const place = { lat: 50, lon: 14 }
    const a = { ...place, lat: 50.001, name: 'A', id: 'a', type: 'stop', description: '12' }
    const b = { ...a, lat: 50.003, name: 'B', id: 'b' }
    expect(nearStop(place, [], 'en')).toBeUndefined()
    expect(nearStop(place, [b, a], 'cs')).toContain('A · 111 m vzdušnou čarou')
    expect(nearStop(place, [a, b], 'en')).toContain('A · 111 m straight-line')
  })
})

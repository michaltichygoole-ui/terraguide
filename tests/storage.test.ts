import { describe, expect, it } from 'vitest'
import { type Config, defaults } from '../src/data'
import { bundledPlaces } from '../src/search'
import { parseConfig, readLink, shareLink } from '../src/storage'

const sample: Config = {
  ...defaults,
  view: { lon: 14.4098765, lat: 50.08712345, radius: 1301.72 },
  lang: 'en',
  template: 'custom',
  theme: 'history',
  accent: '#CC4935',
  size: 1.25,
  count: 30,
  layers: ['labels', 'sights', 'art', 'hiking', 'hotel'],
  title: 'Soukromá cesta',
  hidden: ['Q12256'],
  order: ['Q193369', 'Q204871'],
  offsets: { Q193369: [5.4, -7.3] },
  tracks: [
    [
      [14.431234, 50.08],
      [14.43, 50.09],
    ],
    [
      [14.51, 50.11],
      [14.52, 50.11],
    ],
  ],
  custom: [
    {
      type: 'user',
      id: 'user-test-1',
      lon: 14.441123,
      lat: 50.076,
      name: 'Sraz',
      description: 'Vstup z náměstí\nPřijdu v poledne',
      color: '#A181EF',
    },
  ],
}
const base = 'https://example.test/terraguide/?tracking=private#previous'
const json = (fields: object) => parseConfig(JSON.stringify({ ...sample, ...fields }))

describe('Local project format', () => {
  it('round-trips an editable project and distinct GPX segments', () => {
    expect(json({})).toEqual(sample)
    expect(parseConfig(JSON.stringify(defaults))).toEqual(defaults)
  })

  it('drops fields that could forge sources or introduce external links', () => {
    const file = json({
      endpoint: 'https://evil.example',
      url: 'javascript:alert(1)',
      place: { ...sample.place, extra: true },
      custom: [{ ...sample.custom[0], source: 'Wikidata', transit: 'X', url: 'https://evil.example' }],
    })
    expect(file).toEqual(sample)
    expect(() => json({ custom: [{ ...sample.custom[0], type: 'castle' }] })).toThrow()
    expect(() => json({ offsets: JSON.parse('{"__proto__":[4,5]}') })).toThrow()
    expect(() => json({ title: '<script>bad()</script>' })).toThrow()
  })

  it('limits file size, custom points and the total track length', () => {
    expect(() => parseConfig(' '.repeat(5_000_000) + '{}')).toThrow()
    expect(() => json({ custom: Array(101).fill(sample.custom[0]) })).toThrow()
    expect(() => json({ custom: [...sample.custom, ...sample.custom] })).toThrow()
    const line = Array(25_000).fill([13, 49])
    expect(json({ tracks: [line, line] }).tracks).toHaveLength(2)
    expect(() =>
      json({
        tracks: [
          line,
          line,
          [
            [13, 49],
            [13, 50],
          ],
        ],
      }),
    ).toThrow()
  })

  it('rejects invalid coordinates, settings, layers and offsets', () => {
    for (const bad of [
      { count: 100.1 },
      { count: 0 },
      { view: { ...sample.view, lon: '14.4' } },
      { view: { ...sample.view, lat: 89 } },
      { view: { ...sample.view, radius: -12 } },
      {
        tracks: [
          [
            [181, 50],
            [10, 52],
          ],
        ],
      },
      { tracks: [[[10, 52]]] },
      { layers: ['sights', 'sights'] },
      { layers: ['tiles'] },
      { accent: 'url(http://example.com)' },
      { place: { ...sample.place, id: '../' } },
      { offsets: { Q193369: ['5', 3] } },
      { template: 'map' },
      { theme: 'javascript' },
      { lang: 'english' },
      { hidden: null },
    ])
      expect(() => json(bad)).toThrow()
    expect(() => parseConfig('{"count": 1')).toThrow()
  })
})

describe('Shared view', () => {
  it('resolves all named examples', () => {
    for (const place of bundledPlaces()) {
      const c = readLink('#' + place.id)
      expect(c?.place.id).toBe(place.id)
      expect(c?.view).toMatchObject({ lon: place.lon, lat: place.lat })
    }
  })

  it('restores public settings without the private parts or previous URL parameters', () => {
    const url = new URL(shareLink(sample, base))
    expect(url.search).toBe('')
    expect(url.pathname).toBe('/terraguide/')
    expect(decodeURIComponent(url.href)).not.toMatch(
      /Sraz|user-test|Soukromá|14.431234|14.441123|Q193369|Q12256|private|previous/,
    )
    expect(readLink(url.hash)).toEqual({
      ...sample,
      title: '',
      hidden: [],
      order: [],
      offsets: {},
      tracks: [],
      custom: [],
    })
    expect(() => shareLink(sample, 'javascript:void(0)')).toThrow()
    expect(() => shareLink(sample, 'https://user:pw@example.org')).toThrow()
  })

  it('supports empty layers, Unicode names and boxes crossing the antimeridian', () => {
    const map: Config = {
      ...defaults,
      place: {
        name: 'Záliv & остров + 日本',
        lon: 179.85,
        lat: 0.0000001,
        country: '',
        bounds: [179.1, -0.5, -179.4, 0.5],
      },
      layers: [],
      view: { lon: -179.97, lat: 1e-8, radius: 75000 },
    }
    expect(readLink(new URL(shareLink(map, base)).hash)).toEqual(map)
  })

  it('ignores malformed fragments and duplicate or unknown settings', () => {
    const hash = new URL(shareLink(defaults, base)).hash
    for (const bad of [
      '',
      '#',
      '#unknown',
      '#v=2',
      '#'.repeat(5000),
      hash + '&d=rome',
      hash.replace('d=prague', 'd=unknown'),
      hash.replace('s=classic', 's=satellite'),
      hash.replace('x=14.414', 'x=0x1f'),
      hash.replace('r=1500', 'r=1e900'),
    ])
      expect(readLink(bad)).toBeUndefined()
    expect(readLink(hash + '&title=secret&url=javascript%3Aalert(1)')).toEqual(defaults)
  })
})

describe('Upgrading 0.1.0 projects', () => {
  const personal = {
    selection: {
      level: 4,
      profiles: ['senior', 'history'],
      pinned: ['Q193369'],
      strict: false,
      diversity: true,
      density: 'auto',
    },
    edits: { Q193369: { name: 'Private name', note: 'My note', minutes: 60, day: 2, required: true } },
    services: { layers: ['toilets', 'bench'], free: true, wheelchair: true, pins: ['svc-n321'] },
    trip: {
      days: 2,
      dayMinutes: 300,
      maxKm: 5,
      breakMinutes: 30,
      speed: 3.5,
      start: [14.42049, 50.09357],
      avoidSteps: true,
    },
    bilingual: true,
  }
  it('keeps preferences locally, recomputes routes and never includes private data in shared views', () => {
    const result = json({ ...personal, itinerary: { url: 'https://invalid.example' }, activeDay: 2 })
    expect(result).toEqual({ ...sample, ...personal })
    expect(shareLink(result, base)).toBe(shareLink(sample, base))
  })
  it('rejects unsafe settings without modifying a legacy project', () => {
    const legacy = JSON.stringify(sample)
    for (const bad of [
      { edits: { Q1: { day: 42 } } },
      { edits: { Q1: { note: '<b>unsafe</b>' } } },
      { edits: JSON.parse('{"__proto__":{}}') },
      { services: { pins: ['javascript:foo'] } },
      { selection: { ...personal.selection, profiles: ['other'] } },
      { trip: { ...personal.trip, maxKm: -2 } },
    ]) {
      expect(() => json(bad)).toThrow()
    }
    expect(parseConfig(legacy)).toEqual(sample)
  })
})

import { describe, expect, it } from 'vitest'
import {
  matches,
  toiletInfo,
  waterStatus,
  serviceCatalog,
  serviceId,
  serviceItem,
  practical,
  parseServices,
  alongRoute,
  restStops,
  openAt,
  type Service,
} from '../src/services'
import { defaults, type Scene, type ScenePt } from '../src/data'

const sample = (kind = 'toilets', tags: Record<string, string> = {}, id = 'n123'): Service => ({
  id,
  kind,
  lon: 14.42,
  lat: 50.09,
  tags,
})
const scene: Scene = { tiles: [], online: false, missed: 0 }
describe('OSM practical services', () => {
  it('distinguishes unknown fees, unverified access, and unreported accessibility from positive evidence', () => {
    const s = sample()
    expect(toiletInfo(s)).toMatchObject({ fee: 'unknown', access: 'unknown', wheelchair: 'unknown' })
    expect(matches(s, 'toilets')).toBe(true)
    for (const filter of [{ free: true }, { publicOnly: true }, { wheelchair: true }, { changing: true }])
      expect(matches(s, 'toilets', filter)).toBe(false)
    expect(
      matches(
        sample('toilets', { access: 'yes', fee: 'no', wheelchair: 'yes', changing_table: 'yes' }),
        'toilets',
        { free: true, publicOnly: true, wheelchair: true, changing: true },
      ),
    ).toBe(true)
    expect(matches(sample('toilets', { fee: 'no', charge: '5 CZK' }), 'toilets', { free: true })).toBe(false)
  })
  it('keeps customer and private facilities out of the default results', () => {
    for (const access of ['private', 'no', 'staff']) {
      const wc = sample('toilets', { access, 'toilets:access': 'yes' })
      expect(matches(wc, 'toilets', { customers: true })).toBe(false)
    }
    const wc = sample('toilets', { 'toilets:access': 'customers' })
    expect(matches(wc, 'toilets')).toBe(false)
    expect(matches(wc, 'toilets', { customers: true })).toBe(true)
    expect(matches(wc, 'toilets', { customers: true, publicOnly: true })).toBe(false)
  })
  it('uses explicit toilet tags rather than inferring a restaurant’s WC conditions', () => {
    const wc = sample('toilets', {
      toilets: 'yes',
      amenity: 'restaurant',
      access: 'yes',
      wheelchair: 'yes',
      fee: 'no',
      opening_hours: '24/7',
    })
    expect(toiletInfo(wc)).toMatchObject({
      access: 'unknown',
      fee: 'unknown',
      wheelchair: 'unknown',
      hours: undefined,
    })
    wc.tags['toilets:wheelchair'] = 'limited'
    wc.tags['toilets:fee'] = 'yes'
    expect(toiletInfo(wc)).toMatchObject({ wheelchair: 'limited', fee: 'paid' })
  })
  it('supports regular hours including midnight and never guesses exception syntax', () => {
    const date = '2026-12-14T10:00'
    expect(openAt(undefined, date)).toBeUndefined()
    expect(openAt('24/7', date)).toBe(true)
    expect(openAt('Mo-Fr 10:00-14:00; Sa-Su 13:30-15:30', date)).toBe(true)
    expect(openAt('Mo-Fr 10:00-14:00', '2026-12-14T14:00')).toBe(false)
    expect(openAt('Su 20:00-02:00', '2026-12-14T01:00')).toBe(true)
    for (const h of [
      'Mo-Fr 25:00-26:00',
      'Mo-Fr 10:00-14:00; PH off',
      'sunrise-sunset',
      'Mo 09:00-15:00; Mo 11:00-11:30',
    ])
      expect(openAt(h, date)).toBeUndefined()
  })
  it('only considers an explicit OSM water source or drinking_water=yes evidence of potability', () => {
    for (const kind of ['water_tap', 'fountain', 'spring']) {
      expect(waterStatus(sample(kind))).toBe('unknown')
      expect(matches(sample(kind), 'drinking_water')).toBe(false)
      expect(matches(sample(kind, { drinking_water: 'yes' }), 'drinking_water')).toBe(true)
    }
    expect(waterStatus(sample('drinking_water'))).toBe('yes')
    for (const tag of ['no', 'conditional', 'unknown']) {
      const s = sample('drinking_water', { drinking_water: tag })
      expect(waterStatus(s)).toBe(tag)
      expect(matches(s, 'drinking_water')).toBe(false)
      expect(matches(s, 'water')).toBe(true)
    }
  })
  it('uses only tagged backrests and coverage when requested', () => {
    expect(matches(sample('bench'), 'rest', { backrest: true })).toBe(false)
    expect(matches(sample('bench', { backrest: 'yes' }), 'rest', { backrest: true })).toBe(true)
    expect(matches(sample('picnic_table'), 'rest', { covered: true })).toBe(false)
    expect(matches(sample('shelter'), 'rest', { covered: true })).toBe(true)
  })
  it('separates practical extras from the numbered attraction budget and preserves pins', () => {
    const services = [sample(), sample('bench', {}, 'w42'), sample('toilets', { access: 'private' }, 'n18')]
    const local = { ...scene, mobility: { date: '2026-12-01', services } }
    const opts = { layers: ['toilets', 'bench'] }
    const extras = practical({ ...defaults, count: 1, services: opts }, local, [], [])
    expect(extras).toHaveLength(2)
    expect(extras.every((p) => p.group === 'practical' && !p.number)).toBe(true)
    expect(extras[1].url).toBe('https://www.openstreetmap.org/way/42')
    expect(serviceItem(services[1], scene, 'en').id).toBe(extras[1].id)
    const pinned = practical(
      { ...defaults, services: { pins: services.map(serviceId), hidden: ['svc-n123'] } },
      local,
      [],
      [],
    )
    expect(pinned.map((p) => p.id)).toEqual(['svc-w42'])
  })
  it('does not fill missing fee data from duplicate tiles or treat service names as fee evidence', () => {
    const pt = {
      layer: 'poi',
      id: 55,
      cls: 'toilets',
      sub: '',
      name: 'Free toilets',
      lon: 14,
      lat: 50,
    } as ScenePt
    const catalog = serviceCatalog(scene, [pt, pt], [])
    expect(catalog).toHaveLength(1)
    expect(matches(catalog[0], 'toilets', { free: true })).toBe(false)
    expect(serviceCatalog({ ...scene, mobility: { date: '2026-12-01', services: [] } }, [pt], [])).toEqual([])
  })
  it('validates and limits saved data', () => {
    expect(parseServices({ layers: ['toilets', 'toilets'], pins: ['svc-n1'], extra: {} })).toEqual({
      layers: ['toilets'],
      pins: ['svc-n1'],
    })
    for (const s of [
      { layers: ['abc'] },
      { pins: ['user1'] },
      { hidden: Array(501).fill('svc-n1') },
      { free: 'yes' },
      false,
    ])
      expect(() => parseServices(s)).toThrow()
  })
})
describe('route service corridor', () => {
  it('projects onto segment interiors and measures distance in metres', () => {
    const [hit] = alongRoute(
      [
        { lat: 0.0001, lon: 0.005 },
        { lat: 0.0009, lon: 0.005 },
      ],
      [
        [
          [0, 0],
          [0.01, 0],
        ],
      ],
      25,
    )
    expect(hit.distance).toBeCloseTo(11.12, 1)
    expect(hit.at).toBeCloseTo(555.975, 1)
  })
  it('never joins disconnected GPX legs, including near the date line', () => {
    expect(
      alongRoute(
        [{ lat: 0, lon: 0.005 }],
        [
          [
            [0, 0],
            [0.001, 0],
          ],
          [
            [0.009, 0],
            [0.01, 0],
          ],
        ],
        50,
      ),
    ).toEqual([])
    expect(
      alongRoute(
        [{ lat: 0, lon: 180 }],
        [
          [
            [179.999, 0],
            [-179.999, 0],
          ],
        ],
        10,
      ),
    ).toHaveLength(1)
  })
  it('chooses one real rest site per window and leaves empty windows unfilled', () => {
    const hits = [50, 475, 501, 502, 1500].map((at) => ({ at, item: at, distance: 8 }))
    expect(restStops(hits, 500).map((h) => h.item)).toEqual([501, 1500])
  })
})

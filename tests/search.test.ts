// @vitest-environment jsdom
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { bundledPlaces, findPlaces, geoBounds, loadPlaces, parseGPX } from '../src/search'

afterEach(() => vi.unstubAllGlobals())

describe('Local place search', () => {
  it('resolves all packaged regions by local, Czech or English names without fetching data', () => {
    const places = bundledPlaces()
    const samples = {
      Praha: 'prague', Prague: 'prague', 'cesky krumlov': 'cesky-krumlov', KARLSTEJN: 'karlstejn',
      'Giant Mountains': 'krkonose', Krkonoše: 'krkonose', Řím: 'rome', Paříž: 'paris',
      Barcelona: 'barcelona', 'Viden, Rakousko': 'vienna', Londýn: 'london',
      'Santa Maria, Kapverdy': 'santa-maria', 'Ilha do Sal': 'sal', 'Sal': 'sal', Tokyo: 'tokyo', Tokio: 'tokyo', 東京: 'tokyo',
      'New York City': 'new-york',
    }
    for (const [q, id] of Object.entries(samples)) {
      expect(findPlaces(places, q)[0]?.id, q).toBe(id)
    }
    expect(findPlaces(places, 'Vienna, GB')).toEqual([])
    expect(findPlaces(places, '')).toEqual([])
    expect(findPlaces(places, 'a', 1)).toHaveLength(1)
    expect(findPlaces(places, 'a', 0)).toEqual([])
  })

  it('validates the distributed GeoNames index offline, including its checksum', async () => {
    const dir = 'public/data/v1/search/'
    const data = readFileSync(dir + 'places.json')
    const metadata = JSON.parse(readFileSync(dir + 'metadata.json', 'utf8'))
    expect(data.length).toBe(metadata.file_size)
    expect(createHash('sha256').update(data).digest('hex')).toBe(metadata.checksum)
    expect(metadata.license).toBe('CC-BY-4.0')
    const get = vi.fn().mockResolvedValue(new Response(data.toString('utf8')))
    vi.stubGlobal('fetch', get)
    const places = await loadPlaces()
    expect(get).toHaveBeenCalledTimes(1)
    expect(places).toHaveLength(metadata.feature_count + bundledPlaces().length)
    for (const [q, country] of Object.entries({
      'Plzen': 'CZ', 'Zdar nad Sazavou': 'CZ', 'Pec pod Snezkou': 'CZ',
      'Bratislava': 'SK', 'Mnichov, DE': 'DE', 'Lisabon': 'PT', 'Sydney': 'AU',
      'Warszawa': 'PL', 'Florencie': 'IT', 'Cape Town': 'ZA',
    })) expect(findPlaces(places, q)[0]?.country, q).toBe(country)
    expect(findPlaces(places, 'Praha')[0]?.id).toBe('prague')
    expect(findPlaces(places, 'Santa Maria')[0]?.id).toBe('santa-maria')
  })

  it('rejects broken downloads and skips malformed records', async () => {
    const get = vi.fn().mockResolvedValueOnce(new Response('', { status: 500 }))
      .mockResolvedValueOnce(Response.json([
        [], null, ['Dummy', 'FR', 200, 200], ['<script>', 'US', 0, 0],
        ['Invalid', 'abc', 0, 0], ['Invalid', 'AT', '1', 1], ['Name', 'AT', 0, 0, false],
      ]))
    vi.stubGlobal('fetch', get)
    await expect(loadPlaces()).rejects.toThrow()
    expect(await loadPlaces()).toEqual(bundledPlaces())
  })
})

describe('Coordinates and bounds', () => {
  it('handles signed decimal degrees and decimal commas with a semicolon', () => {
    for (const q of ['50.08, -14.4', '50.08 −14.4', '50,08; -14,4'])
      expect(findPlaces([], q)[0]).toMatchObject({ lat: 50.08, lon: -14.4 })
    for (const q of ['90, 0', 'NaN, 0', '0, 181', ',14', '47, 10, 46, 11', 'bbox:0,1,0,2'])
      expect(findPlaces([], q), q).toEqual([])
  })

  it('resolves geographic extents even across the antimeridian', () => {
    for (const q of ['bbox:179,-20,-179,-18', '-20,179,-18,-179']) {
      expect(findPlaces([], q)[0]).toMatchObject({
        lon: 180, lat: -19, bounds: [179, -20, -179, -18],
      })
    }
    expect(geoBounds([[[179, -20], [-179, -18]], [[-179.5, -19]]])).toEqual([179, -20, -179, -18])
    expect(geoBounds([[[14, 50], [11, 51]]])).toEqual([11, 50, 14, 51])
    expect(() => geoBounds([])).toThrow()
    expect(() => geoBounds([[[0, -89]]])).toThrow()
  })
})

describe('Safe GPX import', () => {
  it('preserves disconnected lines and ignores extension content and standalone points', () => {
    const xml = `<?xml version="1.0"?>
    <gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:ext="urn:ext">
      <wpt lat="0" lon="0"/>
      <trk><trkseg><trkpt lat="50" lon="14"/><trkpt lon="15" lat="50.1"/></trkseg>
        <trkseg><trkpt lat="1" lon="2"/><ext:trkpt lat="8" lon="9"/><trkpt lat="3" lon="4"/></trkseg>
      </trk>
      <rte><rtept lat="6" lon="7"/><rtept lat="8" lon="9"/></rte>
    </gpx>`
    expect(parseGPX(xml)).toEqual([[[14, 50], [15, 50.1]], [[2, 1], [4, 3]], [[7, 6], [9, 8]]])
  })

  it('supports GPX 1.0 namespaces and unqualified routes', () => {
    for (const ns of ['', ' xmlns="http://www.topografix.com/GPX/1/0"']) {
      expect(parseGPX(`<gpx${ns}><rte><rtept lat="1" lon="2"/><rtept lat="-1" lon="-2"/></rte></gpx>`))
        .toEqual([[[2, 1], [-2, -1]]])
    }
  })

  it('rejects malformed, oversized or non-geographic data', () => {
    const route = '<gpx><rte><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>'
    for (const xml of [
      '<gpx/>', '<html/>', '<!DOCTYPE gpx>' + route, '<?xml-stylesheet href="x"?>' + route,
      route.replace('lat="1"', ''), route.replace('lat="1"', 'lat=""'), route.replace('lat="1"', 'lat="91"'),
      route.replace('lon="2"', 'lon="NaN"'), route.replace('lon="2"', 'lon="-181"'),
      route.slice(0, -1), ' '.repeat(5_000_001), 'é'.repeat(2_500_001),
    ]) expect(() => parseGPX(xml)).toThrow()
  })
})

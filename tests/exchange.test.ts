// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Coord } from '../src/geo'
import { exchange } from '../src/exchange'
import { parseGPX } from '../src/search'

const title = 'Praha – Vltava & okolí'
const credit = '© OpenStreetMap contributors & GeoNames'
const places = [
  { name: 'Karlův most', description: 'Most přes Vltavu', lat: 50.086389, lon: 14.411944,
    url: 'https://example.org/a?x=3&y=4' },
  { name: 'Zastávka <A> 🚌', description: '<b>Přestup</b>', lat: 50.09, lon: 14.4,
    url: 'javascript:void(0)' },
]
const lines: Coord[][] = [[[14, 50], [14.1, 50.1]], [[15, 51], [15.1, 51.1]]]

function read(xml: string) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc
}

describe('Geographic interchange', () => {
  it('creates GPX 1.1 with separate waypoints and track segments that round-trip', async () => {
    const blob = exchange('gpx', title, places, lines, credit)
    expect(blob.type).toBe('application/gpx+xml')
    const xml = await blob.text()
    const doc = read(xml)
    expect(doc.documentElement.namespaceURI).toBe('http://www.topografix.com/GPX/1/1')
    expect(doc.querySelector('metadata name')?.textContent).toBe(title)
    expect(doc.querySelector('metadata desc')?.textContent).toBe(credit)
    expect(doc.querySelectorAll('wpt')).toHaveLength(2)
    expect(doc.querySelectorAll('wpt name')[1].textContent).toBe(places[1].name)
    expect(doc.querySelectorAll('link')).toHaveLength(1)
    expect(doc.querySelector('link')?.getAttribute('href')).toBe(places[0].url)
    expect(parseGPX(xml)).toEqual(lines)
  })

  it('emits decimal GPX values and normalizes the +180° longitude endpoint', async () => {
    const raw = await exchange('gpx', '', [], [[[180, 1e-8], [-179.99999, -1e-7]]], credit).text()
    const doc = read(raw)
    expect(doc.querySelector('trkpt')?.getAttribute('lon')).toBe('-180')
    expect(doc.querySelector('trkpt')?.getAttribute('lat')).toMatch(/^0\.0+10*$/)
    expect(parseGPX(raw)).toEqual([[[-180, 1e-8], [-179.99999, -1e-7]]])
  })

  it('escapes XML, encodes KML HTML descriptions and maintains longitude-first order', async () => {
    const blob = exchange('kml', title, places, lines, credit)
    expect(blob.type).toBe('application/vnd.google-earth.kml+xml')
    const doc = read(await blob.text())
    expect(doc.documentElement.namespaceURI).toBe('http://www.opengis.net/kml/2.2')
    expect(doc.querySelector('Document > name')?.textContent).toBe(title)
    expect(doc.querySelector('Document > description')?.textContent).toBe(credit.replace('&', '&amp;'))
    expect(doc.querySelectorAll('Placemark > name')[1]?.textContent).toBe(places[1].name)
    expect(doc.querySelectorAll('Placemark > description')[1]?.textContent).toBe('&lt;b&gt;Přestup&lt;/b&gt;')
    expect(doc.querySelectorAll('Data[name="url"]')).toHaveLength(1)
    expect(doc.querySelector('Data[name="url"] value')?.textContent).toBe(places[0].url)
    expect(doc.querySelector('Point coordinates')?.textContent).toBe('14.411944,50.086389')
    expect(doc.querySelectorAll('LineString coordinates')).toHaveLength(2)
    expect(doc.querySelector('LineString coordinates')?.textContent).toBe('14,50 14.1,50.1')
  })

  it('exports numbered GeoJSON points and the original line geometries', async () => {
    const blob = exchange('geojson', title, places, lines, credit)
    expect(blob.type).toBe('application/geo+json')
    const data = JSON.parse(await blob.text())
    expect(data).toMatchObject({ type: 'FeatureCollection', name: title, attribution: credit })
    expect(data.features).toHaveLength(4)
    expect(data.features[0]).toMatchObject({
      type: 'Feature', geometry: { type: 'Point', coordinates: [14.411944, 50.086389] },
      properties: { number: 1, url: places[0].url, attribution: credit },
    })
    expect(data.features[1].properties).not.toHaveProperty('url')
    expect(data.features[2].geometry).toEqual({ type: 'LineString', coordinates: lines[0] })
    expect(data.features[3].geometry).toEqual({ type: 'LineString', coordinates: lines[1] })
  })

  it('never draws synthetic paths between attractions or single-point segments', async () => {
    const segments: Coord[][] = [[[14, 50]], [], [[15, 51]]]
    const gpx = read(await exchange('gpx', title, places, segments, credit).text())
    const kml = read(await exchange('kml', title, places, segments, credit).text())
    const geo = JSON.parse(await exchange('geojson', title, places, segments, credit).text())
    expect(gpx.querySelector('trk, rte')).toBeNull()
    expect(kml.querySelector('LineString')).toBeNull()
    expect(geo.features).toHaveLength(places.length)
  })

  it('drops unsafe URLs and XML controls and rejects invalid geometry', async () => {
    for (const format of ['geojson', 'gpx', 'kml'] as const) {
      const bad = { ...places[0], url: 'https://a:b@example.org', name: 'test\u0001\uD800' }
      const raw = await exchange(format, title, [bad], [], credit).text()
      expect(raw).not.toContain('example.org')
      if (format !== 'geojson') read(raw)
      expect(() => exchange(format, title, [{ ...bad, lon: 181 }], [], credit)).toThrow()
      expect(() => exchange(format, title, places, [[[0, 0], [1, NaN]]], credit)).toThrow()
    }
  })
})

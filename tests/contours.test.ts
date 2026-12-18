import { describe, expect, it } from 'vitest'
import { contourCredit, contourInterval, contourLines } from '../src/contours'
import { projection } from '../src/geo'
import pack from '../src/contours-krkonose.json'

const area = { lon: 15.69, lat: 50.71 }
const detail = projection({ ...area, radius: 18500 }, 3000, 3000)
describe('Krkonoše contours', () => {
  it('decodes separate WGS84 lines only inside the source window', () => {
    const lines = contourLines(detail)
    const [west, south, east, north] = pack.bounds
    expect(lines.length).toBe(Object.values(pack.levels).flat().length)
    expect(
      lines.every(
        (l) =>
          l.points.length > 1 &&
          l.points.every(
            ([x, y]) => x >= west - 1e-5 && x <= east + 1e-5 && y >= south - 1e-5 && y <= north + 1e-5,
          ),
      ),
    ).toBe(true)
    expect(contourCredit).toContain('produced using Copernicus WorldDEM-30')
    expect(contourLines(projection({ lon: 14.42, lat: 50.09, radius: 2500 }, 900, 630))).toEqual([])
  })
  it('keeps the summit of Sněžka inside a closed 1550 m contour', () => {
    const lon = 15.740278,
      lat = 50.736111
    const summit = contourLines(detail).find(
      (l) => l.elevation === 1550 && l.west < lon && l.east > lon && l.south < lat && l.north > lat,
    )
    const ring = summit!.points
    expect(ring[0]).toEqual(ring.at(-1))
    let inside = false
    for (let i = 1; i < ring.length; i++) {
      const [x, y] = ring[i - 1],
        [u, v] = ring[i]
      if (y > lat !== v > lat && lon < x + ((u - x) * (lat - y)) / (v - y)) inside = !inside
    }
    expect(inside).toBe(true)
  })
  it('thins the elevation interval on wide views', () => {
    expect(contourInterval(detail)).toBe(50)
    for (const [radius, interval] of [
      [11500, 100],
      [24000, 200],
    ]) {
      const p = projection({ ...area, radius }, 800, 800)
      const lines = contourLines(p)
      expect(contourInterval(p)).toBe(interval)
      expect(lines.length).toBeGreaterThan(10)
      expect(lines.every((l) => l.elevation % interval === 0)).toBe(true)
    }
  })
})

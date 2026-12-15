import { describe, it, expect } from 'vitest'
import { projection, Grid, merc, inv, boundsView, niceUnit, distance } from '../src/geo'
import { local, layerName, themeName, templateName, destination } from '../src/destinations'
import { styles, layers, templates, defaults } from '../src/data'
import { bundledPlaces } from '../src/search'
import regions from '../public/data/v1/regions.json'
describe('Cartography', () => {
  it('round-trips geographic points at multiple latitudes and wraps the antimeridian', () => {
    for (const lat of [-85, -41, 0, 50.09, 84]) {
      const [lon2, lat2] = inv(...merc(179.96, lat))
      expect(lat2).toBeCloseTo(lat, 7)
      expect(lon2).toBeCloseTo(179.96, 7)
      const v = boundsView([179.98, lat - 0.001, -179.98, lat + 0.001])
      const p = projection(v, 820, 910)
      expect(p.project(179.98, lat)[0]).toBeLessThan(p.cx)
      expect(p.project(-179.98, lat)[0]).toBeGreaterThan(p.cx)
    }
  })
  it('scales distances on paper using local ground resolution', () => {
    for (const lat of [-48, 0, 50, 82]) {
      const p = projection({ lon: 12, lat, radius: 1800 }, 900, 1000, 0, 0, true)
      const [lon, lat2] = p.unproject(p.cx + 100, p.cy)
      expect(Math.abs(distance({ lat, lon: 12 }, { lat: lat2, lon }) - 400)).toBeLessThan(1)
      expect(niceUnit(p.mpp)).toBe(200)
    }
  })
  it('allows neighbouring labels, rejects overlaps without reserving them', () => {
    const grid = new Grid()
    expect(grid.fits(0, 0, 75, 18)).toBe(true)
    expect(grid.fits(70, 0, 90, 17)).toBe(false)
    expect(grid.fits(75, 0, 85, 18)).toBe(true)
  })
  it('keeps every initial viewport inside its own local map, even in portrait', () => {
    for (const place of bundledPlaces()) {
      const c = destination(place, defaults)
      const r = regions.regions.find((r) => r.id === place.id)!
      const [west, south, east, north] = r.bounding_box
      for (const [w, h, pad, bottom] of [
        [1440, 850, 382, 0],
        [390, 786, 0, 95],
        [1920, 850, 382, 0],
        [360, 800, 0, 95],
      ]) {
        const p = projection(c.view, w, h, pad, bottom, false, r.bounding_box)
        expect(p.unproject(0, 0)[0]).toBeGreaterThanOrEqual(west)
        expect(p.unproject(0, 0)[1]).toBeLessThanOrEqual(north)
        expect(p.unproject(w, h)[0]).toBeLessThanOrEqual(east)
        expect(p.unproject(w, h)[1]).toBeGreaterThanOrEqual(south)
        expect((Math.max(w, h) * 2 ** r.z) / p.scale, r.id).toBeLessThanOrEqual(5.5)
      }
    }
  })
  it('covers both languages for styles, templates, layers and examples', () => {
    for (const l of ['cs', 'en'] as const) {
      for (const s of styles) expect(themeName(l, s)).toBeTruthy()
      for (const k of layers) expect(layerName(l, k)).toBeTruthy()
      for (const m of templates) expect(templateName(l, m)).toBeTruthy()
      for (const p of bundledPlaces()) expect(local(p, l)).toBeTruthy()
    }
  })
})

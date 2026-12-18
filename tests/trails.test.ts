import { describe, expect, it } from 'vitest'
import { projection } from '../src/geo'
import { trailGrid } from '../src/trails'

describe('Waymarked Trails XYZ overlay', () => {
  it('covers the viewport, aligning Prague with the correct tile without prefetch', () => {
    const p = projection({ lon: 14.42, lat: 50.08, radius: 8000 }, 960, 600, 350)
    const cells = trailGrid(p)
    const cellAt = (x: number, y: number) =>
      cells.find((c) => c.x <= x && c.y <= y && c.x + c.size > x && c.y + c.size > y)
    expect(cellAt(p.cx, p.cy)?.url).toBe('https://tile.waymarkedtrails.org/hiking/12/2212/1387.png')
    for (const x of [0, p.width - 1]) for (const y of [0, p.height - 1]) expect(cellAt(x, y)).toBeDefined()
    for (const { x, y, size } of cells) {
      expect(x < p.width && y < p.height && x + size > 0 && y + size > 0).toBe(true)
    }
  })
  it('uses native detail for Lisbon on a broad desktop, with no change of zoom on pan', () => {
    for (const lon of [-9.1498, -9.14, -9.13]) {
      const p = projection({ lon, lat: 38.72509, radius: 4340 }, 1820, 895, 382)
      const cells = trailGrid(p)
      expect(cells[0].size).toBeLessThanOrEqual(256)
      expect(cells.every(({ url }) => url.includes('/hiking/14/'))).toBe(true)
      expect(cells.length).toBeLessThanOrEqual(60)
    }
  })
  it('balances source detail with the legibility of baked-in signs on high-DPI screens', () => {
    const p = projection({ lon: -9.15, lat: 38.72, radius: 2770 }, 390, 786)
    const regular = trailGrid(p)[0].size
    const dense = trailGrid(p, 2)[0].size
    expect(regular).toBeGreaterThan(256)
    expect(dense).toBeCloseTo(regular / 2)
    expect(trailGrid(p, 3)[0].size).toBeCloseTo(dense)
  })
  it.each([-179.99, 179.99])('wraps longitude at %i without gaps', (lon) => {
    const cells = trailGrid(projection({ lon, lat: -12, radius: 40000 }, 840, 840))
    const [z] = cells[0].url.split('/').slice(-3)
    const east = cells.find((cell) => cell.url.includes('/hiking/' + z + '/0/'))!
    const west = cells.find((cell) => cell.url.includes('/hiking/' + z + '/' + (2 ** Number(z) - 1) + '/'))!
    expect(west.x + west.size).toBeCloseTo(east.x, 6)
  })
  it('bounds tile requests on wide screens and at polar limits', () => {
    for (const lat of [-85, 0, 85]) {
      const cells = trailGrid(projection({ lon: 0, lat, radius: 100000 }, 5000, 3000))
      expect(cells.length).toBeGreaterThan(0)
      expect(cells.length).toBeLessThanOrEqual(60)
      for (const cell of cells) {
        const [z, x, y] = cell.url.replace('.png', '').split('/').slice(-3).map(Number)
        expect(x >= 0 && x < 2 ** z && y >= 0 && y < 2 ** z).toBe(true)
      }
    }
  })
})

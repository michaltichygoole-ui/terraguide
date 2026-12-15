import { describe, expect, it } from 'vitest'
import { Layout, labelRows } from '../src/cartography'

describe('Map frame layout', () => {
  it('reserves controls and scale, accepts adjacency and detects cross-bucket collisions', () => {
    const layout = new Layout([120, 0, 1000, 725])
    layout.block(140, 660, 144, 52)
    expect(layout.fits(130, 695, 220, 22)).toBe(false)
    expect(layout.fits(286, 695, 210, 22, false)).toBe(true)
    expect(layout.fits(286, 695, 210, 22)).toBe(true)
    expect(layout.fits(285, 690, 85, 10)).toBe(false)
    expect(layout.fits(496, 695, 210, 22)).toBe(true)
    expect(layout.fits(119, 90, 60, 10)).toBe(false)
    expect(layout.fits(965, 60, 60, 10)).toBe(false)
  })
  it('keeps dense numbers legible at the frame edge without hiding one under another', () => {
    const layout = new Layout([0, 0, 600, 830])
    const markers = Array.from({ length: 80 }, () => layout.marker(2, 1, 13)!)
    for (const [i, [x, y]] of markers.entries()) {
      expect(x >= 13 && x <= 587 && y >= 13 && y <= 817).toBe(true)
      expect(markers.slice(0, i).every(([a, b]) => Math.abs(a - x) >= 26 || Math.abs(b - y) >= 26)).toBe(true)
    }
  })
  it('preserves long names when wrapping and lets the index handle names that cannot fit', () => {
    const measure = (s: string) => s.length * 8
    expect(labelRows('Museum of Modern Art', measure, 90)[0].rows).toEqual(['Museum of', 'Modern Art'])
    expect(labelRows('Mühlhausen', measure, 60)).toEqual([])
    expect(labelRows('Hrad', measure, 180)).toEqual([{ rows: ['Hrad'], width: 32 }])
  })
})

describe('Map symbols', () => {
  it('distinguishes pale transit fills, dark accents, and days without using emoji', async () => {
    const { glyphInk, dayColor, serviceGlyph } = await import('../src/symbols')
    expect(glyphInk('#ffed38')).toBe('#000')
    expect(glyphInk('#08634b')).toBe('#fff')
    expect(dayColor(1)).not.toBe(dayColor(2))
    const types = ['toilets', 'bench', 'drinking_water', 'shelter', 'clinic', 'stop', 'cafe', 'elevator']
    const marks = types.map((type) =>
      serviceGlyph({ id: type, type, name: '', description: '', lon: 1, lat: 1, group: 'practical' }),
    )
    expect(new Set(marks).size).toBe(types.length)
  })
})

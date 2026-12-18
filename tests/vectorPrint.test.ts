import { readFile } from 'node:fs/promises'
import { inflateSync } from 'node:zlib'
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defaults, type Scene } from '../src/data'
import { atlasFrames, vectorPrint, vectorProjection } from '../src/vectorPrint'

const c = { ...defaults, view: { lon: 0, lat: 0, radius: 1500 } }
const sheet = { paper: 'A4' as const, margin: 10, landscape: false }
const scene: Scene = {
  tiles: [
    {
      x: 0,
      y: 0,
      z: 0,
      extent: 4096,
      labels: [],
      paths: {},
      remote: false,
      rawPaths: { water: 'M2047 2047 2048 2047 2048 2048Z' },
    },
  ],
  missed: 0,
  online: false,
}
const options = {
  c,
  scene,
  title: 'Výlety',
  sheet,
  list: [{ name: 'Český bod', lon: 0, lat: 0, id: 'a', number: 3, type: 'test', description: '' }],
  attribution: '© OpenStreetMap contributors',
  signal: new AbortController().signal,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('vector map and atlas', () => {
  it('covers the overview with four equal-scale overlapping sheets', () => {
    const p = vectorProjection(c, sheet)
    const [a, b, d, e] = atlasFrames(p)
    expect(a.zoom).toBe(b.zoom)
    expect(b.zoom).toBe(d.zoom)
    expect(d.zoom).toBe(e.zoom)
    expect(a.dx).toBe(0)
    expect(a.dy).toBe(0)
    expect((b.dx + p.width) / b.zoom).toBeCloseTo(p.width)
    expect((e.dy + p.height) / e.zoom).toBeCloseTo(p.height)
    expect(p.width - b.dx).toBeCloseTo(p.width * 0.1)
    expect(p.height - d.dy).toBeCloseTo(p.height * 0.1)
  })
  it.each([true, false])(
    'embeds a single reusable vector map and no raster images (atlas %s)',
    async (atlas) => {
      vi.stubGlobal('fetch', async (url: string) => {
        const name = url.includes('latin-ext') ? 'latin-ext' : 'latin'
        return new Response(
          new Uint8Array(
            await readFile('node_modules/@fontsource/inter/files/inter-' + name + '-400-normal.woff'),
          ),
        )
      })
      const blob = await vectorPrint({ ...options, atlas })
      const doc = await PDFDocument.load(await blob.arrayBuffer())
      expect(doc.getPageCount()).toBe(atlas ? 5 : 1)
      expect(doc.getTitle()).toBe('Výlety')
      const forms = []
      for (const [, obj] of doc.context.enumerateIndirectObjects()) {
        if (!(obj instanceof PDFRawStream)) continue
        const subtype = obj.dict.get(PDFName.of('Subtype'))
        expect(subtype).not.toBe(PDFName.of('Image'))
        if (subtype === PDFName.of('Form')) forms.push(inflateSync(obj.contents).toString())
      }
      expect(forms).toHaveLength(1)
      expect(forms[0]).toContain('2047 2047 m\n2048 2047 l\n2048 2048 l\nh\nf')
    },
  )
  it('rejects incomplete or cancelled requests before loading fonts', async () => {
    await expect(vectorPrint({ ...options, scene: { ...scene, missed: 1 }, atlas: false })).rejects.toThrow(
      'podkladu',
    )
    await expect(vectorPrint({ ...options, signal: AbortSignal.abort(), atlas: true })).rejects.toThrow()
  })
})

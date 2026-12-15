import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { paperSize, printLink, printMap, printPixels, setDensity, type PrintOptions } from '../src/print'
import { detailView, tripClock } from '../src/exporter'
import { distance } from '../src/geo'

describe('physical print size', () => {
  it('uses A4 at 300 DPI by default', () => {
    expect(paperSize({lang:'en'})).toEqual([210, 297])
    expect(printPixels({lang:'cs'})).toEqual([2480, 3508])
    expect(printPixels({lang:'cs',landscape:true})).toEqual([3508, 2480])
  })

  it('normalizes orientation of the supplied sheet size', () => {
    expect(paperSize({lang:'en',paper:[300,200]})).toEqual([200, 300])
    expect(paperSize({lang:'en',paper:'A5',landscape:true})).toEqual([210, 148])
  })

  it('respects US paper dimensions in physical units', () => {
    expect(printPixels({lang:'en',paper:'Letter',dpi:300})).toEqual([2550,3300])
    expect(printPixels({lang:'en',paper:'Legal',dpi:300,landscape:true})).toEqual([4200,2550])
  })

  it('checks the pixel budget without silently reducing DPI', () => {
    expect(printPixels({lang:'en',paper:'A0',dpi:150})).toEqual([4967,7022])
    expect(printPixels({lang:'en',paper:'A4',dpi:600})).toEqual([4961,7016])
    expect(() => printPixels({lang:'en',paper:'A0',dpi:600})).toThrow('150 DPI')
    expect(() => printPixels({lang:'cs',paper:[500,NaN]})).toThrow('mm')
    expect(() => printPixels({lang:'cs',dpi:Infinity})).toThrow('DPI')
  })

  it('sets JPEG density for both new and existing JFIF headers', async () => {
    const input = new Uint8Array([0xff,0xd8,0xff,0xdb,0,24])
    const once = await setDensity(input, 'jpeg', 150).arrayBuffer()
    const twice = await setDensity(new Uint8Array(once), 'jpeg', 600).arrayBuffer()
    expect(twice.byteLength).toBe(once.byteLength)
    const v = new DataView(twice)
    expect(v.getUint8(13)).toBe(1)
    expect(v.getUint16(14)).toBe(600)
    expect(v.getUint16(16)).toBe(600)
  })

  it('writes one PNG pHYs chunk with physical units and valid checksum', async () => {
    const input = new Uint8Array(45)
    input.set([73,68,65,84],37) // IDAT after 33-byte header
    const once = await setDensity(input, 'png', 200).arrayBuffer()
    const twice = await setDensity(new Uint8Array(once), 'png', 300).arrayBuffer()
    expect(twice.byteLength).toBe(input.byteLength + 21)
    const v = new DataView(twice)
    expect(v.getUint32(37)).toBe(0x70485973)
    expect(v.getUint32(41)).toBe(11811)
    expect(v.getUint32(45)).toBe(11811)
    expect(v.getUint8(49)).toBe(1)
    expect(v.getUint32(50)).toBe(crc32(new Uint8Array(twice,37,13)))
  })
})

describe('print input', () => {
  it('focuses the extra map on the densest group, independent of resolution', () => {
    const view = { lon: 14.41, lat: 50.08, radius: 1500 }
    const sites = [
      { lon: 14.396, lat: 50.078 },
      { lon: 14.420, lat: 50.087 },
      { lon: 14.421, lat: 50.088 },
      { lon: 14.422, lat: 50.087 },
    ]
    const focus = detailView(view,sites)
    expect(focus.radius).toBeLessThan(view.radius)
    expect(distance(focus,sites[0])).toBeGreaterThan(focus.radius)
    for (const s of sites.slice(1)) expect(distance(focus,s)).toBeLessThan(focus.radius)
    expect(detailView(view,[])).toMatchObject({lon:view.lon,lat:view.lat})
  })

  it('keeps focus across the date line and formats local arrival times after midnight', () => {
    const focus = detailView({lon:179.999,lat:0,radius:1000},
      [{lon:179.999,lat:0},{lon:-179.999,lat:0}])
    expect(Math.abs(focus.lon)).toBeCloseTo(180, 4)
    expect(tripClock('08:20',65)).toBe('09:25')
    expect(tripClock('23:30',45)).toBe('00:15 (+1)')
  })
  it('accepts web destinations only for QR and PDF annotations', () => {
    expect(printLink('https://www.wikidata.org/wiki/Q42')).toBe('https://www.wikidata.org/wiki/Q42')
    for (const uri of ['javascript:alert(1)','file:///tmp/x','https://user:pass@example.com','data:text/html,test','/relative','']) {
      expect(printLink(uri)).toBeUndefined()
    }
  })

  it('honours cancellation before loading the renderer', async () => {
    const signal = AbortSignal.abort()
    const o: PrintOptions = {
      signal, lang:'cs', title:'Praha', subtitle:'Mapa', places:[],
      attribution:'© OpenStreetMap contributors', drawMap: () => { throw Error('Should not run') },
    }
    await expect(printMap(o,'guide')).rejects.toMatchObject({ name:'AbortError' })
  })
})

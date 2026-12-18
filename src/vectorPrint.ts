/** Native PDF paths in a shared Form XObject. The overview and four atlas
 * sheets crop the exact same projected geometry; labels stay at print size. */
import fontkit from '@pdf-lib/fontkit'
import latin from '@fontsource/inter/files/inter-latin-400-normal.woff?url'
import extended from '@fontsource/inter/files/inter-latin-ext-400-normal.woff?url'
import {
  PDFDocument,
  type PDFPage,
  type PDFFont,
  rgb,
  pushGraphicsState,
  popGraphicsState,
  rectangle,
  clip,
  endPath,
  concatTransformationMatrix,
  drawObject,
} from 'pdf-lib'
import { Layout } from './cartography'
import { contourLines, contourInterval, contourCredit } from './contours'
import { type Config, type Item, type Scene } from './data'
import { palettes } from './draw'
import { clamp, niceUnit, projection, type Coord, type Projection } from './geo'
import { paperSize, type PrintOptions } from './print'
import { dayColor, glyphInk } from './symbols'

type Sheet = Pick<PrintOptions, 'paper' | 'landscape' | 'margin'>
type Options = {
  c: Config
  scene: Scene
  list: Item[]
  title: string
  attribution: string
  sheet: Sheet
  atlas: boolean
  signal: AbortSignal
  progress?: (n: number, m: number) => void
}
const pt = 72 / 25.4
const margin = (s: Sheet) => clamp(s.margin ?? 10, 4, 25) * pt
const header = 34,
  footer = 90
const ink = '#213938',
  green = '#116551',
  white = '#ffffff'

export function vectorProjection(c: Config, sheet: Sheet) {
  const [w, h] = paperSize({ ...sheet, lang: c.lang })
  const pad = 2 * margin(sheet)
  return projection(
    { ...c.view, radius: c.view.radius * 1.04 },
    w * pt - pad,
    h * pt - pad - header - footer,
    0,
    0,
    true,
  )
}

// A 1.9x magnification leaves 10% of each sheet shared with its neighbour.
const zoom = 1.9
export function atlasFrames(p: Projection) {
  return ['A1', 'B1', 'A2', 'B2'].map((name, i) => ({
    name,
    zoom,
    dx: i % 2 ? (zoom - 1) * p.width : 0,
    dy: i >= 2 ? (zoom - 1) * p.height : 0,
  }))
}
const num = (x: number) => Number(x.toFixed(5))
function color(hex: string) {
  const digits = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1)
  const n = parseInt(digits, 16)
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}
function paint(hex: string, stroke = false) {
  const { red, green, blue } = color(hex)
  return [num(red), num(green), num(blue), stroke ? 'RG' : 'rg'].join(' ')
}
// tile.worker produces integer-coordinate M...Z paths. Only emit numbers and
// known operators, never copy a source string into the PDF graphics stream.
function pathCommands(d: string) {
  const parts: string[] = []
  for (const [op, x, y] of d.matchAll(/M?(-?\d+) (-?\d+)|Z/g)) {
    parts.push(op === 'Z' ? 'h' : x + ' ' + y + (op.startsWith('M') ? ' m' : ' l'))
  }
  return parts.join('\n')
}

type Label = { name: string; alternate?: string; x: number; y: number; rank: number }
async function geography(doc: PDFDocument, p: Projection, { scene, c, signal }: Options) {
  const [paper, building, grass, forest, water, street, arterial, edge] = palettes[c.theme]
  const ops = ['1 J 1 j', paint(paper), '0 0 ' + num(p.width) + ' ' + num(p.height) + ' re f']
  const names: Label[] = []
  const thin = clamp(2 / p.mpp, 0.28, 1.1)
  for (const tile of scene.tiles) {
    signal.throwIfAborted()
    const size = p.scale / 2 ** tile.z
    const x = tile.x * size - p.x0 * p.scale,
      y = tile.y * size - p.y0 * p.scale
    if (x >= p.width || y >= p.height || x + size <= 0 || y + size <= 0) continue
    const k = size / tile.extent
    const raw = tile.rawPaths
    if (!raw) throw Error(c.lang === 'cs' ? 'Chybí vektorová geometrie.' : 'Missing vector geometry.')
    ops.push(
      'q',
      [num(k), 0, 0, num(k), num(x), num(y), 'cm'].join(' '),
      '0 0 ' + tile.extent + ' ' + tile.extent + ' re W n',
    )
    function layer(key: string, hex: string, width = 0) {
      const path = raw?.[key]
      if (!path) return
      ops.push(paint(hex, !!width))
      if (width) ops.push(num(width / k) + ' w')
      ops.push(pathCommands(path), width ? 'S' : 'f')
    }
    layer('grass', grass)
    layer('park', grass)
    layer('forest', forest)
    layer('sand', c.theme === 'mono' ? '#eeeeee' : '#f6e1ab')
    layer('stream', water, thin)
    layer('river', water, thin * 2)
    layer('water', water)
    if (p.mpp < 19 && !['minimal', 'nature'].includes(c.theme)) layer('building', building)
    layer('plaza', street)
    layer('rail', edge, 0.65)
    layer('path', ['hiking', 'nature'].includes(c.template) ? '#966d50' : street, 0.55)
    layer('cycle', c.layers.includes('bike') ? '#067f9d' : street, 0.75)
    layer('lane', street, thin * 1.8)
    layer('road', edge, thin * 4.8)
    layer('arterial', edge, thin * 6.8)
    layer('road', street, thin * 4)
    layer('arterial', arterial, thin * 6)
    ops.push('Q')
    if (c.layers.includes('labels')) {
      for (const l of tile.labels) {
        if (!l.name || !['place', 'mountain_peak', 'water_name', 'transportation_name'].includes(l.layer))
          continue
        const road = l.layer === 'transportation_name'
        if (road && l.length * k < 42) continue
        names.push({
          name: (c.lang === 'cs' ? l.cs : l.en) || l.name,
          alternate: l.en,
          x: x + l.x * k,
          y: y + l.y * k,
          rank: road ? 1000 : l.rank,
        })
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  function line(points: Coord[], hex: string, width: number) {
    let prev: Coord | undefined,
      connected = false
    const path: string[] = []
    for (const point of points) {
      const next = p.project(...point),
        [x, y] = next
      if (
        prev &&
        Math.abs(x - prev[0]) < p.scale / 2 &&
        Math.min(x, prev[0]) <= p.width &&
        Math.max(x, prev[0]) >= 0 &&
        Math.min(y, prev[1]) <= p.height &&
        Math.max(y, prev[1]) >= 0
      ) {
        if (!connected) path.push(num(prev[0]) + ' ' + num(prev[1]) + ' m')
        path.push(num(x) + ' ' + num(y) + ' l')
        connected = true
      } else connected = false
      prev = next
    }
    if (path.length)
      ops.push(paint(c.theme === 'mono' ? '#404040' : hex, true), width + ' w', path.join('\n'), 'S')
  }
  const contours = c.layers.includes('contours') ? contourLines(p) : []
  for (const { elevation, points } of contours) {
    const major = elevation % (2 * contourInterval(p)) === 0
    line(points, c.theme === 'dark' ? '#f5d6ab' : '#987454', major ? 0.52 : 0.23)
    if (!major || !c.layers.includes('labels')) continue
    let [a, b] = p.project(...points[0])
    for (const point of points) {
      const [x, y] = p.project(...point)
      if (Math.hypot(x - a, y - b) < 30) continue
      names.push({ name: elevation + ' m', x, y, rank: 0 })
      a = x
      b = y
    }
  }
  for (const overlay of [
    c.layers.includes('transit') && scene.transport,
    c.layers.includes('hiking') && scene.hiking,
  ]) {
    if (!overlay) continue
    for (const { properties: r, geometry: g } of overlay.features) {
      if (g.type !== 'LineString') continue
      if (
        overlay === scene.transport &&
        scene.reg?.id === 'prague' &&
        c.template !== 'transit' &&
        c.theme !== 'transport' &&
        r.mode !== 'metro'
      )
        continue
      line(g.coordinates, r.color || '#c34f43', 1.25)
    }
  }
  for (const [i, d] of (c.itinerary?.days ?? []).entries()) {
    if (d.routed && (!c.activeDay || c.activeDay === i + 1))
      for (const seg of d.tracks) line(seg, dayColor(i + 1), 2.15)
  }
  for (const seg of c.tracks) line(seg, '#9358c5', 2.1)
  signal.throwIfAborted()
  const ref = doc.context.register(
    doc.context.flateStream(ops.join('\n'), {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, p.width, p.height],
      Resources: {},
    }),
  )
  return { ref, names: names.sort((a, b) => a.rank - b.rank), contours: contours.length > 0 }
}

async function typography(doc: PDFDocument, signal: AbortSignal) {
  doc.registerFontkit(fontkit)
  const fonts = await Promise.all(
    [latin, extended].map(async (url) => {
      const response = await fetch(url, { signal })
      if (!response.ok) throw Error('Inter')
      const font = await doc.embedFont(await response.arrayBuffer(), {
        subset: true,
        features: { liga: false, kern: false },
      })
      return { font, chars: new Set(font.getCharacterSet()) }
    }),
  )
  function shape(input: string, size: number) {
    const runs: { font: PDFFont; value: string; width: number }[] = []
    for (const ch of input.normalize('NFC').replace(/\p{Cc}|\p{Cf}/gu, ' ')) {
      const face = fonts.find((f) => f.chars.has(ch.codePointAt(0)!))
      const font = face?.font ?? fonts[0].font
      if (runs.at(-1)?.font !== font) runs.push({ font, value: '', width: 0 })
      runs.at(-1)!.value += face ? ch : '?'
    }
    let width = 0
    for (const run of runs) {
      run.width = run.font.widthOfTextAtSize(run.value, size)
      width += run.width
    }
    return { width, runs }
  }
  function text(
    page: PDFPage,
    input: string,
    x: number,
    y: number,
    size: number,
    max: number,
    hex = ink,
    align = 0,
  ) {
    let { width, runs } = shape(input, size)
    if (width > max) {
      const chars = Array.from(input)
      while (chars.length && width > max) {
        chars.splice(Math.min(chars.length - 1, Math.floor((chars.length * max) / width)))
        ;({ width, runs } = shape(chars.join('') + '…', size))
      }
    }
    x -= align * width
    for (const run of runs) {
      page.drawText(run.value, { x, y, size, color: color(hex), font: run.font })
      x += run.width
    }
  }
  const supported = (name: string) =>
    Array.from(name.normalize('NFC')).every((ch) => fonts.some((f) => f.chars.has(ch.codePointAt(0)!)))
  return { text, shape, supported }
}

export async function vectorPrint(opts: Options): Promise<Blob> {
  const { c, scene, list, title, attribution, sheet, atlas, signal, progress } = opts
  signal.throwIfAborted()
  const cs = c.lang === 'cs'
  if (scene.missed || !scene.tiles.length)
    throw Error(
      cs
        ? 'Chybí část mapového podkladu. Zmenšete výřez nebo zkontrolujte připojení.'
        : 'Some map data is missing. Reduce the area or check the connection.',
    )
  const p = vectorProjection(c, sheet)
  const { width: w, height: h } = p,
    m = margin(sheet)
  const pageSize: [number, number] = [w + 2 * m, h + 2 * m + header + footer]
  const doc = await PDFDocument.create()
  doc.setCreator('TerraGuide')
  doc.setTitle(title)
  doc.setSubject(atlas ? 'TerraGuide · Atlas' : 'TerraGuide · PDF')
  doc.setLanguage(c.lang)
  const [{ text, shape, supported }, { ref, names, contours }] = await Promise.all([
    typography(doc, signal),
    geography(doc, p, opts),
  ])
  const frames = [
    { name: atlas ? (cs ? 'Přehled' : 'Overview') : cs ? 'Mapa' : 'Map', zoom: 1, dx: 0, dy: 0 },
    ...(atlas ? atlasFrames(p) : []),
  ]
  const cols = Math.max(2, Math.floor(w / 129)),
    cell = w / cols
  // Reserve the entire credit before fitting the index. This matters on A5
  // with large margins and a separate elevation source.
  const credit =
    contours && !attribution.includes(contourCredit) ? attribution + ' / ' + contourCredit : attribution
  const lines: string[] = []
  const creditSize = 6
  let line = ''
  for (const word of credit.split(/\s+/)) {
    const next = line ? line + ' ' + word : word
    if (line && shape(next, creditSize).width > w) {
      lines.push(line)
      line = word
    } else line = next
  }
  lines.push(line)
  const rows = clamp(1 + Math.floor((footer - 30 - lines.length * 7) / 14), 0, 4)
  const side = Math.floor((pageSize[1] - 2 * m - header - 10) / 14)
  const indexPages = Math.ceil(Math.max(0, list.length - rows * cols) / (side * cols))
  const total = frames.length + indexPages
  const places = list.map((item, i) => {
    const xy = p.project(item.lon, item.lat)
    const cell =
      xy[0] < 0 || xy[0] > w || xy[1] < 0 || xy[1] > h
        ? '–'
        : (xy[0] < w / 2 ? 'A' : 'B') + (xy[1] < h / 2 ? '1' : '2')
    return { item, number: String(item.number ?? i + 1), xy, cell }
  })
  function pageHeader(name: string) {
    const page = doc.addPage(pageSize)
    const pageNumber = doc.getPageCount()
    progress?.(pageNumber, total)
    const top = pageSize[1] - m
    text(page, 'TerraGuide', m, top - 8, 8.5, 85, green)
    text(page, title, m, top - 26, 15, w - 96)
    text(page, name + '   ·   ' + pageNumber + ' / ' + total, m + w, top - 25, 10, 92, green, 1)
    return page
  }
  function entry(page: PDFPage, place: (typeof places)[number], i: number, y: number, rows: number) {
    const x = m + Math.floor(i / rows) * cell
    const base = y - (i % rows) * 14
    text(page, place.number, x, base, 8, 18, green)
    const offset = atlas ? 33 : 19
    if (atlas) text(page, place.cell, x + 17, base, 7, 15, green)
    text(page, place.item.name, x + offset, base, 8, cell - offset - 7)
  }
  for (const frame of frames) {
    signal.throwIfAborted()
    const { zoom: z, dx, dy } = frame
    const page = pageHeader(frame.name)
    const bottom = m + footer,
      top = bottom + h
    const form = page.node.newXObject('Geo', ref)
    page.pushOperators(
      pushGraphicsState(),
      rectangle(m, bottom, w, h),
      clip(),
      endPath(),
      concatTransformationMatrix(z, 0, 0, -z, m - dx, top + dy),
      drawObject(form),
      popGraphicsState(),
    )
    const layout = new Layout([m + 2, bottom + 2, m + w - 2, top - 2])
    if (z === 1 && atlas) {
      for (const f of frames.slice(1)) {
        const x = m + f.dx / f.zoom,
          y = top - f.dy / f.zoom
        page.drawRectangle({
          x,
          y: y - h / f.zoom,
          width: w / f.zoom,
          height: h / f.zoom,
          borderColor: color(green),
          borderWidth: 0.7,
          borderDashArray: [3, 3],
        })
        page.drawRectangle({ x: x + 2, y: y - 18, width: 25, height: 16, color: color(green) })
        text(page, f.name, x + 14.5, y - 13, 9, 24, white, 0.5)
        layout.block(x, y - 20, 29, 20)
      }
    }
    const visible = places.filter(
      ({ xy: [x, y] }) => x * z >= dx && x * z <= dx + w && y * z >= dy && y * z <= dy + h,
    )
    const markers = visible.map((place) => {
      const x = m + place.xy[0] * z - dx,
        y = top - place.xy[1] * z + dy
      const position = layout.marker(x, y, 8.6)
      if (!position) return
      const [a, b] = position
      if (Math.hypot(x - a, y - b) > 1)
        page.drawLine({ start: { x, y }, end: { x: a, y: b }, color: color(ink), thickness: 0.7 })
      return { ...place, x: a, y: b }
    })
    for (const place of markers) {
      if (!place) continue
      const { x, y, item, number } = place
      const fill = c.theme === 'mono' ? ink : item.color || c.accent
      page.drawCircle({ x, y, size: 7.3, color: color(fill), borderColor: color(white), borderWidth: 1.15 })
      text(page, number, x, y - 2.55, number.length > 2 ? 6.6 : 8, 14, glyphInk(fill), 0.5)
    }
    function label(name: string, x: number, y: number, size: number, primary = false) {
      if (name.length > 52 || !layout.fits(x - 8, y - 5, 16, 10, false)) return
      const width = shape(name, size).width
      if (!width || width > 152 || !layout.fits(x - width / 2 - 3, y - 6, width + 6, 12)) return
      page.drawRectangle({
        x: x - width / 2 - 2,
        y: y - 5,
        width: width + 4,
        height: 10,
        color: color(white),
        opacity: primary ? 0.93 : 0.77,
      })
      text(page, name, x, y - size * 0.34, size, width + 1, primary ? ink : '#506565', 0.5)
      return true
    }
    for (const place of markers) {
      if (!place || !c.layers.includes('labels') || !supported(place.item.name)) continue
      if (!label(place.item.name, place.x, place.y - 16, 8.2, true))
        label(place.item.name, place.x, place.y + 16, 8.2, true)
    }
    const used = new Set<string>()
    for (const l of names) {
      if (used.size > Math.min(220, (w * h) / 4700)) break
      const name = supported(l.name) ? l.name : l.alternate
      if (
        name &&
        !used.has(name) &&
        (name === l.name || supported(name)) &&
        label(name, m + l.x * z - dx, top - l.y * z + dy, l.rank >= 1000 ? 6.6 : 7.5)
      )
        used.add(name)
    }
    const mpp = p.mpp / z
    const scale = niceUnit(mpp),
      len = scale / mpp
    page.drawLine({
      start: { x: m, y: bottom - 10 },
      end: { x: m + len, y: bottom - 10 },
      thickness: 1.7,
      color: color(ink),
    })
    text(page, scale >= 1000 ? scale / 1000 + ' km' : scale + ' m', m + len + 4, bottom - 12, 7, 52)
    let scaleText = '1 : ' + Math.round(mpp * 1000 * pt).toLocaleString(c.lang) + '   ·   N ↑'
    if (contours) scaleText += '   ·   ' + (cs ? 'Vrstevnice' : 'Contours') + ' ' + contourInterval(p) + ' m'
    text(page, scaleText, m + w, bottom - 12, 7.5, w - len - 56, green, 1)
    const slots = z === 1 ? places : visible
    slots.slice(0, rows * cols).forEach((place, i) => entry(page, place, i, bottom - 26, rows))
    lines.forEach((value, i) =>
      text(page, value, m, m + 1 + (lines.length - i - 1) * 7, creditSize, w, '#465f5f'),
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  for (let i = 0; i < indexPages; i++) {
    const page = pageHeader(cs ? 'Místa' : 'Places')
    const start = (rows + i * side) * cols
    places
      .slice(start, start + cols * side)
      .forEach((place, n) => entry(page, place, n, pageSize[1] - m - header - 8, side))
  }
  signal.throwIfAborted()
  const bytes = await doc.save()
  signal.throwIfAborted()
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' })
}

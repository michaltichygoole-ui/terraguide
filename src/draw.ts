import type { Config, Item, Scene, Theme } from './data'
import { clamp, niceUnit, type Coord, type Projection } from './geo'
import { Layout, labelRows } from './cartography'
import { dayColor, drawIcon, serviceGlyph, glyphInk } from './symbols'
import type { Label } from './tile.worker'
import { maskSize, type TrailFrame } from './trails'
import { drawContours } from './contours'
export const pictures: Record<string, string> = {
  Q193369: 'castle',
  Q204871: 'bridge',
  Q729370: 'orloj',
  Q732697: 'theatre',
  Q12256: 'petrin',
  Q1130137: 'rudolfinum',
  Q1488700: 'powder',
  Q2420392: 'nicholas',
}
const images: Record<string, HTMLImageElement> = {}
export async function artworks() {
  await Promise.all(
    Object.entries(pictures).map(async ([id, name]) => {
      const im = new Image()
      im.src = import.meta.env.BASE_URL + 'landmarks/' + name + '.svg'
      await im.decode().catch(() => {})
      if (im.naturalWidth) images[id] = im
    }),
  )
}
// paper, buildings, open land, woods, water, street, main road, road edge, ink, street text, river text
export const palettes: Record<Theme, string[]> = {
  classic: [
    '#f5f1e7',
    '#e3dccf',
    '#c6dfa7',
    '#a6cd94',
    '#8bcedd',
    '#fffefa',
    '#ffefc0',
    '#d3cbbb',
    '#233939',
    '#716c62',
    '#287996',
  ],
  modern: [
    '#f3f5f7',
    '#d6dfe5',
    '#c6e7c8',
    '#aad8b4',
    '#8eccf1',
    '#ffffff',
    '#fff',
    '#c8cfd5',
    '#1e384f',
    '#667b89',
    '#3274a6',
  ],
  history: [
    '#f3e7cf',
    '#d8c29f',
    '#d3cc99',
    '#b5bb88',
    '#a9c8c2',
    '#fff9ec',
    '#fff1d2',
    '#bcaa8f',
    '#5b3825',
    '#7f6041',
    '#446d78',
  ],
  nature: [
    '#f4f3e0',
    '#e3dfd1',
    '#b5d999',
    '#86b682',
    '#8ccfe1',
    '#fff',
    '#fff5d5',
    '#c6c3a9',
    '#265039',
    '#50755a',
    '#2e799d',
  ],
  outdoor: [
    '#f7f4e9',
    '#dfd9ca',
    '#d5e6bf',
    '#a9cfa8',
    '#8ccbdc',
    '#fffffb',
    '#f8db95',
    '#bdb396',
    '#1e3e32',
    '#485e4d',
    '#126688',
  ],
  minimal: [
    '#fafafa',
    '#f2f2ef',
    '#e6efe6',
    '#dae9dc',
    '#b2d8e6',
    '#fff',
    '#fff',
    '#ddd',
    '#283d44',
    '#809199',
    '#497a95',
  ],
  contrast: [
    '#ffffff',
    '#d2d2d2',
    '#b0e098',
    '#87c275',
    '#78bae5',
    '#fff',
    '#ffefad',
    '#747474',
    '#111',
    '#222',
    '#164599',
  ],
  dark: [
    '#242e36',
    '#33414c',
    '#2d5348',
    '#275043',
    '#1c4866',
    '#53616a',
    '#69675a',
    '#1a2631',
    '#fff',
    '#d5dfe6',
    '#9cd8f7',
  ],
  mono: [
    '#ffffff',
    '#e1e1e1',
    '#efefef',
    '#dcdcdc',
    '#c4c4c4',
    '#fff',
    '#fff',
    '#b3b3b3',
    '#151515',
    '#555',
    '#505050',
  ],
  transport: [
    '#f4f4f2',
    '#e1e0de',
    '#d9e8d1',
    '#cae2c6',
    '#b6dce9',
    '#fff',
    '#fffceb',
    '#d3d3d1',
    '#213236',
    '#717779',
    '#548497',
  ],
}
// Less contrast in the street grid keeps urban paths legible on a busy map.
const hikingCity = [
  '#f6f4ed',
  '#e7e4da',
  '#daebcd',
  '#b4d7b4',
  '#98d2df',
  '#fffefa',
  '#f9e3b2',
  '#d2c9b6',
  '#1b3c37',
  '#4b5c59',
  '#176886',
]
export function mapPalette(c: Config) {
  return c.theme === 'classic' && c.layers.includes('hiking') ? hikingCity : palettes[c.theme]
}
type C = CanvasRenderingContext2D
export type Hit = { x: number; y: number; w: number; h: number; item: Item }
function drawBase(ctx: C, c: Config, s: Scene, p: Projection) {
  const [paper, building, grass, forest, water, street, main, edge] = mapPalette(c)
  const simple = ['minimal', 'transport'].includes(c.theme)
  const dark = c.theme === 'dark'
  const thin = clamp(3.35 / p.mpp, 0.48, 2.1)
  ctx.fillStyle = paper
  ctx.fillRect(0, 0, p.width, p.height)
  const candidates: (Label & { px: number; py: number; len: number })[] = []
  for (const t of s.tiles) {
    const k = p.scale / 2 ** t.z,
      x = (t.x / 2 ** t.z - p.x0) * p.scale,
      y = (t.y / 2 ** t.z - p.y0) * p.scale
    if (x > p.width || x + k < 0 || y > p.height || y + k < 0) continue
    const factor = k / t.extent
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(factor, factor)
    ctx.beginPath()
    ctx.rect(-0.35 / factor, -0.35 / factor, t.extent + 0.7 / factor, t.extent + 0.7 / factor)
    ctx.clip()
    function fill(key: string, color: string) {
      if (t.paths[key]) {
        ctx.fillStyle = color
        ctx.fill(t.paths[key])
      }
    }
    function line(key: string, color: string, width: number, dash: number[] = []) {
      if (!t.paths[key]) return
      ctx.strokeStyle = color
      ctx.lineWidth = width / factor
      ctx.setLineDash(dash.map((d) => d / factor))
      ctx.stroke(t.paths[key])
    }
    fill('park', grass)
    fill('grass', grass)
    fill('forest', forest)
    fill('sand', c.theme === 'mono' ? '#eee' : dark ? building : '#f6e1ab')
    line('stream', water, 1.8 * thin)
    line('river', water, 3 * thin)
    fill('water', water)
    if (p.mpp < 12 && !['minimal', 'nature'].includes(c.theme)) {
      fill('building', building)
      if (p.mpp < 2) line('building', edge, 0.5)
    }
    fill('plaza', street)
    if (!simple) {
      line('rail', edge, 2)
      line('rail', street, 1, [3, 4])
      line('boundary', c.theme === 'mono' ? '#888' : '#988485', 1, [4, 4])
      line('path', street, Math.max(1.3, 1.7 * thin))
      line('cycle', street, 2 * thin)
      if (['nature', 'outdoor'].includes(c.theme)) line('path', '#966d50', 1, [2.3, 3.8])
    }
    line('lane', street, thin * 2.9)
    line('road', edge, thin * 6.4)
    line('arterial', edge, thin * 9.5)
    line('road', street, thin * 5.45)
    line('arterial', main, thin * 8.4)
    if (c.layers.includes('bike')) line('cycle', c.theme === 'mono' ? '#555' : '#067f9d', 2.4, [4, 3])
    ctx.restore()
    if (!c.layers.includes('labels')) continue
    for (const l of t.labels) {
      if (!l.name || l.layer === 'poi' || l.layer === 'mountain_peak') continue
      const px = x + l.x * factor,
        py = y + l.y * factor
      if (px < p.pad || px > p.width || py < 0 || py > p.height - p.bottom) continue
      if (l.layer === 'place' && ['city', 'country', 'state', 'province'].includes(l.cls) && p.mpp < 20)
        continue
      if (l.layer === 'water_name' && (l.name.length > 26 || p.mpp > 4)) continue
      if (l.layer === 'transportation_name' && (c.theme === 'minimal' || l.length * factor < 42)) continue
      candidates.push({ ...l, px, py, len: l.length * factor })
    }
  }
  return candidates
}
function strokePath(ctx: C, p: Projection, points: Coord[], offset: number) {
  ctx.beginPath()
  if (points.length < 2) return
  const mapped = points.map((pt) => p.project(...pt))
  for (let i = 0; i < mapped.length; i++) {
    const [x, y] = mapped[i]
    let [a, b] = mapped[i - 1] || mapped[0],
      [c, d] = mapped[i + 1] || mapped[i]
    const len = Math.hypot(c - a, d - b) || 1
    if (i === 0 || Math.abs(x - a) > p.scale / 2)
      ctx.moveTo(x - (offset * (d - b)) / len, y + (offset * (c - a)) / len)
    else ctx.lineTo(x - (offset * (d - b)) / len, y + (offset * (c - a)) / len)
  }
}
function lines(ctx: C, c: Config, s: Scene, p: Projection, trails?: TrailFrame) {
  const all = c.template === 'transit' || c.theme === 'transport'
  const routes = [
    ...(c.layers.includes('transit') ? s.transport?.features || [] : []),
    ...(c.layers.includes('hiking') && (!trails || trails.missing.length) ? s.hiking?.features || [] : []),
  ]
  const seen = new Set<string>()
  let clipped = false
  for (const { properties: r, geometry: g } of routes) {
    if (g.type !== 'LineString') continue
    const hiking = r.mode === 'hiking'
    // Avoid painting the same route twice. Regional paths fill tile gaps only.
    if (hiking && trails && !clipped) {
      ctx.save()
      ctx.beginPath()
      for (const { x, y, size } of trails.missing) ctx.rect(x, y, size, size)
      ctx.clip()
      clipped = true
    }
    if (!all && !hiking && r.mode !== 'metro' && s.reg?.id === 'prague') continue
    const key = r.ref + ':' + r.mode
    if (!hiking && seen.has(key) && !all) continue
    seen.add(key)
    const w = hiking ? 2.45 : r.mode === 'metro' ? (all ? 4.5 : 2.5) : 1.8
    strokePath(ctx, p, g.coordinates, (r.offset || 0) * (w + 0.8))
    ctx.globalAlpha = hiking || all ? 0.94 : 0.65
    ctx.strokeStyle = 'white'
    ctx.lineWidth = w + 1.6
    ctx.stroke()
    ctx.strokeStyle = c.theme === 'mono' ? (hiking ? '#444' : '#666') : r.color || '#c34f43'
    ctx.lineWidth = w
    if (!hiking && !all) ctx.setLineDash([6, 4])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
  }
  if (clipped) ctx.restore()
  for (const [i, day] of (c.itinerary?.days ?? []).entries()) {
    if (!day.routed || (c.activeDay && c.activeDay !== i + 1)) continue
    for (const segment of day.tracks) {
      // Only real graph geometry is drawn. Never connect disjoint segments
      // or present a suggested sequence as a verified path.
      strokePath(ctx, p, segment, 0)
      ctx.lineWidth = c.activeDay ? 7.7 : 6.5
      ctx.strokeStyle = '#fff'
      ctx.stroke()
      ctx.lineWidth = c.activeDay ? 4.7 : 3.8
      ctx.strokeStyle = c.theme === 'mono' ? '#1b1b1b' : dayColor(i + 1)
      if ((c.theme === 'mono' && i % 2) || i >= 7) ctx.setLineDash([9, 4])
      ctx.stroke()
      ctx.setLineDash([])
    }
  }
  for (const segment of c.tracks) {
    strokePath(ctx, p, segment, 0)
    ctx.lineWidth = 6
    ctx.strokeStyle = 'white'
    ctx.stroke()
    ctx.lineWidth = 3.6
    ctx.strokeStyle = c.theme === 'mono' ? '#333' : '#9358c5'
    ctx.stroke()
  }
}
function disc(ctx: C, x: number, y: number, r: number, color: string, text: string) {
  ctx.fillStyle = color
  ctx.strokeStyle = 'white'
  ctx.lineWidth = r > 9 ? 2.2 : 1.55
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = glyphInk(color)
  ctx.font = '750 ' + r * (text.length > 2 ? 0.8 : 1.04) + 'px "Inter Variable", sans-serif'
  ctx.fillText(text, x, y + 0.5)
}
export function draw(
  canvas: HTMLCanvasElement,
  dpr: number,
  c: Config,
  s: Scene,
  p: Projection,
  list: Item[],
  extras: Item[],
  print = false,
  selected?: string,
  trails?: TrailFrame,
) {
  const ctx = canvas.getContext('2d')!,
    hits: Hit[] = []
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const [paper, , , , , , , , ink, streetText, riverText] = mapPalette(c)
  const dark = c.theme === 'dark'
  const hiking = c.layers.includes('hiking')
  const labels = drawBase(ctx, c, s, p)
  const labelContours =
    c.layers.includes('contours') && s.reg?.id === 'krkonose' ? drawContours(ctx, p, c.theme) : undefined
  if (trails) {
    ctx.save()
    ctx.imageSmoothingQuality = 'high'
    // Adjacent edges share device-pixel boundaries even at fractional zoom.
    const snap = (n: number) => Math.round(n * dpr) / dpr
    for (const { image, x, y, size } of trails.tiles) {
      ctx.drawImage(image, snap(x), snap(y), snap(x + size) - snap(x), snap(y + size) - snap(y))
    }
    ctx.restore()
  }
  lines(ctx, c, s, p, trails)
  const grid = new Layout([p.pad + 1, 1, p.width - 1, p.height - p.bottom - 1])
  const metres = niceUnit(p.mpp)
  const scaleWidth = metres / p.mpp
  const scaleX = p.pad + (print ? 15 : 24)
  const scaleY = p.height - p.bottom - (print ? 20 : p.width < 761 ? 79 : 25)
  grid.block(scaleX - 11, scaleY - 23, scaleWidth + 22, 35)
  if (!print && canvas.parentElement) {
    // The parent remains fixed through a temporary gesture transform.
    const host = canvas.parentElement.getBoundingClientRect()
    const shell = canvas.closest('.shell') ?? canvas.parentElement
    for (const el of shell.querySelectorAll(
      '.mapcontrols,.tools,.mobileSearch,.credits,.trail-warning,.expand',
    )) {
      const box = el.getBoundingClientRect()
      if (box.width && box.height)
        grid.block(box.left - host.left - 2, box.top - host.top - 2, box.width + 4, box.height + 4)
    }
  }
  const halo = dark ? '#18242f' : c.theme === 'mono' ? '#fff' : '#fffefa'
  const mark = c.theme === 'mono' ? '#222' : c.accent
  // The print composer supplies 4.55 logical units/mm independently of DPI.
  const factor = Math.max(print ? 0.91 : 0.82, (print ? 0.94 : p.width < 680 ? 0.88 : 1) * c.size)
  const mono = c.theme === 'mono'
  const dayItems = new Set((c.itinerary?.days[(c.activeDay ?? 0) - 1]?.items ?? []).map((it) => it.id))
  const pinned = new Set(c.selection?.pinned ?? [])
  const servicePins = new Set(c.services?.pins ?? [])
  function leader(x: number, y: number, a: number, b: number) {
    if (Math.hypot(a - x, b - y) < 2) return
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(a, b)
    ctx.strokeStyle = halo
    ctx.lineWidth = 2.8
    ctx.stroke()
    ctx.strokeStyle = ink
    ctx.lineWidth = 0.95
    ctx.stroke()
  }
  function textWidth(text: string, fs: number, weight: number, space = 0, italic = false) {
    ctx.font =
      (italic ? 'italic ' : '') +
      weight +
      ' ' +
      fs +
      'px ' +
      (italic ? 'Georgia,serif' : '"Inter Variable",sans-serif')
    ctx.letterSpacing = space + 'px'
    const metrics = ctx.measureText(text)
    ctx.letterSpacing = '0px'
    return Math.max(metrics.width, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight || 0)
  }
  function outlined(
    str: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 500,
    angle = 0,
    space = 0,
    italic = false,
  ) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(angle)
    ctx.letterSpacing = space + 'px'
    ctx.font =
      (italic ? 'italic ' : '') +
      weight +
      ' ' +
      size +
      'px ' +
      (italic ? 'Georgia,serif' : '"Inter Variable",sans-serif')
    ctx.strokeStyle = halo
    ctx.lineWidth = size > 12 ? 3.7 : 2.6
    ctx.strokeText(str, 0, 0)
    ctx.fillStyle = color
    ctx.fillText(str, 0, 0)
    ctx.restore()
  }
  function visible(x: number, y: number, d = 0) {
    return x >= p.pad + d && x <= p.width - d && y >= d && y <= p.height - p.bottom - d
  }
  const art = c.layers.includes('art') && c.theme !== 'mono' && p.mpp < 8
  const importance = (item: Item) =>
    item.id === selected ? 4 : pinned.has(item.id) || item.type === 'user' ? 3 : dayItems.has(item.id) ? 2 : 1
  const markers = list
    .map((item) => ({ item, pt: p.project(item.lon, item.lat) }))
    .filter(({ pt: [x, y] }) => visible(x, y))
    .sort((a, b) => importance(b.item) - importance(a.item))
  const radius = Math.max(print ? 11 : 10, (markers.length > 32 ? 10.6 : 12.4) * factor)
  const reserved = markers.flatMap(({ pt: [x, y], item }) => {
    const active = item.id === selected
    const r = Math.max(item.number && item.number > 99 ? 13 : 0, radius * (active ? 1.22 : 1))
    const pt = grid.marker(x, y, r + 2.3)
    if (!pt) return []
    const [a, b] = pt
    leader(x, y, a, b)
    hits.push({ x: a, y: b, w: 2 * r + 5, h: 2 * r + 5, item })
    return [{ item, a, b, r, active, x, y }]
  })
  // Give explicitly selected services space before decorative illustrations
  // and automatic labels. Their count never reduces the numbered selection.
  const isServicePin = (it: Item) => servicePins.has(it.id) || it.id === selected
  for (const it of extras.filter(isServicePin)) {
    const [x, y] = p.project(it.lon, it.lat)
    if (!visible(x, y)) continue
    const r = 13 * factor
    const pt = grid.marker(x, y, r + 3, 5)
    if (!pt) continue
    const [a, b] = pt
    leader(x, y, a, b)
    ctx.fillStyle = mono ? '#202020' : '#f78b33'
    ctx.beginPath()
    ctx.roundRect(a - r - 2.6, b - r - 2.6, 2 * r + 5.2, 2 * r + 5.2, 6)
    ctx.fill()
    drawIcon(ctx, it, a, b, r, mono)
    hits.push({ x: a, y: b, w: 2 * r + 5, h: 2 * r + 5, item: it })
  }
  for (const { a, b, r, item } of reserved) {
    const im = images[item.id]
    if (!art || !im) continue
    const w =
        (!print && p.width < 620 ? 0.76 : 1) *
        (['castle', 'bridge', 'theatre', 'rudolfinum'].includes(pictures[item.id]) ? 97 : 81) *
        factor,
      h = w * 0.8
    const narrow = ['orloj', 'powder', 'petrin'].includes(pictures[item.id])
    const safe = w * (narrow ? 0.6 : 0.96)
    const y = b - h - r * 0.62
    if (
      y < 3 ||
      a - safe / 2 < p.pad ||
      a + safe / 2 > p.width ||
      !grid.fits(a - safe / 2, y, safe, h - r * 0.45 - 3.5)
    )
      continue
    ctx.save()
    ctx.shadowBlur = 5 * dpr
    ctx.shadowColor = 'rgba(64,46,22,.20)'
    ctx.shadowOffsetY = 2 * dpr
    ctx.drawImage(im, a - w / 2, y, w, h)
    ctx.restore()
    hits.push({ x: a, y: y + h / 2, w: safe, h, item })
  }
  for (const m of reserved) {
    const { a, b, r, item, active } = m
    ctx.save()
    ctx.shadowColor = '#172b2e44'
    ctx.shadowBlur = 4 * dpr
    ctx.shadowOffsetY = 1.5 * dpr
    const onDay = dayItems.has(item.id)
    const color = onDay ? dayColor(c.activeDay!) : dayItems.size ? '#6d7978' : item.color || mark
    if (item.rating?.local) ctx.setLineDash([3.5, 2.5])
    disc(ctx, a, b, r, mono ? '#202020' : active ? '#ce572d' : color, String(item.number))
    ctx.restore()
    if (!c.layers.includes('labels')) continue
    const fs = Math.max(print ? 12 : 11.6, 13.7 * factor)
    const text =
      c.bilingual && item.altName && item.altName !== item.name ? item.name + ' / ' + item.altName : item.name
    const alternatives = labelRows(
      text,
      (t) => textWidth(t, fs, 720),
      Math.min(290 * factor, (p.width - p.pad) * 0.72),
    )
    const [dx, dy] = c.offsets[item.id] || [0, 0]
    position: for (const { rows, width } of alternatives) {
      const w = width + 9
      const step = fs * 1.16
      const h = step * rows.length + 6
      const below = b + r + h / 2 + 3
      const above = b - r - h / 2 - 3
      const choices = [
        ...(dx || dy ? [[m.x + dx, m.y + dy]] : []),
        [a, below],
        [a + r + w / 2 + 3, b],
        [a - r - w / 2 - 3, b],
        [a, above],
        [a + w * 0.33, below],
        [a - w * 0.33, below],
        [a + w * 0.33, above],
        [a - w * 0.33, above],
      ]
      for (const [x, y] of choices) {
        if (!grid.fits(x - w / 2, y - h / 2, w, h)) continue
        if ((dx || dy) && x === m.x + dx && y === m.y + dy) {
          const u = clamp(a, x - w / 2, x + w / 2)
          const v = clamp(b, y - h / 2, y + h / 2)
          const len = Math.hypot(u - a, v - b)
          if (len > r + 7) {
            const fromX = a + ((r + 3) * (u - a)) / len
            const fromY = b + ((r + 3) * (v - b)) / len
            // A leader must not run through another label or marker.
            if (grid.fits(Math.min(fromX, u), Math.min(fromY, v), Math.abs(u - fromX), Math.abs(v - fromY)))
              leader(fromX, fromY, u, v)
          }
        }
        rows.forEach((text, i) => outlined(text, x, y + step * (i - (rows.length - 1) / 2), fs, ink, 720))
        hits.push({ x, y, w, h, item })
        break position
      }
    }
  }
  // The user's numbered visits and pinned services have priority over
  // waymarks. Keep incidental stops and automatic labels clear of them.
  if (trails) {
    for (const tile of trails.tiles) {
      const unit = tile.size / maskSize
      for (const { x, y, width } of tile.marks)
        grid.block(tile.x + x * unit - 2, tile.y + y * unit - 2, width * unit + 4, unit + 4)
    }
  }
  const all = c.template === 'transit' || c.theme === 'transport'
  const extraGrid = new Layout(grid.frame)
  const used = new Set<string>()
  const density = c.selection?.density ?? 'auto'
  const separation = { minimal: 1.65, low: 1.3, auto: 1, high: 0.83, max: 0.67, custom: 1 }[density]
  const interests = new Set(c.selection?.profiles)
  const servicePriority = (it: Item) => {
    if (it.group === 'practical') {
      const sign = serviceGlyph(it)
      if (sign === 'wc') return 11
      if (sign === 'bench' && (interests.has('senior') || interests.has('accessible'))) return 10
      if (sign === 'play' && interests.has('family')) return 10
      if (sign === 'shelter' && interests.has('hiking')) return 10
      if ((sign === 'cafe' || sign === 'food') && interests.has('food')) return 10
      return sign === 'water' ? 9 : sign === 'medical' ? 8 : sign === 'bench' ? 6 : 5
    }
    return it.mode === 'metro' ? 7 : it.group === 'transit' || it.group === 'hiking' ? 4 : 2
  }
  const ordered = extras
    .filter((it) => !isServicePin(it))
    .map((it) => ({ it, priority: servicePriority(it) }))
    .sort((a, b) => b.priority - a.priority)
  for (const { it } of ordered) {
    const [x, y] = p.project(it.lon, it.lat)
    const metro = it.mode === 'metro',
      transport = it.group === 'transit',
      post = it.group === 'hiking',
      practical = it.group === 'practical'
    if (!all && transport && s.reg?.id === 'prague' && !metro) continue
    if (transport && used.has(it.name) && !all) continue
    const secondary = hiking && !all && transport && !metro
    const wc = it.type === 'toilets'
    const r = Math.max(
      practical ? 9 : 6,
      (wc ? 12 : practical ? 10 : metro ? 9.5 : post ? 7.5 : all ? 6.2 : secondary ? 7.8 : 8.5) * factor,
    )
    if (!visible(x, y, r + 2)) continue
    // Wider spacing at overview scales automatically thins clusters of
    // benches, shops and stops. A zoomed-in map can reveal individual objects.
    const baseGap = wc ? 30 : practical ? 38 : metro ? 24 : post ? 26 : all ? 14 : secondary ? 53 : 31
    const scaleGap = p.mpp * (it.type === 'bench' ? 6 : practical ? 3.6 : 1.7)
    const space = Math.max(2 * r + 4, Math.min(68, baseGap + scaleGap) * separation)
    if (
      !grid.fits(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4, false) ||
      !extraGrid.fits(x - space / 2, y - space / 2, space, space)
    )
      continue
    grid.block(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4)
    used.add(it.name)
    drawIcon(ctx, it, x, y, r, mono, secondary)
    hits.push({ x, y, w: 2 * r + 4, h: 2 * r + 4, item: it })
    if (!c.layers.includes('labels') || (!all && !post && p.mpp > 1.3) || (!all && transport)) continue
    if (!it.name || it.name.length >= 36 || (practical && !it.service?.name)) continue
    const fs = Math.max(10.3, 10.5 * factor)
    const w = textWidth(it.name, fs, 650) + 8
    const h = fs + 6
    if (grid.fits(x - w / 2, y + r + 3, w, h)) outlined(it.name, x, y + r + 3 + h / 2, fs, ink, 650)
  }
  const priority = (a: Label) =>
    a.layer === 'place'
      ? 0
      : a.layer === 'waterway'
        ? 1
        : a.layer === 'water_name'
          ? 4
          : ['motorway', 'primary', 'secondary', 'trunk', 'tertiary'].includes(a.cls)
            ? 2
            : 3
  const seen = new Set<string>()
  for (const l of labels.sort((a, b) => priority(a) - priority(b) || b.len - a.len)) {
    const name = c.lang === 'cs' ? l.cs : l.en
    if (!name || seen.has(name)) continue
    const area = l.layer === 'place',
      water = l.layer.startsWith('water')
    const x = l.px,
      y = l.py
    const size = Math.max(
      print ? 10.6 : 10,
      (area ? 14.1 : water ? 15.6 : priority(l) === 2 ? 10.9 : 10.1) * factor,
    )
    const space = area ? (hiking ? 1.8 : 2.65) : water ? 2 : 0.05
    const angle = l.angle
    const txt = area ? name.toUpperCase() : name
    const len = textWidth(txt, size, area ? 660 : water ? 600 : 510, space, water) + 5
    if (!area && (!water || l.len) && l.len < len * 1.04) continue
    const w = Math.abs(Math.cos(angle)) * len + Math.abs(Math.sin(angle)) * size + 6
    const h = Math.abs(Math.sin(angle)) * len + Math.abs(Math.cos(angle)) * size + 7
    if (
      x - w / 2 < p.pad ||
      x + w / 2 > p.width ||
      y - h / 2 < 0 ||
      y + h / 2 > p.height - p.bottom ||
      !grid.fits(x - w / 2, y - h / 2, w, h)
    )
      continue
    seen.add(name)
    ctx.globalAlpha = hiking ? 0.96 : area ? 0.81 : water ? 0.98 : 0.89
    outlined(
      txt,
      x,
      y,
      size,
      area ? streetText : water ? riverText : streetText,
      area ? 660 : water ? 600 : 510,
      angle,
      space,
      water,
    )
    ctx.globalAlpha = 1
  }
  if (c.layers.includes('labels')) labelContours?.(grid)
  const w = scaleWidth,
    x = scaleX,
    y = scaleY
  ctx.fillStyle = dark ? paper + 'dd' : '#ffffffdf'
  ctx.beginPath()
  ctx.roundRect(x - 9, y - 21, w + 18, 31, 6)
  ctx.fill()
  ctx.strokeStyle = ink
  ctx.lineWidth = 1.65
  ctx.beginPath()
  ctx.moveTo(x, y - 4)
  ctx.lineTo(x, y)
  ctx.lineTo(x + w, y)
  ctx.lineTo(x + w, y - 4)
  ctx.stroke()
  ctx.fillStyle = ink
  ctx.font = '650 10px "Inter Variable", sans-serif'
  ctx.fillText(metres < 1000 ? metres + ' m' : metres / 1000 + ' km', x + w / 2, y - 11)
  return hits
}

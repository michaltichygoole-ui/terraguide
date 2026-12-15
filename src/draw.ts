import type { Config, Item, Scene, Theme } from './data'
import { Grid, clamp, niceUnit, type Coord, type Projection } from './geo'
import type { Label } from './tile.worker'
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
    '#fff8e4',
    '#ddd6c2',
    '#d3e6ba',
    '#96c187',
    '#a1d6e8',
    '#fff',
    '#f9dc88',
    '#a9a383',
    '#303f28',
    '#59563f',
    '#20729e',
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
    '#bfc4c6',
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
type C = CanvasRenderingContext2D
export type Hit = { x: number; y: number; w: number; h: number; item: Item }
function drawBase(ctx: C, c: Config, s: Scene, p: Projection) {
  const [paper, building, grass, forest, water, street, main, edge] = palettes[c.theme]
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
    fill('sand', dark ? building : '#f6e1ab')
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
      line('boundary', '#988485', 1, [4, 4])
      line('path', street, Math.max(1.3, 1.7 * thin))
      line('cycle', street, 2 * thin)
      if (['nature', 'outdoor'].includes(c.theme)) line('path', '#966d50', 1, [2.3, 3.8])
    }
    line('lane', street, thin * 2.9)
    line('road', edge, thin * 6.4)
    line('arterial', edge, thin * 9.5)
    line('road', street, thin * 5.45)
    line('arterial', main, thin * 8.4)
    if (c.layers.includes('bike')) line('cycle', '#067f9d', 2.4, [4, 3])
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
function lines(ctx: C, c: Config, s: Scene, p: Projection) {
  const all = c.template === 'transit' || c.theme === 'transport'
  const routes = [
    ...(c.layers.includes('transit') ? s.transport?.features || [] : []),
    ...(c.layers.includes('hiking') ? s.hiking?.features || [] : []),
  ]
  const seen = new Set<string>()
  for (const { properties: r, geometry: g } of routes) {
    if (g.type !== 'LineString') continue
    const hiking = r.mode === 'hiking'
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
    ctx.strokeStyle = r.color || '#c34f43'
    ctx.lineWidth = w
    if (!hiking && !all) ctx.setLineDash([6, 4])
    ctx.stroke()
    ctx.setLineDash([])
    ctx.globalAlpha = 1
  }
  for (const segment of c.tracks) {
    strokePath(ctx, p, segment, 0)
    ctx.lineWidth = 6
    ctx.strokeStyle = 'white'
    ctx.stroke()
    ctx.lineWidth = 3.6
    ctx.strokeStyle = '#9358c5'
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
  ctx.fillStyle = 'white'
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
) {
  const ctx = canvas.getContext('2d')!,
    hits: Hit[] = []
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const [paper, , , , , , , , ink, streetText, riverText] = palettes[c.theme]
  const dark = c.theme === 'dark'
  const labels = drawBase(ctx, c, s, p)
  lines(ctx, c, s, p)
  const grid = new Grid()
  const halo = dark ? '#18242f' : '#fffefa'
  const mark = c.theme === 'mono' ? '#222' : c.accent
  const factor = (print ? 0.91 : p.width < 680 ? 0.84 : 1) * c.size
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
  const markers = list
    .map((item) => ({ item, pt: p.project(item.lon, item.lat) }))
    .filter(({ pt: [x, y] }) => visible(x, y))
  const radius = (list.length > 32 ? 9 : 12.4) * factor
  const circles = new Grid()
  const reserved = markers.map(({ pt: [x, y], item }) => {
    const active = item.id === selected
    const r = radius * (active ? 1.22 : 1)
    let a = x,
      b = y
    let ok = circles.fits(a - r, b - r, 2 * r, 2 * r)
    for (let i = 0; !ok && i < 32; i++) {
      const shift = 2.2 * r * (1 + Math.floor(i / 8))
      a = x + Math.cos((i * Math.PI) / 4) * shift
      b = y + Math.sin((i * Math.PI) / 4) * shift
      ok = visible(a, b, r) && circles.fits(a - r, b - r, 2 * r, 2 * r)
    }
    if (!ok) {
      a = x
      b = y
    }
    const moved = Math.abs(x - a) + Math.abs(y - b) > 2
    if (moved) {
      ctx.strokeStyle = ink
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(a, b)
      ctx.stroke()
    }
    grid.boxes.push([a - r - 2, b - r - 2, a + r + 2, b + r + 2])
    hits.push({ x: a, y: b, w: 2 * r + 7, h: 2 * r + 7, item })
    return { item, a, b, r, active }
  })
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
      !grid.fits(a - safe / 2, y, safe, h - r * 0.45 - 3)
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
  for (const { a, b, r, item, active } of reserved) {
    ctx.save()
    ctx.shadowColor = '#172b2e44'
    ctx.shadowBlur = 4 * dpr
    ctx.shadowOffsetY = 1.5 * dpr
    disc(ctx, a, b, r, active ? '#ce572d' : item.color || mark, String(item.number))
    ctx.restore()
    if (!c.layers.includes('labels')) continue
    const txt = item.name
    const fs = 13.7 * factor
    ctx.font = '720 ' + fs + 'px "Inter Variable",sans-serif'
    const w = ctx.measureText(txt).width + 8,
      h = fs + 6
    const [dx, dy] = c.offsets[item.id] || [0, 0]
    const choices =
      dx || dy
        ? [[a + dx, b + dy]]
        : [
            [a, b + r + h / 2 + 3],
            [a + r + w / 2 + 3, b],
            [a - r - w / 2 - 3, b],
            [a, b - r - h / 2 - 4],
            [a + w * 0.35, b + r + h / 2 + 3],
            [a - w * 0.35, b + r + h / 2 + 3],
          ]
    for (const [x, y] of choices) {
      if (
        x - w / 2 < p.pad ||
        x + w / 2 > p.width ||
        y - h / 2 < 0 ||
        y + h / 2 > p.height - p.bottom ||
        !grid.fits(x - w / 2, y - h / 2, w, h)
      )
        continue
      outlined(txt, x, y, fs, ink, 720)
      hits.push({ x, y, w, h, item })
      break
    }
  }
  const all = c.template === 'transit' || c.theme === 'transport'
  const extraGrid = new Grid(),
    used = new Set<string>()
  for (const it of extras.slice().sort((a, b) => Number(b.mode === 'metro') - Number(a.mode === 'metro'))) {
    const [x, y] = p.project(it.lon, it.lat)
    if (!visible(x, y, 10)) continue
    const metro = it.mode === 'metro',
      transport = it.group === 'transit',
      post = it.group === 'hiking'
    if (!all && transport && s.reg?.id === 'prague' && !metro) continue
    if (transport && used.has(it.name) && !all) continue
    const r = (metro ? 9.5 : post ? 5 : all ? 5.4 : 7) * factor,
      space = metro ? 24 : post ? 16 : all ? 11 : 35
    if (
      !grid.fits(x - r - 2, y - r - 2, 2 * r + 4, 2 * r + 4, false) ||
      !extraGrid.fits(x - space / 2, y - space / 2, space, space)
    )
      continue
    used.add(it.name)
    const color = post
      ? '#98581d'
      : transport
        ? it.color || '#3675ba'
        : it.group === 'food'
          ? '#cc6922'
          : it.group === 'hotel'
            ? '#8457b8'
            : '#26778c'
    disc(
      ctx,
      x,
      y,
      r,
      color,
      post
        ? '➜'
        : transport
          ? metro
            ? 'M'
            : all
              ? ''
              : 'T'
          : it.group === 'food'
            ? 'F'
            : it.group === 'hotel'
              ? 'H'
              : 'i',
    )
    hits.push({ x, y, w: 2 * r + 5, h: 2 * r + 5, item: it })
    if (grid.boxes.length > 420) continue
    grid.boxes.push([x - r - 2, y - r - 2, x + r + 2, y + r + 2])
    if (!c.layers.includes('labels') || (!all && !post && p.mpp > 1.3) || (!all && transport)) continue
    const w = it.name.length * 5.6 * factor + 6
    if (it.name.length < 29 && grid.fits(x - w / 2, y + r + 1, w, 14))
      outlined(it.name, x, y + r + 8, 10 * factor, ink, 650)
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
    const size = (area ? 14.1 : water ? 15.6 : priority(l) === 2 ? 10.9 : 10.1) * factor
    const space = area ? 2.65 : water ? 2 : 0.05
    const angle = l.angle
    const txt = area ? name.toUpperCase() : name
    const len = txt.length * (size * (area ? 0.7 : 0.55) + space) + 5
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
    ctx.globalAlpha = area ? 0.81 : water ? 0.98 : 0.89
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
  const metres = niceUnit(p.mpp),
    w = metres / p.mpp
  const x = p.pad + (print ? 15 : 24),
    y = p.height - p.bottom - (print ? 20 : p.width < 761 ? 79 : 25)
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

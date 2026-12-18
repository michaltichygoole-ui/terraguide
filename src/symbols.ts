import type { Item } from './data'
import { toiletInfo, waterStatus } from './services'

// A common 20-unit square with a white keyline. The glyphs are drawn as
// strokes so that their silhouettes work on a monochrome print as well.
const signs = {
  wc: 'M-7 -3L-5.8 3L-4.1 -.7L-2.6 3L-1.3 -3 M6.5 -2Q1 -5 1 0Q1 5 6.5 2',
  bench: 'M-6 -4H6V-1H-6Z M-7 2H7 M-5 2V5 M5 2V5 M-4 -1V2 M4 -1V2',
  shelter: 'M-7 0L0 -6L7 0 M-5 -1V5 M5 -1V5 M-5 3H5',
  picnic: 'M-4 -4H4 M-2 -4L3 5 M2 -4L-3 5 M-7 1H7',
  water: 'M0 -7C-2 -4 -5 0 -5 2A5 5 0 1 0 5 2C5 0 2 -4 0 -7Z',
  excluded: 'M-6 6L6 -6',
  bus: 'M-5 -4Q-5 -6 -3 -6H3Q5 -6 5 -4V4H-5Z M-5 0H5 M-3 4V6 M3 4V6 M-3 2H-2.9 M3 2H2.9',
  metro: 'M-5 4V-4L0 2L5 -4V4',
  guide: 'M0 -6V7 M-6 -4H4L6 -2L4 0H-6Z M0 3H-4L-6 5',
  food: 'M-5 -6V-1Q-5 1 -3 1Q-1 1 -1 -1V-6 M-3 -6V6 M5 6V-6Q2 -4 2 1H5',
  cafe: 'M-6 -3H3V1Q3 4 -1.5 4Q-6 4 -6 1Z M3 -2C8 -3 8 2 3 2 M-6 6H5 M-2 -6V-5',
  bed: 'M-6 -5V5 M6 1V5 M-6 2H6 M-3 -2V-1 M0 2V-2H4Q6 -2 6 1',
  medical: 'M-2 -6H2V-2H6V2H2V6H-2V2H-6V-2H-2Z',
  access: 'M-2 -6H-1.9 M-2 -3L-1 1H3L5 5L7 4 M-1 -2H3 M-4 0A4 4 0 1 0 2 5',
  cart: 'M-7 -5H-5L-3 2H4L6 -3H-4 M-2 5H-1.9 M3 5H3.1',
  money: 'M4 -4C-3 -8 -7 -1 0 0C7 1 4 7 -4 4 M0 -6V6',
  bin: 'M-6 -4H6 M-2 -6H2 M-4 -4L-3 6H3L4 -4 M0 -1V3',
  view: 'M-7 4L-2 -5L1 0L4 -3L7 4Z',
  bike: 'M-2 3A2.5 2.5 0 1 1 -7 3A2.5 2.5 0 1 1 -2 3 M7 3A2.5 2.5 0 1 1 2 3A2.5 2.5 0 1 1 7 3 M-4 3L-2 -2H3L0 3L-2 -2 M5 3L2 -5H0',
  parking: 'M-3 6V-5H1A3.5 3.5 0 1 1 1 2H-3',
  info: 'M0 -5V-4 M-2 -1H0V5 M-2 5H2',
  alert: 'M0 -5V1 M0 4V4.1',
  unknown: 'M-3 -3C-3 -7 4 -7 3 -3Q3 -1 0 0V1 M0 4V4.1',
  charge: 'M1 -7L-5 1H0L-1 7L5 -1H0Z',
  lift: 'M-4 -4V5 M-6 -2L-4 -5L-1 -2 M4 -5V4 M2 2L4 5L6 2',
  stairs: 'M-7 5H-3V1H1V-3H5V-6',
  crossing: 'M-5 -5L-7 5 M-2 -5L-3 5 M2 -5L3 5 M5 -5L7 5',
  play: 'M-7 5L-4 -5H4L7 5 M-2 -4V3H2V-4',
  letter: 'M-6 -4H6V4H-6Z M-6 -4L0 1L6 -4',
  library: 'M0 -3Q-3 -5 -6 -4V4Q-3 3 0 5Q3 3 6 4V-4Q3 -5 0 -3V5',
  bag: 'M-5 -3H5V5H-5Z M-2 -3V-6H2V-3 M-2 0V2 M2 0V2',
  coast: 'M-6 -1Q-6 -5 0 -5Q6 -5 6 -1H-6 M0 -5V5 M-6 5Q-4 3 0 5Q4 7 6 5',
  shower: 'M-5 5V-2Q-4 -7 0 -5L2 -3 M-1 -1L4 -5 M2 2L3 3 M5 0L6 1',
}
type Glyph = keyof typeof signs
const paths = new Map<Glyph, Path2D>()
const days = ['#b83044', '#1d5baa', '#8e4393', '#087763', '#aa4b15', '#413999', '#8d5a07']
export const dayColor = (day: number) => days[(day - 1) % days.length]
const kinds: Record<string, Glyph> = {
  stop: 'bus',
  charging_station: 'charge',
  steps: 'stairs',
  crossing: 'crossing',
  playground: 'play',
  library: 'library',
  post_office: 'letter',
  luggage_locker: 'bag',
  shower: 'shower',
  bathing_place: 'coast',
  beach: 'coast',
  toilets: 'wc',
  bench: 'bench',
  rest: 'bench',
  shelter: 'shelter',
  picnic_site: 'picnic',
  picnic_table: 'picnic',
  guidepost: 'guide',
  drinking_water: 'water',
  water_tap: 'water',
  spring: 'water',
  fountain: 'water',
  hospital: 'medical',
  clinic: 'medical',
  pharmacy: 'medical',
  doctors: 'medical',
  elevator: 'lift',
  atm: 'money',
  bank: 'money',
  bureau_de_change: 'money',
  supermarket: 'cart',
  convenience: 'cart',
  bakery: 'cart',
  grocery: 'cart',
  restaurant: 'food',
  cafe: 'cafe',
  waste_basket: 'bin',
  parking: 'parking',
  bicycle_parking: 'bike',
  bicycle_rental: 'bike',
  viewpoint: 'view',
}
export function serviceGlyph(item: Item): Glyph {
  if (item.group === 'transit') return item.mode === 'metro' ? 'metro' : 'bus'
  if (item.group === 'hiking') return 'guide'
  if (item.group === 'hotel') return 'bed'
  if (item.group === 'food') return item.type === 'cafe' ? 'cafe' : 'food'
  return Object.hasOwn(kinds, item.type) ? kinds[item.type] : 'info'
}
const colors: Partial<Record<Glyph, string>> = {
  wc: '#6f46af',
  water: '#0873a5',
  bench: '#976329',
  shelter: '#417950',
  picnic: '#417950',
  metro: '#2866a5',
  bus: '#2866a5',
  guide: '#98581d',
  food: '#b65b16',
  cafe: '#b65b16',
  bed: '#7150a2',
  medical: '#aa3046',
  access: '#284c99',
  money: '#1e6859',
  bike: '#236e81',
}
export function serviceColor(item: Item) {
  const sign = serviceGlyph(item)
  return (item.group === 'transit' && item.color) || colors[sign] || '#236779'
}
// Pick the higher WCAG contrast against an imported hex fill, including
// unusually light transit colors and user-selected marker colors.
export function glyphInk(fill: string) {
  if (!/^#[a-f0-9]{6}$/i.test(fill)) return '#fff'
  const [r, g, b] = [1, 3, 5].map((i) => {
    const n = parseInt(fill.slice(i, i + 2), 16) / 255
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722 > 0.179 ? '#000' : '#fff'
}
export function drawIcon(
  ctx: CanvasRenderingContext2D,
  item: Item,
  x: number,
  y: number,
  r: number,
  mono = false,
  secondary = false,
) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r / 10, r / 10)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const color = mono ? '#202020' : secondary ? '#39698b' : serviceColor(item)
  ctx.fillStyle = secondary ? '#ffffff' : color
  ctx.strokeStyle = secondary ? color : '#fff'
  ctx.lineWidth = secondary ? 1.3 : 1.65
  ctx.beginPath()
  const sign = serviceGlyph(item)
  if (item.group === 'practical' || sign === 'wc') ctx.roundRect(-10, -10, 20, 20, 4)
  else ctx.arc(0, 0, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  if (item.group === 'transit' && !secondary) ctx.strokeStyle = glyphInk(color)
  function glyph(name: Glyph, width = 1.75) {
    if (!paths.has(name)) paths.set(name, new Path2D(signs[name]))
    ctx.lineWidth = width
    ctx.stroke(paths.get(name)!)
  }
  if (sign === 'water') {
    const status = item.service ? waterStatus(item.service) : 'unknown'
    if (status === 'yes' || status === 'no') {
      glyph('water')
      if (status === 'no') glyph('excluded', 2.4)
    } else {
      ctx.translate(-3.7, 0)
      ctx.scale(0.7, 0.7)
      glyph('water', 2.2)
      ctx.translate(11, 0)
      glyph(status === 'conditional' ? 'alert' : 'unknown', 2.5)
    }
  } else if (sign === 'wc' && item.service && toiletInfo(item.service).wheelchair === 'yes') {
    ctx.translate(0, -4.5)
    ctx.scale(0.78, 0.78)
    glyph('wc', 1.9)
    ctx.translate(0, 10.1)
    ctx.scale(0.9, 0.9)
    glyph('access', 2)
  } else glyph(sign)
  ctx.restore()
}

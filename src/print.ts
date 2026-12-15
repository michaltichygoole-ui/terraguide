/** Browser print composition. Layout uses millimetres, independent of screen zoom
 * and device pixel ratio. A shared display list drives both PDF and bitmap output. */
import QRCode from 'qrcode'
import regular from '@fontsource/inter/files/inter-latin-400-normal.woff?url'
import regularExt from '@fontsource/inter/files/inter-latin-ext-400-normal.woff?url'
import bold from '@fontsource/inter/files/inter-latin-700-normal.woff?url'
import boldExt from '@fontsource/inter/files/inter-latin-ext-700-normal.woff?url'
import type { PDFPage, PDFFont } from 'pdf-lib'

const PAPER = {
  A5: [148, 210],
  A4: [210, 297],
  A3: [297, 420],
  A2: [420, 594],
  A1: [594, 841],
  A0: [841, 1189],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
} as const

type IconPainter = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => void
export type Program = {
  day: number
  heading: string
  color: string
  summary: string
  stops: { number: number; name: string; time: string; duration: number }[]
  notes: string[]
  services: string[]
}

export interface PrintOptions {
  title: string
  subtitle: string
  lang: 'cs' | 'en'
  paper?: keyof typeof PAPER | [number, number]
  landscape?: boolean
  dpi?: number
  margin?: number
  url?: string
  legend?: boolean
  detail?: boolean
  attribution: string
  updated?: string
  programs?: Program[]
  places: {
    name: string
    description: string
    lat: number
    lon: number
    url?: string
    transit?: string
    source?: string
    date?: string
    number?: number
    context?: string
    nearby?: string
    note?: string
    altName?: string
  }[]
  key?: {
    label: string
    color: string
    symbol?: 'line' | 'point'
    icon?: IconPainter
    visible?: () => boolean
  }[]
  notes?: { title: string; text: string }[]
  /** Draw edge-to-edge cartography, including the scale bar. The detail map
   * uses the same place indices, with a tighter extent chosen by the caller. */
  drawMap: (
    canvas: HTMLCanvasElement,
    pxPerMm: number,
    detail?: boolean,
    day?: number,
    insetMm?: [number, number],
  ) => void | Promise<void>
  signal?: AbortSignal
  progress?: (page: number, total: number) => void
}

type SizeOptions = Pick<PrintOptions, 'paper' | 'landscape' | 'dpi' | 'lang'>
const pt = 72 / 25.4
const ink = '#192f33',
  green = '#116552',
  soft = '#496467',
  rule = '#cedbd7',
  white = '#ffffff'

export function paperSize(o: SizeOptions): [number, number] {
  const size = Array.isArray(o.paper) ? o.paper : PAPER[o.paper ?? 'A4']
  if (!size || size.length !== 2 || size.some((v) => !Number.isFinite(v) || v < 148 || v > 1200)) {
    throw new Error(
      o.lang === 'cs' ? 'Každá strana musí mít 148 až 1200 mm.' : 'Each side must be 148 to 1200 mm.',
    )
  }
  const short = Math.min(...size),
    long = Math.max(...size)
  return o.landscape ? [long, short] : [short, long]
}

/** Keep peak memory bounded on phones. Never decrease the requested DPI silently. */
export function printPixels(o: SizeOptions): [number, number] {
  const [w, h] = paperSize(o),
    dpi = o.dpi ?? 300
  const x = Math.round((w * dpi) / 25.4),
    y = Math.round((h * dpi) / 25.4)
  if (!Number.isFinite(dpi) || dpi < 72 || dpi > 600 || x * y > 42_000_000 || Math.max(x, y) > 16000) {
    throw new Error(
      o.lang === 'cs'
        ? 'Zvolte menší papír nebo nižší rozlišení. Pro formát A0 použijte 150 DPI.'
        : 'Choose smaller paper or a lower resolution. Use 150 DPI for A0.',
    )
  }
  return [x, y]
}

export function printLink(value?: string): string | undefined {
  if (!value || value.length > 4096) return
  try {
    const url = new URL(value)
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href
  } catch {
    /* No link for invalid or relative URLs. */
  }
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = Math.ceil(w)
  c.height = Math.ceil(h)
  return c
}

function context(c: HTMLCanvasElement) {
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D')
  return ctx
}

let assets: Promise<{ logo: HTMLCanvasElement; fonts: ArrayBuffer[] }> | undefined

function loadAssets() {
  assets ??= (async () => {
    const image = new Image()
    image.src = `${import.meta.env.BASE_URL}logo.svg`
    const fonts = await Promise.all(
      [regular, regularExt, bold, boldExt].map(async (url, i) => {
        const response = await fetch(url)
        if (!response.ok) throw new Error('Inter')
        const data = await response.arrayBuffer()
        const face = new FontFace('TerraPrint', data, { weight: i < 2 ? '400' : '700' })
        document.fonts.add(await face.load())
        return data
      }),
    )
    await image.decode()
    const logo = canvas(220, 220)
    context(logo).drawImage(image, 0, 0, 220, 220)
    return { logo, fonts }
  })().catch((error) => {
    assets = undefined
    throw error
  })
  return assets
}

type TextOp = {
  type: 'text'
  x: number
  y: number
  text: string
  size: number
  bold: boolean
  color: string
  width: number
}
type Op =
  | TextOp
  | {
      type: 'rect' | 'logo' | 'map' | 'link'
      x: number
      y: number
      w: number
      h: number
      color?: string
      detail?: boolean
      day?: number
      url?: string
    }
  | { type: 'icon'; x: number; y: number; r: number; paint: IconPainter }
  | { type: 'key'; build: () => Page }
  | { type: 'dot'; x: number; y: number; r: number; color: string }
  | { type: 'triangle'; x: number; y: number; dx: number; color: string }

type Page = Op[]
type Block = { h: number; draw: (page: Page, x: number, y: number) => void }

// The renderer knows which symbols survived collision checks only after it drew
// the overview. Reserve room for the key, then emit the symbols actually used.
function* painted(ops: Page): Generator<Exclude<Op, { type: 'key' }>> {
  for (const op of ops) {
    if (op.type === 'key') yield* painted(op.build())
    else yield op
  }
}

function font(size: number, strong: boolean) {
  return `${strong ? 700 : 400} ${size}px TerraPrint, sans-serif`
}

function rect(page: Page, x: number, y: number, w: number, h: number, color = rule) {
  page.push({ type: 'rect', x, y, w, h, color })
}

/** Find balanced column breaks while keeping each attraction together. */
function columns(blocks: Block[], available: number, count: number) {
  function pack(height: number) {
    const result: Block[][] = []
    let used = 0
    for (const block of blocks) {
      if (!result.length || used + block.h > height) {
        result.push([])
        used = 0
      }
      result[result.length - 1].push(block)
      used += block.h
    }
    return result
  }
  const maxColumns = Math.ceil(pack(available).length / count) * count
  let low = Math.max(0, ...blocks.map((item) => item.h)),
    high = available
  while (high - low > 0.1) {
    const mid = (high + low) / 2
    if (pack(mid).length <= maxColumns) high = mid
    else low = mid
  }
  return pack(high)
}

class Composer {
  readonly o: PrintOptions
  readonly unit: number
  readonly width: number
  readonly height: number
  readonly margin: number
  readonly w: number
  readonly bottom: number
  readonly credits: string[]
  readonly pages: Page[] = []
  insetMm?: [number, number]
  private readonly measure = context(canvas(1, 1))

  constructor(o: PrintOptions) {
    this.o = o
    const [w, h] = paperSize(o)
    // Scale typography gently for poster sizes. All internal dimensions below
    // are logical mm on an A4 sheet, converted to physical mm at paint time.
    this.unit = Math.max(0.84, Math.min(2.1, Math.min(w, h) / 210))
    this.width = w / this.unit
    this.height = h / this.unit
    this.margin = o.margin === undefined ? 9 : o.margin / this.unit
    if (!Number.isFinite(this.margin) || this.margin < 4 / this.unit || this.margin > 25 / this.unit) {
      throw new Error(this.t('Okraj musí mít 4 až 25 mm.', 'Margin must be 4 to 25 mm.'))
    }
    this.w = this.width - 2 * this.margin
    this.credits = this.wrap(o.attribution, this.w - 24, 2.85)
    this.bottom = this.height - this.margin - 11.5 - this.credits.length * 3.8
  }

  private t(cs: string, en: string) {
    return this.o.lang === 'cs' ? cs : en
  }

  private len(value: string, size: number, strong = false) {
    this.measure.font = font(100, strong)
    this.measure.fontKerning = 'none'
    return (this.measure.measureText(value).width * size) / 100
  }

  private wrap(text: string, width: number, size: number, strong = false) {
    const lines: string[] = []
    let line = ''
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (this.len(next, size, strong) <= width) {
        line = next
        continue
      }
      if (line) lines.push(line)
      line = ''
      for (const letter of word) {
        if (line && this.len(line + letter, size, strong) > width) {
          lines.push(line)
          line = ''
        }
        line += letter
      }
    }
    if (line) lines.push(line)
    return lines
  }

  private text(
    p: Page,
    value: string,
    x: number,
    y: number,
    size: number,
    strong = false,
    color = ink,
    max = Infinity,
    align: 'left' | 'right' | 'center' = 'left',
    url?: string,
  ) {
    let text = value
      .normalize('NFC')
      // oxlint-disable-next-line no-control-regex -- Remove control characters from text for PDF.
      .replace(/[\u0000-\u001f]/g, ' ')
      .trim()
    if (!text) return
    const minSize = Math.min(size, 2.85)
    const actual = Math.max(minSize, Math.min(size, (size * max) / this.len(text, size, strong)))
    if (this.len(text, actual, strong) > max + 0.01) {
      const letters = Array.from(text)
      let low = 0,
        high = letters.length
      while (high > low + 1) {
        const mid = Math.floor((high + low) / 2)
        if (this.len(letters.slice(0, mid).join('') + '…', actual, strong) <= max) low = mid
        else high = mid
      }
      text = letters.slice(0, low).join('') + '…'
    }
    const width = this.len(text, actual, strong)
    x -= align === 'center' ? width / 2 : align === 'right' ? width : 0
    p.push({ type: 'text', text, x, y, size: actual, bold: strong, color, width })
    if (url) p.push({ type: 'link', url, x, y: y - actual, w: width, h: actual * 1.3 })
  }

  private number(p: Page, n: number, x: number, y: number, r: number, color = green) {
    p.push({ type: 'dot', x, y, r, color })
    const label = String(n)
    const size = r * Math.min(1.07, 1.7 / this.len(label, 1, true))
    this.text(p, label, x, y + size * 0.36, size, true, white, Infinity, 'center')
  }

  private qr(p: Page, x: number, y: number, url: string) {
    const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' })
    const step = 22 / modules.size
    for (let row = 0; row < modules.size; row++) {
      let col = 0
      while (col < modules.size) {
        if (!modules.get(row, col)) {
          col++
          continue
        }
        const start = col
        while (col < modules.size && modules.get(row, col)) col++
        rect(p, x + start * step, y + row * step, (col - start) * step + 0.025, step + 0.025, ink)
      }
    }
    p.push({ type: 'link', x, y, w: 22, h: 22, url })
  }

  private header(section: string, sub: string, map = true) {
    const p: Page = []
    this.pages.push(p)
    const m = this.margin,
      right = m + this.w
    const link = map && this.pages.length === 1 ? printLink(this.o.url) : undefined
    const qr = link && link.length <= 900
    const available = this.w - (map ? (qr ? 47 : 19) : 0)
    p.push({ type: 'logo', x: m, y: m, w: 6.4, h: 6.4 })
    this.text(p, 'TerraGuide', m + 8, m + 4.8, 4.1, true, green)
    rect(p, m + 34, m + 0.9, 0.3, 4.7)
    this.text(p, section.toUpperCase(), m + 38, m + 4.4, 3.05, true, soft, available - 38)
    this.text(p, this.o.title, m, m + 18.6, 11.4, true, ink, available)
    this.text(p, sub, m, m + 25.2, 3.65, false, soft, available)
    if (map) {
      if (qr) this.qr(p, right - 22, m + 1.4, link)
      const x = right - (qr ? 35 : 5)
      this.text(p, 'N', x, m + 7.3, 3.35, true, green, 7, 'center')
      p.push({ type: 'triangle', x, y: m + 8.7, dx: -4, color: ink })
      p.push({ type: 'triangle', x, y: m + 8.7, dx: 4, color: '#58af93' })
    }
    return p
  }

  private footer(p: Page, n: number) {
    const x = this.margin,
      y = this.bottom + 3.5
    rect(p, x, y, this.w, 0.32)
    this.credits.forEach((s, i) => this.text(p, s, x, y + 4.9 + i * 3.8, 2.85, false, ink))
    const created = new Date().toLocaleDateString(this.t('cs-CZ', 'en-GB'))
    const updated = this.o.updated ? `    /    Data ${this.o.updated}` : ''
    this.text(
      p,
      this.t('Vytvořeno ', 'Created ') + created + updated,
      x,
      y + 5.2 + this.credits.length * 3.8,
      2.8,
      false,
      soft,
      this.w - 24,
    )
    if (this.pages.length > 1) {
      const page = String(n + 1).padStart(2, '0')
      const total = String(this.pages.length).padStart(2, '0')
      this.text(p, page + '  /  ' + total, x + this.w, y + 7, 3.6, true, green, 22, 'right')
    }
  }

  private key(p: Page, x: number, y: number, width: number, draw: boolean) {
    let left = x
    for (const item of this.o.key ?? []) {
      if (draw && item.visible && !item.visible()) continue
      const w = Math.min(width, 14 + this.len(item.label, 3))
      if (left + w > x + width) {
        y += 6.5
        left = x
      }
      if (draw) {
        const color = /^#[a-f0-9]{6}$/i.test(item.color) ? item.color : green
        if (item.icon) p.push({ type: 'icon', x: left + 3, y: y - 1, r: 2.6, paint: item.icon })
        else if (item.symbol === 'point') p.push({ type: 'dot', x: left + 3, y: y - 1, r: 1.55, color })
        else rect(p, left, y - 1.55, 6, 1.1, color)
        this.text(p, item.label, left + 8, y, 3, false, soft, w - 12)
      }
      left += w
    }
    return y
  }

  private overflowIndex() {
    const top = this.margin + 30
    const height = this.bottom - top
    const count = Math.max(1, Math.floor((this.w + 8) / 82))
    const pitch = (this.w + 8) / count
    const entries = this.o.places.map((s, i): Block => {
      const lines = this.wrap(s.name, pitch - 19, 3.8)
      const h = Math.max(10, lines.length * 5 + 4)
      if (h > height) throw Error(this.t('Název místa je příliš dlouhý.', 'Place name exceeds the page.'))
      return {
        h,
        draw: (p, x, y) => {
          rect(p, x, y, pitch - 8, 0.25)
          this.number(p, s.number ?? i + 1, x + 3.3, y + 5.2, 3.2)
          lines.forEach((line, n) =>
            this.text(
              p,
              line,
              x + 10,
              y + 6.5 + n * 5,
              3.8,
              false,
              ink,
              pitch - 19,
              'left',
              printLink(s.url),
            ),
          )
        },
      }
    })
    const cols = columns(entries, height, count)
    for (let i = 0; i < cols.length; i += count) {
      const p = this.header(this.t('Místa na mapě', 'Map index'), this.o.subtitle, false)
      cols.slice(i, i + count).forEach((col, j) => {
        let y = top
        for (const block of col) {
          block.draw(p, this.margin + pitch * j, y)
          y += block.h
        }
      })
    }
  }

  private overview(guide: boolean, paginate: boolean) {
    const o = this.o
    const p = this.header(
      guide ? this.t('Průvodce', 'Travel guide') : this.t('Turistická mapa', 'Visitor map'),
      o.subtitle,
    )
    const x = this.margin,
      y = x + 30
    let w = this.w,
      h = this.bottom - y
    if (o.legend !== false) {
      if (o.key?.length) {
        const keyH = this.key(p, x, 0, w, false) + 8
        const keyW = w
        p.push({
          type: 'key',
          build: () => {
            const out: Page = []
            this.key(out, x, this.bottom - keyH + 5.8, keyW, true)
            return out
          },
        })
        h -= keyH
      }
      if (o.places.length) {
        const count = o.places.length
        const sideCols = Math.ceil(count / Math.max(1, Math.floor((h - 11) / 8.25)))
        const side = w > h * 1.37 && sideCols * 58 <= w * 0.52
        const space = side ? Math.max(sideCols * 58, Math.min(88, w * 0.27)) : w
        const cols = side
          ? sideCols
          : Math.max(1, Math.min(count, Math.floor(space / (count > 30 ? 42 : 57))))
        const rows = Math.ceil(count / cols)
        const cw = (space + 4) / cols,
          textWidth = cw - 11.5
        const pitch = side
          ? Math.min(10, (h - 11) / rows)
          : Math.max(5.5, Math.min(7.5, (h * 0.52 - 12) / rows))
        const heights = Array<number>(rows).fill(pitch)
        const index = o.places.map((s, i) => {
          const lines = this.len(s.name, 2.88) <= textWidth ? [s.name] : this.wrap(s.name, textWidth, 2.88)
          if (lines.length > 1) heights[i % rows] = Math.max(heights[i % rows], 8.25)
          return { lines, url: printLink(s.url) }
        })
        const offsets = [0]
        for (const height of heights) offsets.push(offsets[offsets.length - 1] + height)
        const legendH = 10 + offsets[rows]
        if (
          index.some((s) => s.lines.length > 2) ||
          (side ? legendH > h : h - legendH < Math.min(58, h * 0.5))
        ) {
          if (!paginate)
            throw new Error(
              this.t(
                'Seznam míst se nevejde na jeden obrázek. Zvolte PDF, vypněte legendu nebo snižte počet míst.',
                'The index needs more than one sheet. Choose PDF, hide the key or select fewer places.',
              ),
            )
          this.text(
            p,
            guide
              ? this.t('Čísla míst najdete v katalogu průvodce.', 'See the guide for the numbered index.')
              : this.t('Seznam míst pokračuje na další straně.', 'See the next page for the numbered index.'),
            x,
            y + h - 1.2,
            3.3,
            true,
            green,
            w,
          )
          h -= 8
          if (!guide) this.overflowIndex()
        } else {
          if (side) w -= space + 6
          else h -= legendH
          const lx = side ? x + w + 6 : x,
            ly = side ? y + 3 : y + h + 7
          this.text(p, this.t('MÍSTA NA MAPĚ', 'MAP INDEX'), lx, ly, 3.2, true, green)
          rect(p, lx + 33, ly - 1.15, space - 33, 0.3)
          index.forEach(({ lines, url }, i) => {
            const row = i % rows
            const cx = lx + Math.floor(i / rows) * cw,
              cy = ly + 1.3 + offsets[row] + heights[row] / 2
            this.number(p, o.places[i].number ?? i + 1, cx + 2.7, cy, Math.min(2.7, pitch * 0.43))
            if (lines.length === 1)
              this.text(p, lines[0], cx + 7.3, cy + 1.15, 3.3, false, ink, textWidth, 'left', url)
            else {
              this.text(p, lines[0], cx + 7.3, cy - 0.77, 2.88, false, ink, textWidth, 'left', url)
              this.text(
                p,
                lines.slice(1).join(' '),
                cx + 7.3,
                cy + 2.73,
                2.88,
                false,
                ink,
                textWidth,
                'left',
                url,
              )
            }
          })
        }
      }
    }
    if (w < 45 || h < 40)
      throw new Error(
        this.t('Zvolte větší papír nebo menší okraje.', 'Select larger paper or narrower margins.'),
      )
    p.unshift({ type: 'map', x, y, w, h })
  }

  private article(s: PrintOptions['places'][number], i: number, width: number): Block {
    const title = this.wrap(s.name, width - 11, 4.55, true)
    const alias = this.wrap(s.altName ?? '', width - 11, 3.2)
    const body = this.wrap(s.description, width, 3.43)
    const note = this.wrap(
      s.note ? this.t('Moje poznámka  /  ', 'My note  /  ') + s.note : '',
      width - 3,
      3.35,
    )
    const context = this.wrap(s.context ?? '', width, 3.12)
    const transit = [s.transit, s.nearby].flatMap((line) => this.wrap(line ?? '', width - 2.5, 3.04))
    const link = printLink(s.url)
    const origin = s.source || (link ? new URL(link).hostname : '')
    const item = link?.match(/^https:\/\/www\.wikidata\.org\/wiki\/(Q\d+)$/)?.[1]
    const source = [origin, item, s.date].filter(Boolean).join('  ·  ')
    const h =
      13.5 +
      title.length * 5.6 +
      alias.length * 4.3 +
      body.length * 4.55 +
      note.length * 4.8 +
      context.length * 4.3 +
      (transit.length ? transit.length * 4.1 + 2 : 0) +
      (source ? 3.9 : 0)
    return {
      h,
      draw: (p, x, y) => {
        rect(p, x, y, width, 0.28)
        this.number(p, s.number ?? i + 1, x + 3.8, y + 7.2, 3.8)
        y += 7.1
        for (const name of title) {
          this.text(p, name, x + 10, y, 4.55, true)
          y += 5.6
        }
        for (const line of alias) {
          this.text(p, line, x + 10, y - 1.1, 3.2, false, ink)
          y += 4.3
        }
        this.text(p, `${s.lat.toFixed(5)}°   ${s.lon.toFixed(5)}°`, x + 10, y - 1.1, 2.95, false, soft)
        y += 4.5
        for (const line of body) {
          this.text(p, line, x, y, 3.43)
          y += 4.55
        }
        for (const line of context) {
          this.text(p, line, x, y, 3.12, false, soft)
          y += 4.3
        }
        for (const line of note) {
          rect(p, x, y - 3.4, width, 4.8, '#fff3da')
          this.text(p, line, x + 1.5, y, 3.35, false, '#6d460e')
          y += 4.8
        }
        if (transit.length) {
          y += 1
          rect(p, x, y - 2.7, 0.65, 4.1 * transit.length - 0.5, '#35a584')
          for (const line of transit) {
            this.text(p, line, x + 2.5, y, 3.04, false, green)
            y += 4.1
          }
          y += 1
        }
        if (source)
          this.text(
            p,
            this.t('Zdroj  /  ', 'Source  /  ') + source,
            x,
            y,
            2.85,
            false,
            soft,
            width,
            'left',
            link,
          )
      },
    }
  }

  private program(day: Program) {
    const top = this.margin + 30,
      available = this.bottom - top
    const side = this.w > available * 1.4 && this.w > 222
    const width = side ? Math.max(104, this.w * 0.45) : this.w
    const mapW = side ? this.w - width - 8 : this.w
    const blocks: Block[] = day.stops.map((stop) => {
      const lines = this.wrap(stop.name, width - 58, 3.8, true)
      const h = Math.max(10.3, 5 + lines.length * 5)
      return {
        h,
        draw: (p, x, y) => {
          rect(p, x, y, width, 0.25)
          this.text(p, stop.time, x + 0.5, y + 6.7, 3.9, true, green, 22)
          this.number(p, stop.number, x + 26.5, y + 5.2, 3.15, day.color)
          lines.forEach((s, i) => this.text(p, s, x + 33, y + 6.7 + 5 * i, 3.8, true))
          this.text(p, stop.duration + ' min', x + width - 1, y + 6.5, 3.5, false, soft, 23, 'right')
        },
      }
    })
    for (const note of day.notes) {
      const lines = this.wrap(note, width - 5, 3.25)
      blocks.push({
        h: lines.length * 4.5 + 3.5,
        draw: (p, x, y) => {
          rect(p, x, y + 2, 0.8, lines.length * 4.5, day.color)
          lines.forEach((line, i) => this.text(p, line, x + 4, y + 5.5 + i * 4.5, 3.25, false, soft))
        },
      })
    }
    // Keep service references compact below the timed stops. A pair of
    // columns avoids carrying one or two short lines onto a fresh A4 page.
    const across = width >= 176 ? 2 : 1
    const column = width / across
    for (let i = 0; i < day.services.length; i += across) {
      const rows = day.services.slice(i, i + across).map((line) => this.wrap(line, column - 6, 3.13))
      const h = Math.max(...rows.map((lines) => lines.length)) * 4.1 + 2.8
      blocks.push({
        h,
        draw: (p, x, y) => {
          rows.forEach((lines, j) => {
            lines.forEach((line, k) => this.text(p, line, x + j * column + 4, y + 4.2 + k * 4.1, 3.13))
          })
        },
      })
    }
    const required = blocks.reduce((sum, block) => sum + block.h, 0)
    if (blocks.some((b) => b.h > available - 9))
      throw Error(
        this.t('Zvolte větší formát pro denní program.', 'Choose larger paper for the daily schedule.'),
      )
    let p = this.header(day.heading, day.summary, day.stops.length > 0)
    const showMap = day.stops.length > 0
    const mapH = !showMap
      ? 0
      : side
        ? available
        : Math.max(Math.min(mapW * 0.4, available * 0.48), Math.min(available - required - 14, mapW * 1.15))
    if (showMap) p.push({ type: 'map', day: day.day, x: this.margin, y: top, w: mapW, h: mapH })
    let x = this.margin + (side && showMap ? mapW + 8 : 0)
    let y = top + (side || !showMap ? 0 : mapH + 5)
    const scheduleTitle = () => {
      rect(p, x, y + 0.5, 7, 1.6, day.color)
      this.text(
        p,
        this.t('ODHADOVANÝ PROGRAM', 'ESTIMATED SCHEDULE'),
        x + 10,
        y + 2.6,
        3.15,
        true,
        green,
        width - 10,
      )
      y += 7
    }
    if (blocks.length) {
      if (y + blocks[0].h + 7 <= this.bottom) scheduleTitle()
      else y = this.bottom
    }
    for (const block of blocks) {
      if (y + block.h > this.bottom) {
        p = this.header(day.heading, day.summary, false)
        y = top
        x = this.margin
        scheduleTitle()
      }
      block.draw(p, x, y)
      y += block.h
    }
  }

  private detailPage(height: number) {
    const p = this.header(this.t('Detail mapy', 'Map detail'), this.o.subtitle)
    p.push({ type: 'map', detail: true, x: this.margin, y: this.margin + 30, w: this.w, h: height })
    this.insetMm = [this.w * this.unit, height * this.unit]
    return p
  }

  private guide() {
    const m = this.margin,
      top = m + 30,
      available = this.bottom - top
    const cols = Math.max(1, Math.floor((this.w + 9) / 84))
    const width = (this.w - 9 * (cols - 1)) / cols
    const notes: Block[] = (this.o.notes ?? []).map(({ title, text }) => {
      const body = this.wrap(text, width, 3.5)
      return {
        h: 13 + 4.9 * body.length,
        draw: (p, x, y) => {
          rect(p, x, y, width, 0.28)
          this.text(p, title, x, y + 6, 4.15, true, green, width)
          body.forEach((line, i) => this.text(p, line, x, y + 12 + i * 4.9, 3.5))
        },
      }
    })
    const places = this.o.places.map((s, i) => this.article(s, i, width))
    if ([...places, ...notes].some((block) => block.h > available))
      throw new Error(
        this.t(
          'Text je pro tento formát příliš dlouhý. Zkraťte popis nebo zvolte větší papír.',
          'This text is too long for the sheet. Shorten it or choose larger paper.',
        ),
      )
    const draw = (col: Block[], i: number, p: Page, y: number) => {
      for (const block of col) {
        block.draw(p, m + i * (width + 9), y)
        y += block.h
      }
    }
    const info = columns(notes, available, cols)
    const infoH = Math.max(0, ...info.map((col) => col.reduce((n, b) => n + b.h, 0)))
    const inline = this.o.detail !== false && info.length <= cols && infoH < available * 0.5
    if (this.o.detail !== false) {
      const h = inline && infoH ? available - infoH - 5 : available
      const detail = this.detailPage(h)
      if (inline) info.forEach((col, i) => draw(col, i, detail, top + h + 5))
    }
    for (const program of this.o.programs ?? []) this.program(program)
    const pageGroup = (group: Block[][], label: string) => {
      for (let i = 0; i < group.length; i += cols) {
        const page = this.header(this.t('Průvodce', 'Travel guide'), label, false)
        group.slice(i, i + cols).forEach((col, j) => draw(col, j, page, top))
      }
    }
    if (!inline) pageGroup(info, this.t('Praktické informace', 'Practical information'))
    pageGroup(columns(places, available, cols), this.t('Místa na mapě', 'Places on the map'))
  }

  compose(guide: boolean, paginate = true) {
    this.overview(guide, paginate)
    if (guide) this.guide()
    else if (paginate && this.o.detail) this.detailPage(this.bottom - this.margin - 30)
    this.pages.forEach((page, n) => this.footer(page, n))
    return this
  }
}

async function mapFrame(
  layout: Composer,
  w: number,
  h: number,
  pixelScale: number,
  detail = false,
  day?: number,
) {
  const c = canvas(Math.round(w * pixelScale), Math.round(h * pixelScale))
  const ctx = context(c)
  ctx.fillStyle = white
  ctx.fillRect(0, 0, c.width, c.height)
  await layout.o.drawMap(c, pixelScale / layout.unit, detail, day, layout.insetMm)
  layout.o.signal?.throwIfAborted()
  return c
}

function paintLine(ctx: CanvasRenderingContext2D, op: TextOp, scale: number) {
  ctx.fillStyle = op.color
  ctx.font = font(op.size * scale, op.bold)
  ctx.fontKerning = 'none'
  ctx.fillText(op.text, op.x * scale, op.y * scale)
}

async function raster(layout: Composer, preview: boolean) {
  const { o, width, height } = layout
  const { logo } = await loadAssets()
  const scale = preview ? 1600 / Math.max(width, height) : (layout.unit * (o.dpi ?? 300)) / 25.4
  const out = canvas(Math.round(width * scale), Math.round(height * scale))
  const ctx = context(out)
  ctx.fillStyle = white
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.imageSmoothingQuality = 'high'
  for (const op of painted(layout.pages[0])) {
    const x = op.x * scale,
      y = op.y * scale
    if (op.type === 'text') paintLine(ctx, op, scale)
    else if (op.type === 'icon') {
      ctx.save()
      ctx.scale(scale / 4.55, scale / 4.55)
      op.paint(ctx, op.x * 4.55, op.y * 4.55, op.r * 4.55)
      ctx.restore()
    } else if (op.type === 'dot') {
      ctx.fillStyle = op.color
      ctx.beginPath()
      ctx.arc(x, y, op.r * scale, 0, Math.PI * 2)
      ctx.fill()
    } else if (op.type === 'triangle') {
      ctx.fillStyle = op.color
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(x + op.dx * scale, y + 10 * scale)
      ctx.lineTo(x, y + 7 * scale)
      ctx.fill()
    } else if (op.type === 'rect') {
      ctx.fillStyle = op.color!
      ctx.fillRect(x, y, op.w * scale, op.h * scale)
    } else if (op.type === 'logo') ctx.drawImage(logo, x, y, op.w * scale, op.h * scale)
    else if (op.type === 'map') {
      const c = await mapFrame(layout, op.w, op.h, scale)
      ctx.drawImage(c, Math.round(x), Math.round(y))
      c.width = 0
    }
  }
  o.signal?.throwIfAborted()
  return out
}

async function encoded(c: HTMLCanvasElement, type: 'png' | 'jpeg') {
  const blob = await new Promise<Blob>((resolve, reject) =>
    c.toBlob((file) => (file ? resolve(file) : reject(new Error('Canvas encoding'))), 'image/' + type, 0.97),
  )
  return new Uint8Array(await blob.arrayBuffer())
}

/** HTML Canvas normally sets 96 DPI, even for an image rendered at 300.
 * Set standard JFIF/pHYs metadata without resampling any pixel. */
export function setDensity(image: Uint8Array<ArrayBuffer>, kind: 'jpeg' | 'png', dpi: number) {
  const v = new DataView(image.buffer, image.byteOffset, image.byteLength)
  if (kind === 'jpeg') {
    // JFIF APP0 is the first marker when present.
    if (v.getUint16(2) === 0xffe0 && v.getUint32(6) === 0x4a464946) {
      v.setUint8(13, 1)
      v.setUint16(14, dpi)
      v.setUint16(16, dpi)
      return new Blob([image], { type: 'image/jpeg' })
    }
    const jfif = new Uint8Array([
      255,
      224,
      0,
      16,
      74,
      70,
      73,
      70,
      0,
      1,
      1,
      1,
      dpi >> 8,
      dpi & 255,
      dpi >> 8,
      dpi & 255,
      0,
      0,
    ])
    return new Blob([image.subarray(0, 2), jfif, image.subarray(2)], { type: 'image/jpeg' })
  }
  const bytes = new Uint8Array(21),
    chunk = new DataView(bytes.buffer)
  chunk.setUint32(0, 9)
  chunk.setUint32(4, 0x70485973) // pHYs
  chunk.setUint32(8, Math.round(dpi / 0.0254))
  chunk.setUint32(12, Math.round(dpi / 0.0254))
  chunk.setUint8(16, 1)
  let crc = -1
  for (const byte of bytes.subarray(4, 17)) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  chunk.setUint32(17, ~crc)
  let pos = 33 // after IHDR
  while (pos + 12 <= image.byteLength) {
    const tag = v.getUint32(pos + 4)
    if (tag === 0x70485973 || tag === 0x49444154) break // pHYs or IDAT
    pos += 12 + v.getUint32(pos)
  }
  const next = pos + (v.getUint32(pos + 4) === 0x70485973 ? 12 + v.getUint32(pos) : 0)
  return new Blob([image.subarray(0, pos), bytes, image.subarray(next)], { type: 'image/png' })
}

async function pdf(layout: Composer) {
  const { o, unit } = layout,
    scale = pt * unit
  const [{ PDFDocument, PDFString, rgb }, { default: fontkit }, assets] = await Promise.all([
    import('pdf-lib'),
    import('@pdf-lib/fontkit'),
    loadAssets(),
  ])
  const doc = await PDFDocument.create()
  doc.setTitle(o.title)
  doc.setSubject(o.subtitle)
  doc.setCreator('TerraGuide')
  doc.setLanguage(o.lang)
  doc.registerFontkit(fontkit)
  const logo = await doc.embedPng(await encoded(assets.logo, 'png'))
  const fonts = await Promise.all(
    assets.fonts.map((bytes) =>
      doc.embedFont(bytes, {
        subset: true,
        features: { liga: false, kern: false, calt: false },
      }),
    ),
  )
  const chars = fonts.map((f) => new Set(f.getCharacterSet()))
  const color = (hex: string) => {
    const n = parseInt(hex.slice(1), 16)
    return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
  }

  async function line(page: PDFPage, op: TextOp, x: number, y: number) {
    const runs: { face: PDFFont; value: string }[] = []
    const base = op.bold ? 2 : 0
    for (const char of op.text) {
      const cp = char.codePointAt(0)!
      const face = chars[base].has(cp) ? fonts[base] : chars[base + 1].has(cp) ? fonts[base + 1] : null
      if (!face) {
        // Keep shaping of mixed scripts intact, using the browser's fallback
        // fonts for this entire line only. Use at least 300 DPI for that line.
        const s = (Math.max(300, o.dpi ?? 300) * unit) / 25.4
        const c = canvas((op.width + op.size) * s, op.size * 1.8 * s)
        paintLine(context(c), { ...op, x: op.size * 0.25, y: op.size * 1.25 }, s)
        page.drawImage(await doc.embedPng(await encoded(c, 'png')), {
          x: x - op.size * 0.25 * scale,
          y: y - (c.height / s - op.size * 1.25) * scale,
          width: (c.width / s) * scale,
          height: (c.height / s) * scale,
        })
        return
      }
      const last = runs.at(-1)
      if (last && last.face === face) last.value += char
      else runs.push({ face, value: char })
    }
    const size = op.size * scale
    for (const run of runs) {
      page.drawText(run.value, { x, y, size, color: color(op.color), font: run.face })
      x += run.face.widthOfTextAtSize(run.value, size)
    }
  }

  const [width, height] = paperSize(o).map((d) => d * pt)
  for (const [i, ops] of layout.pages.entries()) {
    o.signal?.throwIfAborted()
    const page = doc.addPage([width, height])
    for (const op of painted(ops)) {
      const x = op.x * scale,
        y = height - op.y * scale
      if (op.type === 'text') await line(page, op, x, y)
      else if (op.type === 'icon') {
        const c = canvas(112, 112),
          ctx = context(c)
        ctx.scale(4, 4)
        op.paint(ctx, 14, 14, op.r * 4.55)
        const width = (scale * 28) / 4.55
        page.drawImage(await doc.embedPng(await encoded(c, 'png')), {
          x: x - width / 2,
          y: y - width / 2,
          width,
          height: width,
        })
      } else if (op.type === 'dot') page.drawCircle({ x, y, size: op.r * scale, color: color(op.color) })
      else if (op.type === 'triangle') {
        page.drawSvgPath(`M0 0 L${op.dx} 10 L0 7 Z`, { x, y, scale, color: color(op.color) })
      } else {
        const box = { x, y: y - op.h * scale, width: op.w * scale, height: op.h * scale }
        if (op.type === 'rect') page.drawRectangle({ ...box, color: color(op.color!) })
        if (op.type === 'logo') page.drawImage(logo, box)
        if (op.type === 'map') {
          const c = await mapFrame(layout, op.w, op.h, ((o.dpi ?? 300) * unit) / 25.4, op.detail, op.day)
          const data = await encoded(c, 'jpeg')
          c.width = 0
          page.drawImage(await doc.embedJpg(data), box)
        }
        if (op.type === 'link' && op.url) {
          const annotation = doc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: [x, box.y, x + box.width, y],
            Border: [0, 0, 0],
            A: {
              Type: 'Action',
              S: 'URI',
              URI: PDFString.of(op.url.replace(/\(/g, '%28').replace(/\)/g, '%29')),
            },
          })
          page.node.addAnnot(doc.context.register(annotation))
        }
      }
    }
    o.progress?.(i + 1, layout.pages.length)
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  o.signal?.throwIfAborted()
  const bytes = Uint8Array.from(await doc.save())
  o.signal?.throwIfAborted()
  return new Blob([bytes], { type: 'application/pdf' })
}

export async function previewMap(
  o: PrintOptions,
  kind: 'map' | 'guide' | 'png' | 'jpeg' = 'map',
): Promise<HTMLCanvasElement> {
  o.signal?.throwIfAborted()
  await loadAssets()
  return raster(new Composer(o).compose(kind === 'guide', kind === 'map' || kind === 'guide'), true)
}

export async function printMap(o: PrintOptions, kind: 'pdf' | 'png' | 'jpeg' | 'guide'): Promise<Blob> {
  o.signal?.throwIfAborted()
  printPixels(o)
  await loadAssets()
  const layout = new Composer(o).compose(kind === 'guide', kind === 'pdf' || kind === 'guide')
  o.progress?.(0, layout.pages.length)
  if (kind === 'pdf' || kind === 'guide') return pdf(layout)
  const c = await raster(layout, false)
  const data = await encoded(c, kind)
  c.width = 0
  o.signal?.throwIfAborted()
  o.progress?.(1, 1)
  return setDensity(data, kind, o.dpi ?? 300)
}

import { clamp, type Coord } from './geo'

type Bounds = [number, number, number, number]

/** Spatial hash in logical drawing units. With the same paper geometry this
 * index sees the same boxes at every output resolution. */
export class Layout {
  private buckets = new Map<number, Bounds[]>()
  constructor(readonly frame: Bounds) {}

  block(x: number, y: number, width: number, height: number) {
    this.test([x, y, x + width, y + height], true)
  }

  fits(x: number, y: number, width: number, height: number, put = true) {
    const [left, top, right, bottom] = this.frame
    if (x < left || y < top || x + width > right || y + height > bottom) return false
    const box: Bounds = [x, y, x + width, y + height]
    if (!this.test(box, false)) return false
    if (put) this.test(box, true)
    return true
  }

  private test(box: Bounds, write: boolean): boolean {
    const [x, y, right, bottom] = box
    for (let j = Math.floor(y / 56); j <= Math.floor(bottom / 56); j++) {
      for (let i = Math.floor(x / 56); i <= Math.floor(right / 56); i++) {
        const key = j * 65536 + i
        const occupied = this.buckets.get(key)
        if (write) {
          if (occupied) occupied.push(box)
          else this.buckets.set(key, [box])
        } else if (occupied?.some(([a, b, c, d]) => a < right && x < c && b < bottom && y < d)) return false
      }
    }
    return true
  }

  // Retain the exact source position when possible. For collisions use
  // concentric square rings, keeping the nearest cardinal directions first.
  marker(lonX: number, latY: number, padding: number, rings = 10): Coord | undefined {
    const [left, top, right, bottom] = this.frame
    const span = 2 * padding
    const cx = clamp(lonX, left + padding, right - padding)
    const cy = clamp(latY, top + padding, bottom - padding)
    const place = (i: number, j: number): Coord | undefined => {
      const x = cx + (span + 0.1) * i
      const y = cy + (span + 0.1) * j
      if (this.fits(x - padding, y - padding, span, span)) return [x, y]
    }
    const original = place(0, 0)
    if (original) return original
    for (let r = 1; r <= rings; r++) {
      for (let k = 0; k <= r; k++) {
        const position = place(r, k) || place(-k, r) || place(-r, -k) || place(k, -r)
        if (position) return position
        if (k > 0 && k < r) {
          const opposite = place(r, -k) || place(k, r) || place(-r, k) || place(-k, -r)
          if (opposite) return opposite
        }
      }
    }
  }
}

/** A single line and a balanced two-line alternative. Never truncate a name
 * or break an unspaced name at an arbitrary character. */
export function labelRows(text: string, measure: (s: string) => number, maxWidth: number) {
  const layouts: { rows: string[]; width: number }[] = []
  const width = measure(text)
  if (width <= maxWidth) layouts.push({ rows: [text], width })
  if (width < 64 || width > 2.2 * maxWidth) return layouts
  const words = text.split(/\s+/)
  let best: { rows: string[]; width: number } | undefined
  for (let i = 1; i < words.length; i++) {
    const rows = [words.slice(0, i).join(' '), words.slice(i).join(' ')]
    const w = Math.max(...rows.map(measure))
    if (w <= maxWidth && (!best || w < best.width)) best = { rows, width: w }
  }
  if (best) layouts.push(best)
  return layouts
}

import { useEffect, useState } from 'preact/hooks'
import { clamp, type Projection } from './geo'

type Cell = { x: number; y: number; size: number; url: string }
type TrailTile = { image: ImageBitmap; marks: { x: number; y: number; width: number }[] }
export type TrailFrame = {
  projection: Projection
  tiles: (Cell & TrailTile)[]
  missing: Cell[]
  loading: boolean
}

// A desktop view can need 10 × 6 tiles at native scale. Bound decoded
// memory (~20 MiB including the pan margin), independently of pixel ratio.
const maxTiles = 60
const cacheLimit = maxTiles + 20

// The provider uses 256px XYZ tiles. Keep the unwrapped X for drawing across
// the antimeridian and wrap only the URL. No prefetch outside the viewport.
export function trailGrid(p: Projection, pixelRatio = 1): Cell[] {
  // Avoid magnifying the lettering baked into the PNGs. Limit the density
  // boost on high-DPI phones so the route signs remain legible.
  const target = 288 / clamp(pixelRatio, 1, 1.125)
  let z = clamp(Math.ceil(Math.log2(p.scale / target)), 0, 18)
  // Use the worst-case alignment to keep zoom stable during a pan.
  while (z > 0) {
    const size = p.scale / 2 ** z
    if ((1 + Math.ceil(p.width / size)) * (1 + Math.ceil(p.height / size)) <= maxTiles) break
    z--
  }
  const n = 2 ** z,
    size = p.scale / n
  const cells: Cell[] = []
  const right = Math.ceil((p.x0 + p.width / p.scale) * n)
  const bottom = Math.min(n, Math.ceil((p.y0 + p.height / p.scale) * n))
  for (let y = Math.max(0, Math.floor(p.y0 * n)); y < bottom; y++) {
    for (let x = Math.floor(p.x0 * n); x < right; x++) {
      const wrapped = ((x % n) + n) % n
      cells.push({
        x: (x / n - p.x0) * p.scale,
        y: (y / n - p.y0) * p.scale,
        size,
        url: 'https://tile.waymarkedtrails.org/hiking/' + [z, wrapped, y].join('/') + '.png',
      })
    }
  }
  return cells
}

// A route number or sign fills most of an 8 × 8 source-pixel block. Thin
// lines generally do not. Keep these dense patches free of automatic labels.
// Read only the small alpha mask, once per decoded tile.
export const maskSize = 32
let mask: CanvasRenderingContext2D | null
function findMarks(image: ImageBitmap) {
  const marks: TrailTile['marks'] = []
  if (!mask) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = maskSize
    mask = canvas.getContext('2d', { willReadFrequently: true })
    if (!mask) return marks
    mask.imageSmoothingQuality = 'high'
    mask.globalCompositeOperation = 'copy'
  }
  mask.drawImage(image, 0, 0, maskSize, maskSize)
  const { data } = mask.getImageData(0, 0, maskSize, maskSize)
  for (let y = 0; y < maskSize; y++) {
    let start = -1
    for (let x = 0; x <= maskSize; x++) {
      if (x < maskSize && data[4 * (y * maskSize + x) + 3] >= 180) {
        if (start < 0) start = x
      } else if (start >= 0) {
        marks.push({ x: start, y, width: x - start })
        start = -1
      }
    }
  }
  return marks
}

// Reuse recently decoded tiles while panning. Normal browser HTTP caching
// handles repeat visits. Remote overlays never enter the offline packages.
const cache = new Map<string, { tile: TrailTile; until: number }>()
async function getTile(url: string, signal: AbortSignal) {
  const cached = cache.get(url)
  if (cached && cached.until > Date.now()) return cached.tile
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'strict-origin-when-cross-origin',
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png'))
    throw Error('Trail tile unavailable')
  const image = await createImageBitmap(await response.blob())
  signal.throwIfAborted()
  const tile = { image, marks: findMarks(image) }
  cache.set(url, { tile, until: Date.now() + 30 * 60 * 1000 })
  if (cache.size > cacheLimit) cache.delete(cache.keys().next().value!)
  return tile
}

export function useTrails(p: Projection, enabled: boolean, pixelRatio: number) {
  const [frame, setFrame] = useState<TrailFrame>()
  const [online, setOnline] = useState(navigator.onLine)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    const connection = () => setOnline(navigator.onLine)
    window.addEventListener('online', connection)
    window.addEventListener('offline', connection)
    return () => {
      window.removeEventListener('online', connection)
      window.removeEventListener('offline', connection)
    }
  }, [])
  useEffect(() => {
    setFrame(undefined)
    if (!enabled || !online || p.width <= 0 || p.height <= 0) return
    const ctl = new AbortController()
    const { signal } = ctl
    let deadline: number, preview: number | undefined
    let disposed = false
    const timer = setTimeout(async () => {
      const queue = trailGrid(p, pixelRatio)
      const distance = (cell: Cell) =>
        Math.hypot(cell.x + cell.size / 2 - p.cx, cell.y + cell.size / 2 - p.cy)
      queue.sort((a, b) => distance(a) - distance(b))
      const remaining = new Set(queue)
      const tiles: TrailFrame['tiles'] = []
      const publish = (loading: boolean) => {
        if (!disposed) setFrame({ projection: p, tiles: [...tiles], missing: [...remaining], loading })
      }
      // Paint the center while the edges are loading. Batch redraws, including
      // cache hits, and use regional routes for cells without an image yet.
      const showProgress = () => {
        preview = undefined
        publish(true)
      }
      deadline = window.setTimeout(() => ctl.abort(), Math.max(8500, queue.length * 220))
      async function load() {
        while (queue.length && !signal.aborted) {
          const cell = queue.shift()!
          try {
            const tile = await getTile(cell.url, signal)
            if (signal.aborted) return
            tiles.push({ ...cell, ...tile })
            remaining.delete(cell)
            preview ??= window.setTimeout(showProgress, 500)
          } catch {
            // Leave failed requests in the fallback area for this frame.
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, load))
      clearTimeout(deadline)
      clearTimeout(preview)
      publish(false)
    }, 180)
    return () => {
      disposed = true
      clearTimeout(timer)
      clearTimeout(preview)
      clearTimeout(deadline)
      ctl.abort()
    }
  }, [p, enabled, online, attempt, pixelRatio])
  return {
    frame: enabled && online && frame?.projection === p ? frame : undefined,
    online,
    retry: () => retry((n) => n + 1),
  }
}

import { useEffect, useState } from 'preact/hooks'
import { clamp, type Projection } from './geo'

type Cell = { x: number; y: number; size: number; url: string }
export type TrailFrame = {
  projection: Projection
  tiles: (Cell & { image: ImageBitmap })[]
  missing: Cell[]
}

// The provider uses 256px XYZ tiles. Keep the unwrapped X for drawing across
// the antimeridian and wrap only the URL. No prefetch outside the viewport.
export function trailGrid(p: Projection): Cell[] {
  let z = clamp(Math.round(Math.log2(p.scale / 256)), 0, 18)
  while (z > 0) {
    const size = p.scale / 2 ** z
    if ((1 + Math.ceil(p.width / size)) * (1 + Math.ceil(p.height / size)) <= 36) break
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

// Reuse recently decoded tiles while panning. Normal browser HTTP caching
// handles repeat visits. Remote overlays never enter the offline packages.
const cache = new Map<string, { image: ImageBitmap; until: number }>()
async function getTile(url: string, signal: AbortSignal) {
  const cached = cache.get(url)
  if (cached && cached.until > Date.now()) return cached.image
  const response = await fetch(url, {
    signal,
    credentials: 'omit',
    referrerPolicy: 'strict-origin-when-cross-origin',
  })
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png'))
    throw Error('Trail tile unavailable')
  const image = await createImageBitmap(await response.blob())
  signal.throwIfAborted()
  cache.set(url, { image, until: Date.now() + 30 * 60 * 1000 })
  if (cache.size > 48) cache.delete(cache.keys().next().value!)
  return image
}

export function useTrails(p: Projection, enabled: boolean) {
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
    let deadline: number
    let disposed = false
    const timer = setTimeout(async () => {
      // Bound the wait for the whole viewport, even if the server never replies.
      deadline = window.setTimeout(() => ctl.abort(), 8500)
      const queue = trailGrid(p)
      const next: TrailFrame = { projection: p, tiles: [], missing: [] }
      async function load() {
        while (queue.length && !signal.aborted) {
          const cell = queue.shift()!
          try {
            const image = await getTile(cell.url, signal)
            next.tiles.push({ ...cell, image })
          } catch {
            next.missing.push(cell)
          }
        }
      }
      await Promise.all(Array.from({ length: 4 }, load))
      clearTimeout(deadline)
      next.missing.push(...queue)
      if (!disposed) setFrame(next)
    }, 180)
    return () => {
      disposed = true
      clearTimeout(timer)
      clearTimeout(deadline)
      ctl.abort()
    }
  }, [p, enabled, online, attempt])
  return {
    frame: enabled && online && frame?.projection === p ? frame : undefined,
    online,
    retry: () => retry((n) => n + 1),
  }
}

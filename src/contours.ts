import pack from './contours-krkonose.json'
import type { Theme } from './data'
import type { Coord, Projection } from './geo'
import type { Layout } from './cartography'

export const contourCredit = pack.credit
export const contourInterval = (p: Projection) => (p.mpp > 45 ? 200 : p.mpp > 15 ? 100 : 50)

// The snapshot uses Encoded Polyline in lat/lon order. Decode once, only on demand.
function decode(encoded: string) {
  let index = 0,
    lat = 0,
    lon = 0
  function delta() {
    let n = 0,
      shift = 0,
      byte
    do {
      byte = encoded.charCodeAt(index++) - 63
      n |= (byte & 31) << shift
      shift += 5
    } while (byte >= 32)
    return n & 1 ? ~(n >>> 1) : n >>> 1
  }
  const points: Coord[] = []
  while (index < encoded.length) {
    lat += delta()
    lon += delta()
    points.push([lon / 1e5, lat / 1e5])
  }
  return points
}

function unpack() {
  return Object.entries(pack.levels).flatMap(([height, parts]) =>
    parts.map((part) => {
      const points = decode(part)
      const xs = points.map((pt) => pt[0]),
        ys = points.map((pt) => pt[1])
      return {
        elevation: Number(height),
        points,
        west: Math.min(...xs),
        south: Math.min(...ys),
        east: Math.max(...xs),
        north: Math.max(...ys),
      }
    }),
  )
}

let lines: ReturnType<typeof unpack> | undefined
export function contourLines(p: Projection) {
  const [west, north] = p.unproject(0, 0),
    [east, south] = p.unproject(p.width, p.height)
  const [w, s, e, n] = pack.bounds
  if (east < w || west > e || south > n || north < s) return []
  const interval = contourInterval(p)
  lines ??= unpack()
  return lines.filter(
    (l) =>
      l.elevation % interval === 0 &&
      l.west <= east &&
      l.east >= west &&
      l.south <= north &&
      l.north >= south,
  )
}

export function drawContours(ctx: CanvasRenderingContext2D, p: Projection, theme: Theme) {
  const dark = theme === 'dark'
  const color = dark ? '#f5d6ab' : theme === 'mono' ? '#303030' : '#74431f'
  const major = 2 * contourInterval(p)
  const labels: { text: string; x: number; y: number; angle: number }[] = []
  ctx.save()
  ctx.strokeStyle = color
  ctx.setLineDash([])
  for (const { elevation, points } of contourLines(p)) {
    const index = elevation % major === 0
    ctx.lineWidth = index ? 1.15 : 0.7
    ctx.globalAlpha = index ? 0.55 : 0.38
    ctx.beginPath()
    let [a, b] = p.project(...points[0])
    ctx.moveTo(a, b)
    // Candidate labels follow relatively straight sections of index contours.
    let startX = a,
      startY = b,
      length = 0
    for (let i = 1; i < points.length; i++) {
      const [x, y] = p.project(...points[i])
      ctx.lineTo(x, y)
      if (!index) continue
      length += Math.hypot(x - a, y - b)
      a = x
      b = y
      if (length < 34) continue
      const dx = x - startX,
        dy = y - startY
      if (Math.hypot(dx, dy) > length * 0.94) {
        labels.push({ text: String(elevation), x: x - dx / 2, y: y - dy / 2, angle: Math.atan(dy / dx) })
      }
      startX = x
      startY = y
      length = 0
    }
    ctx.stroke()
  }
  ctx.restore()

  // Label last, keeping priorities for existing map controls, names and markers.
  return (grid: Layout) => {
    ctx.save()
    ctx.font = '600 10.5px "Inter Variable", sans-serif'
    ctx.strokeStyle = dark ? '#242e36' : '#fff8e4'
    ctx.fillStyle = color
    ctx.lineWidth = 3
    const used: Coord[] = []
    for (const { text, x, y, angle } of labels) {
      if (x < p.pad || x > p.width || y < 0 || y > p.height - p.bottom) continue
      if (used.some(([a, b]) => Math.hypot(x - a, y - b) < 126)) continue
      if (!grid.fits(x - 18, y - 18, 36, 36)) continue
      used.push([x, y])
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(angle)
      ctx.strokeText(text, 0, 0)
      ctx.fillText(text, 0, 0)
      ctx.restore()
    }
    ctx.restore()
  }
}

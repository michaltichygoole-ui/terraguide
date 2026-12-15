import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
export type Label = {
  x: number
  y: number
  name: string
  en: string
  cs: string
  cls: string
  sub: string
  layer: string
  rank: number
  angle: number
  length: number
  id?: number
}
export type Raw = { paths: Record<string, string>; labels: Label[]; extent: number }
export function decode(buffer: ArrayBuffer): Raw {
  const tile = new VectorTile(new PbfReader(buffer))
  const paths: Record<string, string> = {},
    labels: Label[] = []
  let extent = 4096
  for (const [kind, layer] of Object.entries(tile.layers)) {
    if (
      ![
        'boundary',
        'building',
        'landcover',
        'landuse',
        'mountain_peak',
        'place',
        'poi',
        'transportation',
        'transportation_name',
        'water',
        'waterway',
        'water_name',
        'park',
      ].includes(kind)
    )
      continue
    extent = layer.extent
    for (let i = 0; i < layer.length; i++) {
      const f = layer.feature(i),
        p = f.properties
      const cls = String(p.class || ''),
        sub = String(p.subclass || ''),
        name = String(p.name || p['name:latin'] || '')
      let key = ''
      if (kind === 'landcover') key = cls === 'wood' ? 'forest' : cls === 'sand' ? 'sand' : 'grass'
      if (
        kind === 'landuse' &&
        ['park', 'cemetery', 'pitch', 'recreation_ground', 'farmland', 'orchard', 'meadow'].includes(cls)
      )
        key = 'grass'
      if (kind === 'park' && f.type === 3 && cls !== 'national_park') key = 'park'
      if (kind === 'building') key = 'building'
      if (kind === 'boundary' && Number(p.admin_level) <= 4) key = 'boundary'
      if (kind === 'water') key = 'water'
      if (kind === 'waterway' && ['stream', 'canal', 'river'].includes(cls))
        key = cls === 'river' ? 'river' : 'stream'
      if (kind === 'transportation') {
        if (f.type === 3) key = 'plaza'
        else if (['motorway', 'primary', 'trunk', 'secondary'].includes(cls)) key = 'arterial'
        else if (['tertiary', 'minor', 'busway'].includes(cls)) key = 'road'
        else if (['path', 'track'].includes(cls)) key = sub === 'cycleway' ? 'cycle' : 'path'
        else if (cls === 'rail' && p.brunnel !== 'tunnel') key = 'rail'
        else if (['service', 'bridge', 'pier'].includes(cls)) key = 'lane'
        if (p.brunnel === 'tunnel') key = ''
      }
      const point = f.type === 1
      const line = ['transportation_name', 'waterway'].includes(kind) && !!name
      if (!key && !line && !point) continue
      const geom = f.loadGeometry()
      if (key) {
        let d = ''
        for (const parts of geom) {
          if (!parts.length) continue
          d += 'M' + parts.map((pt) => pt.x + ' ' + pt.y).join(' ') + (f.type === 3 ? 'Z' : '')
        }
        paths[key] = (paths[key] || '') + d
      }
      if ((!point && !line) || (!name && kind !== 'poi') || !geom[0]?.[0]) continue
      let { x, y } = geom[0][0],
        angle = 0,
        length = 0
      if (line) {
        for (const parts of geom) {
          const n = parts.length
          for (let j = 0; j < n - 1; j++) {
            const a = parts[j]
            let total = 0
            for (let k = j + 1; k < Math.min(n, j + 50); k++) {
              const b = parts[k],
                prev = parts[k - 1],
                len = Math.hypot(b.x - a.x, b.y - a.y)
              total += Math.hypot(b.x - prev.x, b.y - prev.y)
              if (total > 1.045 * len + 2) break
              if (len <= length) continue
              length = len
              x = (a.x + b.x) / 2
              y = (a.y + b.y) / 2
              angle = Math.atan2(b.y - a.y, b.x - a.x)
              if (Math.abs(angle) > Math.PI / 2) angle -= Math.sign(angle) * Math.PI
            }
          }
        }
      }
      if (x < 0 || y < 0 || x >= extent || y >= extent) continue
      labels.push({
        x,
        y,
        name,
        en: String(p['name:en'] || p.name_en || p['name:latin'] || name),
        cs: String(p['name:cs'] || name),
        cls,
        sub,
        layer: kind,
        rank: Number(p.rank || 100),
        angle,
        length,
        id: f.id,
      })
    }
  }
  return { paths, labels, extent }
}
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, raw: decode(data.buffer) })
  } catch {
    self.postMessage({ id: data.id, error: true })
  }
}

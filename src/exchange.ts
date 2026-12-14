import type { Coord } from './geo'

type Kind = 'gpx' | 'geojson' | 'kml'
type Destination = { name: string; description: string; lat: number; lon: number; url?: string }

const header = '<?xml version="1.0" encoding="UTF-8"?>\n'

// Keep valid Unicode, including non-BMP characters, and strip characters forbidden by XML 1.0.
function xml(value: string) {
  return value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
}

function source(value?: string) {
  if (!value || value.length > 4096 || !/^https:\/\//i.test(value)) return
  try {
    const url = new URL(value)
    if (!url.username && !url.password) return url.href
  } catch {
    // Invalid source links are omitted. Preserve the geographic feature.
  }
}

function check(lon: number, lat: number) {
  if (!Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90)
    throw new RangeError('Outside WGS84')
}

// GPX uses xsd:decimal (no exponent) and a half-open longitude interval [-180, 180).
function gpxPosition(lon: number, lat: number) {
  const x = lon.toFixed(12)
  return `lat="${lat.toFixed(12)}" lon="${Number(x) === 180 ? '-180' : x}"`
}

function gpx(title: string, places: Destination[], tracks: Coord[][], credit: string) {
  const waypoints = places.map(({ name, description, lon, lat, url }, i) =>
    `<wpt ${gpxPosition(lon, lat)}><name>${xml(name)}</name><cmt>${i + 1}</cmt>` +
    `<desc>${xml(description)}</desc><src>${xml(credit)}</src>` +
    (url ? `<link href="${xml(url)}"/>` : '') + '</wpt>')
  const segments = tracks.map(line => '<trkseg>' +
    line.map(([x, y]) => `<trkpt ${gpxPosition(x, y)}/>`).join('') + '</trkseg>')
  const track = segments.length ? `<trk><name>${xml(title)}</name>${segments.join('')}</trk>` : ''
  return new Blob([header, '<gpx version="1.1" creator="TerraGuide" xmlns="http://www.topografix.com/GPX/1/1">',
    `<metadata><name>${xml(title)}</name><desc>${xml(credit)}</desc></metadata>`,
    ...waypoints, track, '</gpx>'], { type: 'application/gpx+xml' })
}

function kml(title: string, places: Destination[], tracks: Coord[][], credit: string) {
  // Many KML viewers interpret description as HTML after parsing the XML.
  const text = (value: string) => `<description>${xml(xml(value))}</description>`
  const marks = places.map(({ name, description, lon, lat, url }, i) =>
    `<Placemark><name>${xml(name)}</name>${text(description)}` +
    `<ExtendedData><Data name="number"><value>${i + 1}</value></Data>` +
    (url ? `<Data name="url"><value>${xml(url)}</value></Data>` : '') +
    `</ExtendedData><Point><coordinates>${lon},${lat}</coordinates></Point></Placemark>`)
  const lines = tracks.map(line =>
    `<Placemark><name>${xml(title)}</name><LineString><coordinates>` +
    line.map(([x, y]) => `${x},${y}`).join(' ') + '</coordinates></LineString></Placemark>')
  return new Blob([header, '<kml xmlns="http://www.opengis.net/kml/2.2"><Document>',
    `<name>${xml(title)}</name>`, text(credit), ...marks, ...lines, '</Document></kml>'],
  { type: 'application/vnd.google-earth.kml+xml' })
}

function geojson(title: string, places: Destination[], tracks: Coord[][], attribution: string) {
  const points = places.map(({ name, description, lon, lat, url }, i) => ({
    type: 'Feature', properties: { number: i + 1, name, description, url, attribution },
    geometry: { type: 'Point', coordinates: [lon, lat] },
  }))
  const lines = tracks.map(coordinates => ({
    type: 'Feature', properties: { name: title, attribution },
    geometry: { type: 'LineString', coordinates },
  }))
  return new Blob([JSON.stringify({
    type: 'FeatureCollection', name: title, attribution, features: [...points, ...lines],
  })], { type: 'application/geo+json' })
}

/** Only caller-supplied lines become tracks. Numbered places are independent points. */
export function exchange(kind: Kind, title: string, places: Destination[], tracks: Coord[][],
  attribution: string): Blob {
  const points = places.map(place => {
    check(place.lon, place.lat)
    return { ...place, url: source(place.url) }
  })
  const segments = tracks.filter(line => line.length >= 2)
  for (const line of segments) for (const [x, y] of line) check(x, y)
  switch (kind) {
    case 'gpx': return gpx(title, points, segments, attribution)
    case 'kml': return kml(title, points, segments, attribution)
    case 'geojson': return geojson(title, points, segments, attribution)
    default: throw new TypeError('Unknown geographic export format')
  }
}

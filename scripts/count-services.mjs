/** Recount the checked-in OSM extracts using the same predicates as Nearby.
 * Run from the repository root. No third-party data requests or browser session. */
import { readFile } from 'node:fs/promises'
import { createServer } from 'vite'

const read = async (path) => JSON.parse(await readFile('public/' + path, 'utf8'))
const { regions } = await read('data/v1/regions.json')
const index = await read('mobility/index.json')
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { matches, serviceKinds } = await server.ssrLoadModule('/src/services.ts')
  const rows = []
  for (const { id, name } of regions) {
    if (!index[id]) throw Error('Missing service extract for ' + id)
    const { services } = await read('mobility/' + id + '.json')
    if (
      services.length !== index[id].services ||
      new Set(services.map((s) => s.id)).size !== services.length ||
      services.some((s) => !serviceKinds.includes(s.kind))
    )
      throw Error('Inconsistent records for ' + id)
    const count = (kind, filters = {}) => services.filter((s) => matches(s, kind, filters)).length
    const wc = services.filter((s) => s.kind === 'toilets')
    const row = [
      name,
      services.length,
      wc.length,
      count('toilets'),
      count('toilets', { publicOnly: true }),
      count('toilets', { free: true }),
      count('toilets', { wheelchair: true }),
      count('bench'),
      count('drinking_water'),
      count('shelter'),
    ]
    rows.push(row)
    console.log('| ' + row.join(' | ') + ' |')
  }
  console.log(
    '| All extracts | ' +
      rows[0]
        .slice(1)
        .map((_, i) => rows.reduce((n, r) => n + r[i + 1], 0))
        .join(' | ') +
      ' |',
  )
} finally {
  await server.close()
}

/** Finalize a static Vite build. The emitted worker has no CDN dependencies. */
import { createHash } from 'node:crypto'
import { readdir, readFile, lstat, writeFile } from 'node:fs/promises'
import { resolve, relative, sep } from 'node:path'

const dist = resolve('dist')
const limit = 700_000_000
const data = 'data/v1/'
const sha = bytes => createHash('sha256').update(bytes).digest('base64')
const hashes = {}
const shell = []
const regions = {}
let size = 0

const {datasets} = JSON.parse(await readFile(resolve(dist, data + 'manifest.json'), 'utf8'))
const maps = new Map()
for (const dataset of datasets) {
  if (dataset.region_id === 'world') continue
  const files = regions[dataset.region_id] ??= []
  for (const file of dataset.files ?? [dataset]) {
    const path = data + file.path
    files.push(path)
    maps.set(path, Buffer.from(file.checksum, 'hex').toString('base64'))
  }
}

// The supplementary services and walking graph belong to the same explicit
// download as the basemap. Verify the independent ODbL catalog before sealing.
const mobility = JSON.parse(await readFile(resolve(dist,'mobility/index.json'),'utf8'))
for(const [id,entry] of Object.entries(mobility)){
  if(!Object.hasOwn(regions,id))throw Error('Missing matching region: '+id)
  for(const [type,info] of Object.entries(entry.files)){
    const expected = id + (type === 'graph' ? '.graph.json' : '.json')
    if(!['services','graph'].includes(type)||info.path!==expected)throw Error('Invalid pack path')
    const path='mobility/'+expected
    maps.set(path,Buffer.from(info.sha256,'hex').toString('base64'))
    regions[id].push(path)
  }
}
async function collect(dir) {
  for (const name of (await readdir(dir)).sort()) {
    const file = resolve(dir, name)
    const path = relative(dist, file).split(sep).join('/')
    const stat = await lstat(file)
    if (stat.isDirectory()) { await collect(file); continue }
    if (!stat.isFile()) throw Error('Unexpected non-file in dist: ' + path)
    if (path === 'sw.js') continue
    size += stat.size
    if (size > limit) throw Error('Published website exceeds the 700 MB budget')
    const map = maps.has(path)
    if (!map && !/^(?:index\.html|mobility\/index\.json|assets\/|data\/v1\/|landmarks\/|logo\.svg|icon-\d+\.png|manifest\.webmanifest|licenses\/)/.test(path)) continue
    const digest = sha(await readFile(file))
    if (map && digest !== maps.get(path)) throw Error('Checksum mismatch: ' + path)
    if (!map) shell.push(path)
    hashes[path] = digest
  }
}
await collect(dist)
for (const path of ['index.html', ...maps.keys()]) {
  if (!hashes[path]) throw Error('Missing published file: ' + path)
}

const inventory = JSON.stringify({shell, hashes, regions})
const version = createHash('sha256').update(inventory).update(worker.toString()).digest('hex').slice(0, 20)
const code = `/* TerraGuide static build ${version} */\n(${worker.toString()})('${version}',${inventory})\n`
size += Buffer.byteLength(code)
if (size > limit) throw Error('Published website exceeds the 700 MB budget')
await writeFile(resolve(dist, 'sw.js'), code)
console.log(`TerraGuide ${version}: ${size} bytes, ${shell.length} shell files, ${maps.size} region files`)

// Standalone service worker. Include only exact URLs from this build and scope.
function worker(version, { shell, hashes, regions }) {
  const scope = self.registration.scope
  const prefix = 'terraguide:' + scope + ':'
  const shellName = prefix + 'shell:' + version
  const dataName = prefix + 'data'
  const pinName = prefix + 'pins'
  const url = path => new URL(path, scope).href
  const pathByURL = new Map(Object.keys(hashes).map(path => [url(path), path]))
  const shellSet = new Set(shell)
  const mapKey = path => url(path) + '?sha256=' + encodeURIComponent(hashes[path])
  const marker = id => url('offline/' + id)
  const byRegion = new Set(Object.keys(regions))
  const busy = new Set()

  // Never associate an outdated payload or an HTML error page with a new hash.
  async function obtain(path, signal, warm = false) {
    const response = await fetch(url(path), {
      mode: 'same-origin', redirect: 'error', integrity: 'sha256-' + hashes[path],
      cache: warm ? 'force-cache' : 'no-cache', signal,
    })
    if (response.status !== 200) throw Error('Unavailable file: ' + path)
    return response
  }

  async function pool(paths, task) {
    let next = 0
    async function run() {
      while (next < paths.length) await task(paths[next++])
    }
    await Promise.all(Array.from({length: Math.min(paths.length, 4)}, run))
  }

  async function local(path, {signal, required = false, warm = false} = {}) {
    const shellFile = shellSet.has(path)
    const key = shellFile ? url(path) : mapKey(path)
    const cache = await caches.open(shellFile ? shellName : dataName)
    const cached = await cache.match(key)
    if (cached) return cached
    const response = await obtain(path, signal, warm)
    signal?.throwIfAborted()
    try {
      await cache.put(key, response.clone())
    } catch (error) {
      // A full cache must not prevent an otherwise working online map.
      if (required) throw error
    }
    return response
  }

  async function install() {
    // All shell assets and updates for user-selected maps must succeed before
    // this version can activate. Content-addressed map files are reusable.
    await pool(shell, path => local(path, {required:true}))
    const pins = await caches.open(pinName)
    for (const id of byRegion) {
      if (await pins.match(marker(id))) await pool(regions[id], path => local(path, {required:true}))
    }
  }

  async function activate() {
    // Wait for tabs on the last build to close before retiring their shell.
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix + 'shell:') && key !== shellName) await caches.delete(key)
    }
    const current = new Set(Object.values(regions).flat().map(mapKey))
    const data = await caches.open(dataName)
    for (const entry of await data.keys()) {
      if (!current.has(entry.url)) await data.delete(entry)
    }
    await self.clients.claim()
  }

  self.addEventListener('install', event => event.waitUntil(install()))
  self.addEventListener('activate', event => event.waitUntil(activate()))
  self.addEventListener('fetch', event => {
    const { request } = event
    if (request.method !== 'GET' || request.headers.has('Range')) return
    const target = new URL(request.url)
    if (target.origin !== self.location.origin) return
    if (request.mode === 'navigate') target.search = ''
    target.hash = ''
    const path = target.href === scope ? 'index.html' : pathByURL.get(target.href)
    if (path) event.respondWith(local(path))
  })

  async function command({type, id, urls}, port) {
    if (type === 'warm') {
      // First visit only. The map can load before a new worker takes control.
      const paths = urls.map(value => pathByURL.get(value)).filter(p => p && !shellSet.has(p))
      await pool(paths, p => local(p, {warm:true}).catch(() => undefined))
      return
    }
    const pins = await caches.open(pinName)
    if (type === 'list') {
      const data = await caches.open(dataName)
      const available = new Set((await data.keys()).map(r => r.url))
      const results = []
      for (const key of byRegion) {
        if (await pins.match(marker(key)) && regions[key].every(p => available.has(mapKey(p)))) results.push(key)
      }
      return results
    }
    if (!byRegion.has(id) || busy.has(id)) throw Error('Unknown or busy region')
    busy.add(id)
    const controller = new AbortController()
    port.onmessage = () => controller.abort()
    try {
      if (type === 'remove') {
        await pins.delete(marker(id))
        const data = await caches.open(dataName)
        const protect = new Set()
        for (const other of byRegion) {
          if (other !== id && await pins.match(marker(other))) {
            for (const p of regions[other]) protect.add(p)
          }
        }
        await pool(regions[id], p => protect.has(p) ? undefined : data.delete(mapKey(p)))
      } else if (type === 'download') {
        const {signal} = controller
        let done = 0
        await pool(regions[id], async p => {
          signal.throwIfAborted()
          await local(p, {signal, required:true})
          signal.throwIfAborted()
          port.postMessage({done: ++done, total: regions[id].length})
        })
        signal.throwIfAborted()
        await pins.put(marker(id), new Response(version))
      } else throw Error('Unknown command')
    } finally {
      controller.abort()
      busy.delete(id)
    }
  }

  self.addEventListener('message', event => {
    const [port] = event.ports
    if (!port || !event.data) return
    event.waitUntil(command(event.data, port).then(
      result => port.postMessage({result}),
      error => port.postMessage({error: String(error)}),
    ).finally(() => port.close()))
  })
}

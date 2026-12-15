import type { Region } from './data'
import { getMobilityIndex } from './mobility'

type Progress = (done: number, total: number) => void
type Job = { type: 'list' } | { type: 'warm'; urls: string[] } | { type: 'download' | 'remove'; id: string }

const supported = () =>
  import.meta.env.PROD &&
  typeof navigator !== 'undefined' &&
  'serviceWorker' in navigator &&
  window.isSecureContext

function send<T>(worker: ServiceWorker, job: Job, progress?: Progress, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const { port1, port2 } = new MessageChannel()
    let timer: number
    function clean() {
      signal?.removeEventListener('abort', stop)
      window.clearTimeout(timer)
      port1.close()
    }
    function stop() {
      port1.postMessage('abort')
      clean()
      reject(signal?.reason ?? new DOMException('Offline request timed out', 'TimeoutError'))
    }
    function arm() {
      window.clearTimeout(timer)
      timer = window.setTimeout(stop, 60_000)
    }
    port1.onmessage = ({ data }) => {
      if ('done' in data) {
        arm()
        progress?.(data.done, data.total)
        return
      }
      clean()
      if (data.error) reject(new Error(data.error))
      else resolve(data.result)
    }
    signal?.addEventListener('abort', stop, { once: true })
    arm()
    worker.postMessage(job, [port2])
  })
}

async function start(): Promise<ServiceWorker> {
  const script = new URL(import.meta.env.BASE_URL + 'sw.js', document.baseURI)
  const sw = navigator.serviceWorker
  const current = sw.controller
  if (current?.scriptURL === script.href) {
    // An existing worker remains usable without a network connection.
    void sw.register(script).catch(() => undefined)
    return current
  }
  const registration = await sw.register(script)
  const worker = registration.active ?? registration.installing ?? registration.waiting
  if (!worker) throw Error('Could not install TerraGuide')
  if (worker.state !== 'activated')
    await new Promise<void>((resolve, reject) => {
      const changed = () => {
        if (worker.state !== 'activated' && worker.state !== 'redundant') return
        worker.removeEventListener('statechange', changed)
        if (worker.state === 'activated') resolve()
        else reject(Error('Could not install TerraGuide'))
      }
      worker.addEventListener('statechange', changed)
      changed()
    })

  // Initial drawing and installation can overlap. Warm only first-party files
  // requested by that map before control changed, using the browser HTTP cache.
  const before = performance.now()
  const base = new URL('./data/v1/', script).href
  const mobility = new URL('./mobility/', script).href
  const warm = (entries: PerformanceEntry[]) => {
    const urls = entries
      .filter(
        (e) =>
          e.startTime < before &&
          ((e.name.startsWith(base) && /\.(pbf|geojson)$/.test(e.name)) || e.name.startsWith(mobility)),
      )
      .map((e) => e.name)
    if (urls.length) return send(worker, { type: 'warm', urls }).catch(() => undefined)
  }
  if ('PerformanceObserver' in window) {
    const observer = new PerformanceObserver((list) => {
      void warm(list.getEntries())
    })
    observer.observe({ entryTypes: ['resource'] })
    // All map requests have a 12-second timeout.
    window.setTimeout(() => observer.disconnect(), 15_000)
  }
  await warm(performance.getEntriesByType('resource'))
  return worker
}

let connection: Promise<ServiceWorker> | undefined
function service() {
  if (!supported()) throw Error('Offline mode needs a production build on HTTPS or localhost')
  connection ??= start().catch((error) => {
    connection = undefined
    throw error
  })
  return connection
}

/** Start without delaying the first map render. */
export async function registerOffline(): Promise<void> {
  if (supported()) await service()
}

export async function offlineRegions(): Promise<string[]> {
  if (!supported()) return []
  return send<string[]>(await service(), { type: 'list' })
}

export async function downloadRegion(r: Region, progress: Progress, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return send<void>(await service(), { type: 'download', id: r.id }, progress, signal)
}

export async function removeRegion(r: Region): Promise<void> {
  return send<void>(await service(), { type: 'remove', id: r.id })
}

// Use the same manifests as the release worker. This measures the full uncompressed
// regional files, regardless of earlier visits or HTTP compression.
export async function packageDetails() {
  const [response, packs] = await Promise.all([
    fetch(import.meta.env.BASE_URL + 'data/v1/manifest.json', { signal: AbortSignal.timeout(15000) }),
    getMobilityIndex(),
  ])
  if (!response.ok) throw Error('Missing regional catalog')
  const { datasets }: { datasets: { region_id: string; file_size: number; layer: string }[] } =
    await response.json()
  return Object.fromEntries(
    Object.entries(packs).map(([id, pack]) => {
      const rows = datasets.filter((d) => d.region_id === id)
      const bytes = rows.reduce(
        (sum, d) => sum + d.file_size,
        pack.files.graph.bytes + pack.files.services.bytes,
      )
      return [id, { bytes, date: pack.date, layers: rows.map((d) => d.layer) }] as const
    }),
  )
}

export async function checkRegionUpdates() {
  await service()
  const registration = await navigator.serviceWorker.ready
  await registration.update()
  return !!(registration.installing || registration.waiting)
}

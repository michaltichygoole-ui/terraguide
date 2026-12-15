import type { ServicePack } from './services'

type Index = Record<
  string,
  {
    date: string
    services: number
    nodes: number
    edges: number
    files: Record<'services' | 'graph', { bytes: number }>
  }
>
let index: Promise<Index> | undefined
const packs = new Map<string, Promise<ServicePack>>()
async function load<T>(name: string): Promise<T> {
  const response = await fetch(import.meta.env.BASE_URL + 'mobility/' + name + '.json', {
    signal: AbortSignal.timeout(15000),
  })
  if (!response.ok) throw Error('Unavailable regional supplement')
  return response.json()
}
export function getMobilityIndex() {
  return (index ??= load<Index>('index').catch((error) => {
    index = undefined
    throw error
  }))
}
// A failed download is retryable. Only the two most recent service packs stay in memory.
export async function getServices(id: string) {
  const data = await getMobilityIndex()
  if (!Object.hasOwn(data, id) || !/^[a-z0-9-]+$/.test(id)) return
  let pending = packs.get(id)
  if (!pending) {
    pending = load<ServicePack>(id)
      .then((pack) => {
        if (!Array.isArray(pack.services) || pack.services.length !== data[id].services)
          throw Error('Incomplete pack')
        return pack
      })
      .catch((err) => {
        packs.delete(id)
        throw err
      })
    packs.set(id, pending)
    if (packs.size > 2) packs.delete(packs.keys().next().value!)
  }
  return pending
}

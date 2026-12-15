/** Run from the repository root with node --expose-gc scripts/benchmark.mjs.
 * All generated input stays in memory. Load the production TS module once. */
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { runnerImport } from 'vite'

assert(global.gc, 'Use node --expose-gc scripts/benchmark.mjs for comparable heap measurements')
const { module: ranking } = await runnerImport('./src/ranking.ts', { configFile: false })
const { combineSignals, selectPlaces, defaultSelection } = ranking
const config = {
  selection: { ...defaultSelection, profiles: ['history', 'photo'] },
  view: { lon: 0, lat: 0, radius: 1500 },
  lang: 'en', template: 'city', count: 10, size: 1,
  layers: ['sights', 'art'], hidden: [], order: [],
}
const types = ['museum', 'castle', 'church', 'park', 'viewpoint', 'monument', 'bridge', 'gallery']
function fixture(n) {
  const candidates = Array.from({ length: n }, (_, i) => ({
    item: {
      id: 'test' + i,
      name: 'Synthetic ' + i,
      type: types[i % types.length],
      lon: ((i * 331) % 1009 - 504) / 60000,
      lat: ((i * 223) % 1013 - 506) / 60000,
      description: '',
    },
    rank: (i % 99) + 1,
    aliases: ['Alias ' + i],
  }))
  const signals = candidates.map(({ rank }, i) => ({
    osm: 100 - rank, rarity: i % 101, interests: (i * 13) % 101,
  }))
  return { candidates, signals }
}

function measure({ candidates, signals }) {
  global.gc()
  let checksum = 0
  const start = performance.now()
  for (const signal of signals) checksum += combineSignals(signal).score
  const scoreMs = performance.now() - start
  assert(Number.isFinite(checksum) && checksum > 0)

  global.gc()
  const before = process.memoryUsage().heapUsed
  const t = performance.now()
  const result = selectPlaces(config, [], candidates)
  const selectionMs = performance.now() - t
  global.gc()
  const retainedMiB = (process.memoryUsage().heapUsed - before) / 2 ** 20
  // Keep the result and both input arrays live through the memory sample.
  assert.equal(result.catalog.length, candidates.length)
  assert.equal(candidates.length, signals.length)
  assert.equal(result.selected.length, config.count)
  return [scoreMs, selectionMs, retainedMiB]
}

console.log(process.version, process.platform, process.arch)
console.log('| Candidates | Score combination (ms) | Full selection (ms) | Retained result (MiB) |')
console.log('| ---: | ---: | ---: | ---: |')
measure(fixture(1000))
for (const n of [1000, 10000, 50000, 100000]) {
  const input = fixture(n)
  const runs = [measure(input), measure(input), measure(input)]
  const medians = runs[0].map((_, i) => runs.map(row => row[i]).sort((a, b) => a - b)[1].toFixed(2))
  console.log('| ' + [n, ...medians].join(' | ') + ' |')
}

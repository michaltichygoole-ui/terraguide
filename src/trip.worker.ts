import { planTrip, WalkNetwork, type Graph } from './route'
import type { Job } from './trip'

// The client only reuses this worker for the same region and accessibility mode.
let graph: WalkNetwork | undefined
async function loadGraph(job: Job) {
  if (!job.graph) return
  const { url, date, nodes, edges } = job.graph
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) return
  const g: Graph = await response.json()
  if (g.date !== date || g.nodes.length !== nodes || g.edges.length !== edges) return
  return new WalkNetwork(g, job.avoidSteps)
}
self.onmessage = async ({ data: job }: MessageEvent<Job>) => {
  try {
    graph ??= await loadGraph(job).catch(() => undefined)
    const result =
      job.kind === 'trip'
        ? planTrip(job.items, job.settings, graph, (n, m) => self.postMessage({ progress: [n, m] }))
        : job.kind === 'nearby'
          ? graph?.distances(job.origin, job.targets)
          : graph?.path(graph.snap(job.origin), graph.snap(job.target))
    self.postMessage({ result, cached: !!graph })
  } catch {
    self.postMessage({ error: true })
  }
}

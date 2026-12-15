# Ranking performance in 0.2.0

Run the [benchmark](../scripts/benchmark.mjs) from the project root after `npm ci`. It loads [the same scoring and selection functions as the editor](../src/ranking.ts) through Vite. All synthetic records stay in memory. The test makes no data requests and writes no map assets.

```sh
node --expose-gc scripts/benchmark.mjs
```

## Method

The reference run used Node 24.22.3 on a shared Linux x64 host with a two-CPU quota and an 8 GiB container limit. Other work, including Chromium, was active on the host. The benchmark ran sequentially, with one 1,000-row warm-up followed by three measurements per size. The table gives the median of each column.

- **Score combination** times `combineSignals` over precomputed OSM, rarity and interest values. This isolates the arithmetic after evidence preparation.
- **Full selection** times `selectPlaces` on unique synthetic points with aliases and eight categories. It includes deduplication, scoring, explanations, sorting, spatial distribution and the selection of ten sights for the History and Photography profiles. The two timing columns overlap and should not be added.
- **Retained result** is the change in JavaScript heap use after garbage collection with the complete catalogue and selection still held. It excludes input creation and temporary allocations. Peak memory and the browser’s rendering buffers can be larger.

## Results

| Candidates | Score combination (ms) | Full selection (ms) | Retained result (MiB) |
| ---: | ---: | ---: | ---: |
| 1,000 | 3.40 | 40.57 | 0.68 |
| 10,000 | 11.09 | 1,211.13 | 6.58 |
| 50,000 | 92.20 | 8,193.05 | 32.82 |
| 100,000 | 242.64 | 9,465.50 | 65.61 |

## Targets and gaps

For this test, aim for a full selection under 50 ms at 1,000 candidates, under one second at 10,000 candidates and under 100 MiB of retained result memory at 100,000 candidates. The 1,000-row time and retained-memory goals passed. The 10,000-row run missed its target by 211 ms. The two largest runs took several seconds. Repeat under comparable load before interpreting differences between runs.

The full pass costs much more than combining existing scores. Large selections still run synchronously. Priorities are to reuse deduplicated catalogues across preference changes, benchmark a cancellable worker and measure input latency on physical phones. Each change should preserve selected IDs and ordering on fixed fixtures.

The [previous measurements](operations.md#measured-performance) describe 0.1.0 browser navigation and PDF downloads. They do not establish an equivalent ranking baseline. This CLI cannot quantify a speedup over 0.1.0, browser rendering, input latency, network transfer, export or route planning. Those require separate end-to-end measurements.

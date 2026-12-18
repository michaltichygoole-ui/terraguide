# Ranking performance

Run the [benchmark](../scripts/benchmark.mjs) from the project root after `npm ci`. It loads [the same scoring and selection functions as the editor](../src/ranking.ts) through Vite. All synthetic records stay in memory. The test makes no data requests and writes no map assets.

```sh
node --expose-gc scripts/benchmark.mjs
```

## Method

The reference run used Node 24.22.3 on a shared Linux x64 host with a two-CPU quota and an 8 GiB container limit. Other work, including Chromium, was active on the host. The benchmark ran sequentially, with one 1,000-row warm-up followed by three measurements per size. The table gives the median of each column.

- **Score combination** times `combineSignals` over precomputed OSM, rarity and interest values. This isolates the arithmetic after evidence preparation.
- **Full selection** times `selectPlaces` on unique synthetic points with aliases and eight categories. It includes deduplication, scoring, explanations, sorting, spatial distribution and the selection of ten sights for the History and Photography profiles. The two timing columns overlap and should not be added.
- **Retained result** is the change in JavaScript heap use after garbage collection with the complete catalogue and selection still held. It excludes input creation and temporary allocations. Peak memory and the browser’s rendering buffers can be larger.

## Original 0.2.0 run

| Candidates | Score combination (ms) | Full selection (ms) | Retained result (MiB) |
| ---: | ---: | ---: | ---: |
| 1,000 | 3.40 | 40.57 | 0.68 |
| 10,000 | 11.09 | 1,211.13 | 6.58 |
| 50,000 | 92.20 | 8,193.05 | 32.82 |
| 100,000 | 242.64 | 9,465.50 | 65.61 |

## Optimized selection

The selector evaluates profiles once per configuration and calculates distance only for proximity-based profiles. It looks up aliases in order and stops after the first matching place. All unique candidates still receive ratings and explanations.

The ranked catalogue feeds queues grouped by map cell, category and penalty factors. As the chosen set grows, members of one queue receive identical penalties. Only the highest remaining member of each queue can win the next slot. Ties use the original catalogue position. Manual entries have their own queues and visible pins are always included. The [regression test](../tests/ranking.test.ts) checks the selected IDs and scores from the old algorithm with 12,000 candidates.

For a fresh comparison, the [0.2.0 implementation](https://github.com/michaltichygoole-ui/terraguide/blob/a117b7e71d260bb1e23b1966624a131c97d7c618/src/ranking.ts) and the optimized implementation ran on the same fixtures in one Node 24.22.3 process. After a warm-up for each implementation, each fixture ran in the order old, new, new, old, old, new. Median full selection times on the shared two-CPU host were as follows.

| Candidates | Original (ms) | Optimized (ms) |
| ---: | ---: | ---: |
| 1,000 | 15.86 | 11.04 |
| 10,000 | 405.62 | 239.19 |
| 50,000 | 1,394.30 | 570.18 |
| 100,000 | 1,938.08 | 949.03 |

Machine load varied. Separate runs of the standard command gave 1,543 ms and 1,202 ms respectively at 100,000 candidates, with 65.61 MiB retained in both cases. The benefit varies with the distribution of candidates. A collection with a different penalty group for every entry still requires a full scan for each slot.

## Targets and gaps

For this test, aim for a full selection under 50 ms at 1,000 candidates, under one second at 10,000 candidates and under 100 MiB of retained result memory at 100,000 candidates. The original 0.2.0 run missed the 10,000-row target by 211 ms. Both implementations met the time goals in the fresh comparison, and both met the memory goal in standalone runs.

The full pass costs much more than combining existing scores. Large selections still run synchronously. Priorities are to reuse deduplicated catalogues across preference changes, benchmark a cancellable worker and measure input latency on physical phones. Each change should preserve selected IDs and ordering on fixed fixtures.

The [previous measurements](operations.md#measured-performance) describe 0.1.0 browser navigation and PDF downloads. They do not establish an equivalent ranking baseline. This CLI cannot quantify a speedup over 0.1.0, browser rendering, input latency, network transfer, export or route planning. Those require separate end-to-end measurements.

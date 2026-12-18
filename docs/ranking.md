# TerraGuide Score

[The ranking module](../src/ranking.ts) computes a 0–100 estimate in the browser. Version **TG-1.0** uses the same inputs offline. A score reflects the available evidence and the chosen interests. Visitor reviews, admission prices, accessibility and opening hours cannot be inferred from it.

## Evidence and calculation

| Signal | Weight | Interpretation |
| --- | ---: | --- |
| International or national recognition | 20 | Selected Wikidata P1435 designations. A World Heritage component is distinguished from a site association. No inference from proximity. |
| Readership | 20 | English Wikipedia article views over 12 complete months, scaled by log(1 + views) and capped at the snapshot’s 95th percentile. This measures online interest. |
| Languages | 15 | Wikipedia article links in Wikidata, logarithmic up to 120 editions. Other Wikimedia projects and fragment links are excluded. |
| Cultural designation | 15 | Selected P1435 heritage designations. Only one of the two designation signals contributes per place. |
| OSM prominence | 10 | Logarithmic transformation of the vector tile’s display rank where available. |
| Local rarity | 10 | Lower frequency of similar places in the current candidate set raises this signal. |
| Personal interests | 10 | Mean fit across distinct specialist profiles. The general profile leaves the base score unchanged. |

Missing signals have no weight. Measured zeroes count. If readership is available, the language weight drops to 11.25 to reduce overlap. Let W be the effective general weight and S the weighted sum of the available 0–100 signals. The general score is the rounded value of `(S + prior × P) / (W + P)`, where `P = 0.4 × (90 − W)`. The prior starts at 63 for editorial records or 43 for tile records, with up to six additional points for category and sparse coverage. Personalization blends 90% general score and 10% profile fit. Completeness and confidence express nominal and effective coverage of the 90 general points. Neither is a probability.

## How places reach the map

The selector deduplicates IDs and nearby multilingual aliases. It favors curated descriptions, applies template preferences and lowers priority for generic names. The five default score cutoffs are 0, 30, 50, 70 and 85. Strict mode excludes lower scores from automatic selection. Otherwise lower scores may appear as **Local picks**. Manual pins remain eligible below the cutoff and may exceed the count limit. Hidden points remain in the catalogue.

A spatial grid and optional category penalties reduce repetition. The count estimate accounts for radius, label lengths, symbol size, illustrations, density and a logical map frame independent of DPI. Selection order can differ from score order. Incomplete coverage can overstate local rarity. The accessible profile currently favors proximity to the map center. Verify access at the destination.

## Sources and refresh

The [snapshot](../src/ranking-evidence.json), checked on 15 December 2026, contains 101 [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) records and 91 complete English [Wikimedia Pageviews](https://dumps.wikimedia.org/other/pageviews/readme.html) series for December 2025 through November 2026. Both datasets use [CC0](https://creativecommons.org/publicdomain/zero/1.0/). See [source revisions](attractions.md) and [OSM and tile attribution](../ATTRIBUTION.md). English readership favors English-language audiences. Incomplete series, missing articles and places without linked records have no readership signal.

To rebuild, stage reviewed Wikidata Special:EntityData JSON files named `QID.json` in one directory and [monthly Pageviews responses](https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/Prague_Castle/monthly/2025120100/2026113000) named `QID.views.json` in another. Use the exact English article title from each entity and the 12 complete months preceding the check date. Omit incomplete series. Cache responses and respect Wikimedia usage limits. Run the [offline compiler](../scripts/ranking.mjs) from the project root and review its output before replacing the snapshot.

```sh
node scripts/ranking.mjs "$ENTITIES" "$PAGEVIEWS" 2026-12-15 > ranking-candidate.json
```

After updating the snapshot, run `npm test -- tests/ranking.test.ts tests/sights.test.ts`. Normal builds and map views issue no requests to Wikimedia.

## Scheduled evidence updates

On the 7th of each month at 03:41 UTC the [supplement workflow](../.github/workflows/refresh-supplements.yml) fetches each referenced Wikidata item once, then requests the preceding twelve complete months for eligible English Wikipedia titles. Requests run sequentially with a one-second pause. A rate-limit response stops the job. A missing article or incomplete series leaves readership unknown. A regressing Wikidata revision, malformed retained series or absence of all annual series stops packaging.

Run `python -m scripts.refresh ranking` from the repository root with Python 3.12 and Node.js 24 to prepare the same update locally. The script runs the existing offline compiler. Compare the candidate and the published snapshot, including article identities, designation changes, coverage and score effects. Use the [review process](mobility.md#automatic-refresh-and-review) to promote a checked update. Raw source responses remain in temporary storage. Recalculation of individual scores stays in the browser.

# roughlogic.com Specification v2014 -- Compost C:N Blend Ratio (`calc-agriculture.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group L, beside `hay-needed`; no new dependency.
>
> **The gap.** The website ranker answered "compost ratio" with `dilution` and a compression-ratio calculator. Nothing blended composting feedstocks to a carbon-to-nitrogen target.

## 1. The tile: `compost-cn-blend`

| | |
|---|---|
| Inputs | per ingredient: nitrogen (% dry weight), C:N, moisture %; `target_cn` (default 30); `amount1_lb` (default 100) |
| Ratio | `Q2/Q1 = N1 (R - R1)(100 - M1) / [N2 (R2 - R)(100 - M2)]` (Cornell Waste Management Institute two-ingredient balance, dry-matter basis) |
| Checks | blend moisture against 50-60%, and the blend C:N recomputed from dry-matter C and N (equals the target) |
| Guards | N 0-20%; C:N > 0; moisture 0-<100%; amount > 0; target strictly between the two ingredients' C:N |

## 2. Worked example

Grass clippings (3.4% N, C:N 17, 82% moisture) with dry leaves (0.9%, 54, 38%) to C:N 30: 795.6 / 1,339.2 = 0.594 lb of leaves per lb of clippings, 59.4 lb per 100 lb; blend moisture 65.6% (too wet).

## 3. Tests

`test/unit/calc-agriculture-compost-cn-blend.test.js` (hand-worked ratio, the dry equal-N lever rule both ways round, guards); a bounds pin; a worked-example row; six search aliases.

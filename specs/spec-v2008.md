# roughlogic.com Specification v2008 -- Grass Seed for a Lawn (`calc-farmproduction.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group L, beside `lawn-fertilizer-rate`, no new dependency.
>
> **The gap.** The website ranker answered "how much grass seed do i need" with `seed-rate` (a row-crop planting
> population), `plug-tray-cell-count`, and `liquefaction-screening`, all at a weak score. Nothing sized lawn seed.

## 1. The tile: `lawn-seed-rate`

```
applied rate (lb / 1,000 sq ft) = seeding rate x share of full rate / 100
seed (lb)                       = applied rate x area_ft2 / 1,000
lb per acre                     = applied rate x 43.56
bags                            = ceil(seed / bag weight)
```

The seeding rate is an **input** because extension services publish new-lawn ranges that differ by source and
cultivar: Kentucky bluegrass about 1.5 to 3 lb per 1,000 sq ft (Purdue 1.5-2, Ohio State 2-3), tall fescue about 6 to
10 (Purdue 6-9, Ohio State 8-10), perennial ryegrass about 4 to 8 (Penn State 4-5), fine fescue about 4 to 5
(University of Maryland). The share of the full rate is an input because overseeding a thin lawn takes about half
(University of Nebraska-Lincoln Extension; Missouri Botanical Garden).

Refused: area not positive or over 10,000,000 sq ft; rate not positive or above 20; share not in (0, 100]; bag not
in (0, 100] lb.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| New tall fescue lawn | 5,000 sq ft, 7 lb, 100% | 35 lb, 7 five-lb bags, 304.9 lb/acre |
| Overseed bluegrass | 8,000 sq ft, 2 lb, 50% | 8 lb |
| Exact bag count | 25 lb in 5-lb bags | 5 bags (no extra) |

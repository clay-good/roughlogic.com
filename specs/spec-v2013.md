# roughlogic.com Specification v2013 -- Hay Needed for the Winter (`calc-agriculture.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group L, beside `hay-dry-matter`; no new dependency.
>
> **The gap.** The website ranker answered "how many bales of hay do i need" with `hay-dry-matter`, which converts one bale's moisture but never counts bales for a herd.

## 1. The tile: `hay-needed`

| | |
|---|---|
| Inputs | `head`, `body_weight_lb`, `intake_pct` (dry matter, % of body weight, default 2.5), `days`, `bale_weight_lb`, `moisture_pct` (default 12), `waste_pct` (default 15) |
| Dry matter | per head per day = body weight x intake%; total = head x that x days |
| Bales | `ceil(total / (bale weight x (1 - moisture) x (1 - waste)) - 1e-9)`; also tons as fed and bales a week |
| Inputs, not constants | intake (about 2 to 2.5% for beef cows and horses) and waste (10 to 40%) vary by animal, ration, storage, and feeder, so both are entered with extension-typical defaults |
| Guards | head, weight, bale weight > 0; intake 0-5%; days 0-3,650; moisture 0-<100%; waste 0-90% |

## 2. Worked example

10 cows at 1,200 lb, 2.5%, 180 days: 54,000 lb dry matter. A 1,200 lb bale at 12% holds 1,056 lb; with 15% waste, 60.16 -> 61 bales, 36.1 tons as fed.

## 3. Tests

`test/unit/calc-agriculture-hay-needed.test.js` (hand-worked values, exact-fit rounding, the waste ratio, guards); a bounds pin; a worked-example row; six search aliases.

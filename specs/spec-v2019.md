# roughlogic.com Specification v2019 -- Hose Fill Time (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group G, beside `debt-payoff-time`; no new dependency.
>
> **The gap.** "How long to fill a pool with a hose" ranked `backflow` first and "gallons per minute from a garden hose" a fire-sprinkler demand. `water-supply-duration` divides a volume by a known gpm, but nothing measured a hose's gpm. A pipe-flow formula overstates a hose bib badly, so the tile measures instead: the bucket test.

## 1. The tile: `hose-fill-time`

| | |
|---|---|
| Inputs | `volume_gal` (20,000), `bucket_gal` (5), `bucket_seconds` (30), `hoses` (1), `water_cost_per_1000_gal` (0 = skip) |
| Math | gpm = bucket / seconds x 60 x hoses; minutes = volume / gpm; cost = volume / 1,000 x rate |
| Guards | volume, bucket, seconds > 0; hoses a whole number 1-20; rate >= 0; flow over 500 gpm refused as a typo |

## 2. Worked example

5 gal in 30 s = 10 gpm; a 20,000-gallon pool takes 2,000 minutes, 33.3 hours.

## 3. Tests

`test/unit/calc-cross-hose-fill-time.test.js` (hand-worked pool and hot-tub cases, hoses and cost); a bounds pin; a worked-example row; 6 search aliases, plus 12 for existing tiles from the same probe (pressure head, psi to bar, acres and miles, break-even, moisture in air, furnace propane and therms, hourly rate to charge).

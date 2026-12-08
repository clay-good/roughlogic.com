# roughlogic.com Specification v2040 -- Trip Time and Speed Needed to Arrive on Time (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group G, beside `mileage-cost` and `fuel-economy-fillup`, no new dependency.
>
> **The gap.** The website ranker answered "how fast can i drive to get there on time" with `vfd-energy-savings`.
> The catalog had braking, sight distance and hours-of-service math, but no plain distance-speed-time trip tile.

## 1. The tile: `trip-time-speed`

```
drive minutes = distance / average speed x 60;   total = drive + stopped minutes
speed needed  = distance / ((minutes available - stopped minutes) / 60)    (only when a deadline is entered)
```

Refused: distance not in (0, 100,000] mi; speed not in (0, 1,000] mph; negative stops or deadline; a deadline not
longer than the stops.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 120 mi, 60 mph, 15 min stops | 135 min (2 h 15 min) |
| Deadline | same, 120 min available | needs 68.57 mph; late by 15 min at 60 |
| Speeding saves little | 60 mi at 70 vs 60 mph | 8.57 min |

Reference suite: `test/unit/calc-cross-trip-time-speed.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

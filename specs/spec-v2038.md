# roughlogic.com Specification v2038 -- Inverter Size and Battery Current (`calc-reliefpower.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group A, beside `generator-battery-hybrid-fuel` and the battery tiles, no new dependency.
>
> **The gap.** The website ranker answered "what size inverter for my rv" with `pv-inverter-ratio` (a solar
> DC:AC loading ratio). The catalog sizes generators, battery banks and the battery-to-inverter cable, but never
> the inverter itself or the DC current it pulls.

## 1. The tile: `inverter-sizing`

```
surge W      = running W - largest running W + largest starting W
continuous W = running W x (1 + headroom % / 100)
DC A         = AC W / (battery V x efficiency % / 100), at the running load and at the surge
```

Refused: running load not in (0, 1,000,000] W; largest running W negative or above the running load; largest
starting W below its running W; headroom not in [0, 100]%; battery voltage not in (0, 1,500] V; efficiency not in
(1, 100]% (a fraction like 0.9 is refused).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 1,350 W running, fridge 150 W / 600 W start, 25%, 12 V, 90% | 1,687.5 W continuous, 1,800 W surge, 125 A / 166.7 A DC |
| 48 V | 3,000 W, 1,500 / 4,500 W, 0%, 48 V, 100% | 6,000 W surge, 62.5 A |

Reference suite: `test/unit/calc-reliefpower-inverter-sizing.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

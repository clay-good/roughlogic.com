# roughlogic.com Specification v2034 -- How Long Hot Water Lasts in a Shower (`calc-plumbing.js`, Group B, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group B, beside `household-water-use` and `water-heater-recovery`, no new dependency.
>
> **The gap.** The website ranker answered "how long does hot water last in the shower" and "how many showers can my
> water heater handle" with `tankless-gpm`. Nothing turned a tank, its setting and the inlet temperature into minutes.

## 1. The tile: `shower-hot-water-time`

```
hot share  = (shower - cold) / (tank - cold);   hot gpm = shower gpm x hot share
usable gal = tank x usable %   (about 70%; the first-hour rating is the tested figure)
minutes    = usable gal / (hot gpm - recovery gph / 60)   (unlimited when recovery keeps up)
showers    = minutes / shower length;  full showers = floor
```

Refused: tank not in (0, 1,000] gal; cold not in [32, 100) F; shower not in (cold, 120] F; tank setting not in
[shower, 180] F; flow not in (0, 10] gpm; usable not in (0, 100]%; recovery not in [0, 500] gph; shower length not in
(0, 120] min.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 50 gal, 120 F tank, 50 F inlet, 105 F at 2 gpm, 70%, no recovery | 22.27 min, 2 full 8-min showers |
| Recovery | 20 gph | 28.27 min |
| Fast recovery | 200 gph | recovery keeps up |

Reference suite: `test/unit/calc-plumbing-shower-hot-water-time.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

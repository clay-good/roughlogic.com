# roughlogic.com Specification v2051 -- Turkey Thawing Time (`calc-kitchen.js`, Group O, 1 New Tile)

> **Status: CUT 2026-12-12 (proposed 2026-12-08, landed 2026-12-08, removed 2026-12-12 by `spec-v2056`). Single-tile spec.**
> Out of scope: home turkey thawing is not a trade. Original text preserved below.
> Group O, beside the Plank-equation
> Refrigerated Thawing Time tile in `calc-kitchen.js`; no new dependency.
>
> **The gap.** "How long to thaw a 20 lb turkey" found no calculator at the agent door, and the website sent it
> to `thaw-time`, a heat-transfer model that needs the product's dimension, density, latent heat and two
> conductivities. Nothing took a turkey's weight and gave the USDA thawing time.

## 1. The tile: `turkey-thaw-time`

```
fridge_days = weight_lb / 5  to  weight_lb / 4     (USDA FSIS: about 24 hours per 4 to 5 lb, at 40 F or below)
plan_days   = ceil(weight_lb / 4)                   (whole days before cooking)
cold_water_hours = weight_lb x 0.5                  (USDA FSIS: about 30 minutes per lb, water changed every 30 minutes)
```

Refused: a blank weight (nothing is defaulted), a weight of 0 or less, a weight above 60 lb.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 20 lb | 4 to 5 days (120 hr) in the refrigerator; start 5 days ahead; 10 hr in cold water |
| Round-up | 15 lb | 3 to 3.75 days; start 4 days ahead; 7.5 hr |
| Exact multiple | 12 lb | start 3 days ahead, not 4 |

Reference suite: `test/unit/calc-kitchen-turkey-thaw-time.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

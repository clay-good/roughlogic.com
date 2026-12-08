# roughlogic.com Specification v2044 -- Pond Liner Size (`calc-plumbing.js`, Group M, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group M, beside `aquarium-volume`, no new dependency.
>
> **The gap.** The website ranker answered "how much liner for a pond" with `duct-wrap-takeoff`. No tile sized a
> flexible pond liner.

## 1. The tile: `pond-liner-size`

```
liner side = pond side + 2 x deepest depth + 2 x edge overlap;   area = length x width
```

Refused: sides not in (0, 1,000] ft; depth not in (0, 50] ft; overlap not in [0, 10] ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 10 x 8 ft, 2 ft deep, 1 ft overlap | 16 x 14 ft, 224 sq ft |

Reference suite: `test/unit/calc-plumbing-aquarium-pond.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

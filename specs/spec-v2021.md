# roughlogic.com Specification v2021 -- Lime Product Rate from a Soil Test (`calc-farmproduction.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group L, beside `lawn-fertilizer-rate` and `lawn-seed-rate`, no new dependency.
>
> **The gap.** "How much lime for my lawn" had no calculator. A soil test states its lime recommendation for lime of
> 100% neutralizing value; the bag on the shelf is not 100%, and nothing converted one to the other.

## 1. The tile: `lime-rate`

```
product (tons/acre)         = recommendation (tons/acre at 100%) / (neutralizing value % / 100)
product (lb / 1,000 sq ft)  = product tons/acre x 2,000 / 43.56
product (lb)                = lb per 1,000 sq ft x area_ft2 / 1,000
bags                        = ceil(product lb / bag weight)
```

The neutralizing value is whatever the lab and the bag call it: ECCE, ENV, RNV or CCE. Labs may base the
recommendation on an assumed value below 100% (MSU P3762), so the soil-test report governs.

Refused: recommendation not positive or above 10 tons/acre; neutralizing value not positive or above 120%; area not
positive or over 10,000,000 sq ft; bag not in (0, 100] lb.

## 2. Verification

| What | Input | Result | Source |
| --- | --- | --- | --- |
| Cornell NRCCA PO 42 | 1.5 tons/acre, ENV 70.3 | 2.1 tons/acre | published example |
| MSU P3762 | 2 tons/acre, RNV 75 | 2.67 tons/acre | published example |
| MSU P3762 | 2 tons/acre, RNV 66 | 3.03 tons/acre | published example |
| Default | 2 tons/acre, 80%, 5,000 sq ft | 2.5 tons/acre, 114.8 lb per 1,000 sq ft, 574 lb, 12 bags | arithmetic |

Reference suite: `test/unit/calc-farmproduction-lime-rate.test.js`. Bounds pin: `bounds-fuzzer.test.js` spec-v2021.

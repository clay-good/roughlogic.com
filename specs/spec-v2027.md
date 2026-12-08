# roughlogic.com Specification v2027 -- Round Bale Weight (`calc-agriculture.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group L, beside `hay-dry-matter` and `hay-needed` (both take the bale weight as an input), no new dependency.
>
> **The gap.** The website ranker answered "how much does a bale of hay weigh" with `hay-dry-matter` and `hay-needed`,
> which need the weight as an input. Nothing turned a bale's size into its weight.

## 1. The tile: `round-bale-weight`

```
volume (ft^3)   = pi x (diameter / 2)^2 x width
dry matter (lb) = volume x dry-matter density (9 loose to 12 very tight lb/ft^3; 10 default)
as fed (lb)     = dry matter / (1 - moisture / 100)
total           = as fed x bales
```

The method and the density range are Penn State Extension's and University of Missouri Extension's. Density is an
input because it varies with the baler and is usually overestimated.

Refused: width or diameter not in (0, 10] ft; density not in (0, 30] lb/ft^3; moisture not in [0, 100); bales not a
whole number from 1 to 100,000.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 4 ft wide x 5 ft, 10 lb/ft^3, 15% | 78.54 ft^3, 785 lb DM, 924 lb as fed |
| Extension volume | 5 ft wide x 4 ft, 12 lb/ft^3, 0% | 62.83 ft^3, 754 lb DM |
| As-fed restatement | 1,080 lb DM at 15% | 1,270.6 lb as fed (Penn State's 1,270) |

Reference suite: `test/unit/calc-agriculture-round-bale-weight.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

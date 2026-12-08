# roughlogic.com Specification v2026 -- Attic Insulation R-Value to Add (`calc-hvacservice.js`, Group C, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group C, beside `air-purifier-cadr`, no new dependency.
>
> **The gap.** The website ranker answered "what r value do i need in my attic" with `duct-heat-gain`,
> `assembly-r-value`, and `pearson-correlation`. Nothing gave the R-value an attic should have.

## 1. The tile: `attic-insulation-r-value`

ENERGY STAR "Recommended Home Insulation R-Values" (retrofit levels for existing wood-framed homes, based on the 2021
IECC Table R402.1.3):

| Zone | Attic, uninsulated | Attic, over 3-4 in | Floor |
| --- | --- | --- | --- |
| 1 | R30 | R25 | R13 |
| 2 | R49 | R38 | R13 |
| 3 | R49 | R38 | R19 |
| 4A, 4B | R60 | R49 | R19 |
| 4C, 5, 6 | R60 | R49 | R30 |
| 7, 8 | R60 | R49 | R38 |

```
inches to add = R to add / product R per inch     (optional, bag label)
settled cu ft = area x inches / 12               (optional)
```

The ICC code text refused automated reads; the tile cites ENERGY STAR's published table, which names its IECC basis.
New construction follows the adopted energy code.

Refused: an unlisted zone or existing condition; R per inch not in (0, 8]; area not in (0, 100,000] sq ft.

## 2. Verification

Every table cell is pinned in `test/unit/calc-hvac-reference.test.js` (spec-v2026); zone 2 over 3-4 in at R2.5 per
inch is 15.2 in, 1,266.7 cu ft for 1,000 sq ft. Bounds pin: `bounds-fuzzer.test.js`.

# roughlogic.com Specification v2022 -- Air Purifier Size (CADR for a Room) (`calc-hvacservice.js`, Group C, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group C, beside `bath-exhaust-fan-sizing` and `range-hood-cfm`, no new dependency.
>
> **The gap.** The website ranker answered "what size air purifier for my room" with `adpi-diffuser-selection`,
> `battery-vent-max-current`, and `combustion-air`. Nothing sized a portable air cleaner.

## 1. The tile: `air-purifier-cadr`

```
minimum CADR (cfm)   = 0.65 x area_ft2 x ceiling_ft / 8
air changes / hour   = CADR x 60 / (area x ceiling)        -> 4.875 at the minimum
unit coverage (sq ft) = unit CADR / 0.65 x 8 / ceiling
units needed         = ceil(minimum CADR / unit CADR)
```

EPA's table ("Portable Air Cleaner Sizing for Particle Removal") is 65, 130, 195, 260, 325 and 390 cfm for 100 to
600 sq ft, "calculated based on an 8-foot ceiling", with a higher CADR advised for higher ceilings. The ceiling / 8
scaling is this calculator's: it holds the table's implied air changes. The unit's CADR is optional.

Refused: area not positive or over 5,000 sq ft; ceiling outside 6 to 30 ft; a unit CADR not in (0, 2,000] cfm.

## 2. Verification

| What | Input | Result | Source |
| --- | --- | --- | --- |
| EPA table, all six rows | 100 to 600 sq ft, 8 ft | 65 to 390 cfm | published table |
| Tall ceiling | 300 sq ft, 12 ft | 292.5 cfm, same 4.875 ACH | arithmetic |
| Unit check | 600 sq ft, 200 cfm unit | 2.5 ACH, covers 307.7 sq ft, 2 units | arithmetic |

Reference suite: `test/unit/calc-hvac-reference.test.js` (spec-v2022). Bounds pin: `bounds-fuzzer.test.js`.

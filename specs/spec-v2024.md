# roughlogic.com Specification v2024 -- Wire Weight (Bare Copper or Aluminum) (`calc-elecdesign.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group A, beside `conductor-size-for-amps`, no new dependency.
>
> **The gap.** The website ranker answered "how much does copper wire weigh" with `solder-joint-quantity`,
> `rebar-tie-wire`, and `wire-ampacity`. Nothing weighed a conductor.

## 1. The tile: `wire-weight`

```
lb per 1,000 ft = cmil x pi/4 x 1e-6 x 12,000 x density (lb/in^3)
                  copper 8.89 g/cm^3 (NBS Handbook 100); aluminum 1350 2.705 g/cm^3 (ASTM B231/B400)
stranded (Class B) = solid x 1.02 (NBS Handbook 100 Table 17)
weight (lb)     = lb per 1,000 ft x length / 1,000 x conductors
```

Sizes: 18 AWG to 4/0, 250 to 1,000 kcmil, at the standard circular mils. Bare metal only; insulation and jacket
weight come from the cable's spec sheet.

Refused: an unlisted size, metal or construction; length not in (0, 1,000,000] ft; conductors not a whole number
from 1 to 100.

## 2. Verification

| What | Input | Result | Source |
| --- | --- | --- | --- |
| Solid copper | 10, 8, 4, 1/0, 4/0 AWG | 31.42, 49.98, 126.3, 319.7, 640.5 lb/1,000 ft | NBS Table 5 (31.43, 49.98, 126.3, 319.5, 640.5) |
| Class B stranded copper | 8 AWG to 1,000 kcmil | within 0.2% | NBS Table 17 (51.0 ... 3,086) |
| Aluminum 4/0 | solid | 194.9 lb/1,000 ft | ASTM B400 0.0975 lb/in^3: 194.4 |

Reference suite: `test/unit/calc-elecdesign-wire-weight.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

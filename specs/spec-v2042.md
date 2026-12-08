# roughlogic.com Specification v2042 -- Home Solar Savings and Payback (`calc-cross.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group A solar, rendered in `calc-cross.js` beside `upgrade-roi`, no new dependency.
>
> **The gap.** The website ranker answered "how long to pay back solar panels" with `pv-interconnection-busbar`
> and "how much can i save with solar" with `window-film-shgc`. `pv-energy-yield` estimates kWh and `upgrade-roi`
> needs the yearly saving typed in; nothing joined them with degradation and rate change.

## 1. The tile: `solar-payback`

```
year-1 kWh = kW x peak sun hours x 365 x performance ratio;   net cost = kW x 1,000 x $/W x (1 - incentive %)
year y     = year-1 kWh x (1 - degradation)^(y-1) x rate x (1 + escalation)^(y-1)
payback    = the interpolated year the running total reaches net cost (null if not within the years counted)
```

Refused: size not in (0, 1,000] kW; sun hours not in (0, 10]; ratio not in (0, 1]; $/W not in (0, 20]; incentive
not in [0, 100)%; rate not in (0, 2] $/kWh; escalation not in [-10, 20]%; degradation not in [0, 5]%; years not a
whole number 1 to 50.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 7 kW, 4.5 h, 0.77, $3/W, $0.16, +2.5%/yr, -0.5%/yr, 25 yr | 8,853 kWh, $21,000, 13.12 yr, $45,298 |
| Flat | 5 kW, 5 h, 0.8, $2/W, 30% incentive, $0.20, 0, 0 | 7,000 / 1,460 = 4.79 yr |

Reference suite: `test/unit/calc-cross-solar-payback.test.js` (closed-form geometric sum). Bounds pin: `bounds-fuzzer.test.js`.

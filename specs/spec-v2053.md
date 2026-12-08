# roughlogic.com Specification v2053 -- Air Conditioner Energy Use (`calc-hvacservice.js`, Group C, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** Group C, beside the attic insulation and
> air purifier tiles in `calc-hvacservice.js`; no new dependency.
>
> **The gap.** "How many kwh does a 3 ton ac use per day" found no calculator at the agent door. Appliance Energy
> Cost takes watts from a label; SEER and EER Conversion needs a rating to convert. Nothing took an air
> conditioner's size in tons.

## 1. The tile: `ac-energy-use`

```
kW = tons x 12,000 / (SEER2 x 1,000)        (SEER2 in Btu/Wh, 10 CFR 430 Subpart B App. M1)
kWh/day = kW x run hours;  kWh/month = kWh/day x 30;  cost = kWh x cents / 100
```

Defaults: 13.4 SEER2 (the federal minimum for a split system made since 2023, 10 CFR 430.32(c)), 8 run hours a day,
no rate (cost skipped). Refused: a blank size, and any value outside its stated range.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 3 tons, 13.4, 8 hr, 17 cents | 2.69 kW; 21.5 kWh/day ($3.65); 645 kWh/month ($109.61) |
| Round numbers | 2 tons, 16, 10 hr | 1.5 kW; 15 kWh/day |

Reference suite: `test/unit/calc-hvacservice-ac-energy-use.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

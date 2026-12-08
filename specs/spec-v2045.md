# roughlogic.com Specification v2045 -- How Many People a Boat Can Carry (`calc-mechanic.js`, Group K, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group K marine, beside `hull-speed` and `hull-displacement`, no new dependency.
>
> **The gap.** The website ranker answered "how many people can my boat hold" with `heavy-object-floor-load` and
> `tagline-force`. The catalog had hull speed and displacement but not the Coast Guard persons capacity.

## 1. The tile: `boat-persons-capacity` (33 CFR 183.41, read on eCFR 2026-12-08)

```
persons capacity lb = max weight capacity (plate, 183.35) - motor and controls - dry battery - full portable tank
persons             = round((lb + 32) / 141), one-half rounds up                              (183.41(b))
```

Refused: capacity not in (0, 20,000] lb; negative machinery weights; machinery that uses up the whole capacity.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 1,100 lb, 250 motor, 50 battery | 800 lb, 6 persons |
| Rounding | 743.5 / 742.5 lb | 6 / 5 persons |
| Portable tank | 600, 100 motor, 40 tank | 460 lb, 3 persons |

Reference suite: `test/unit/calc-mechanic-boat-persons-capacity.test.js`. CFR heading recorded in
`test/fixtures/cfr-verified.json`. Bounds pin: `bounds-fuzzer.test.js`.

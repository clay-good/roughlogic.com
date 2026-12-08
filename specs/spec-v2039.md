# roughlogic.com Specification v2039 -- Leaky Faucet Water Waste (`calc-plumbing.js`, Group B, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group B, beside `household-water-use` and `shower-hot-water-time`, no new dependency.
>
> **The gap.** The website ranker answered "how much does a leaky faucet waste" with `cross-connection-air-gap`.
> No tile turned a drip count into gallons.

## 1. The tile: `faucet-drip-waste`

```
gal/day  = drips per minute x mL per drip x 1,440 / 3,785.41 x leaks
gal/year = gal/day x 365;   cost = gal/year / 1,000 x water-and-sewer price
```

Source: USGS Water Science School drip calculator, 1/4 mL per drip (15,140 drips per gallon). Refused: drips not in
(0, 600] per minute; drip volume not in (0, 5] mL; leaks not a whole number 1 to 1,000; price not in [0, 1,000].

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| USGS figure | 1 drip/min | 34.7 gal/year |
| Example | 10 drips/min, 0.25 mL, 1 faucet, $12/kgal | 347 gal/year, $4.17 |

Reference suite: `test/unit/calc-plumbing-faucet-drip-waste.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

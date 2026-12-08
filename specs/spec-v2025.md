# roughlogic.com Specification v2025 -- Gas Mileage (MPG) from a Fill-Up (`calc-cross.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group G, beside `mileage-cost` (which takes mpg as an input), no new dependency.
>
> **The gap.** The website ranker answered "what mpg am i getting" with `def-consumption`, `fuel-range`, and
> `fuel-surcharge`, all at a score of 2. Nothing turned a fill-up into mpg.

## 1. The tile: `fuel-economy-fillup`

```
mpg           = miles since the last full fill-up / gallons to refill
L / 100 km    = 100 x 3.785411784 / 1.609344 / mpg = 235.2146 / mpg
km / L        = mpg x 1.609344 / 3.785411784
cost per mile = price per gallon / mpg        (only with a price)
```

The full-tank method is fueleconomy.gov's ("My MPG"); the gallon and mile are exact (NIST Handbook 44 Appendix C).

Refused: miles not in (0, 10,000]; gallons not in (0, 500]; a price not in (0, 50] $/gal (blank skips cost).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 300 mi, 12 gal | 25 mpg, 9.41 L/100 km, 10.63 km/L |
| 10 L/100 km | 235.2146 mi, 10 gal | 23.52 mpg, 10.00 L/100 km |
| Cost | 350 mi, 10 gal, $3.50 | 35 mpg, $35.00 a tank, $0.100 a mile |

Reference suite: `test/unit/calc-cross-fuel-economy-fillup.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

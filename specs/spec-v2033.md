# roughlogic.com Specification v2033 -- Window and Insulation Upgrade Savings and Payback (`calc-hvacsystems.js`, Group C, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group C, beside `degree-day-energy` and `building-ua`, no new dependency.
>
> **The gap.** The website ranker answered "how much will new windows save" with `rough-opening-size`.
> `degree-day-energy` prices a whole-building UA, so comparing an upgrade meant computing two UAs by hand.

## 1. The tile: `envelope-upgrade-savings`

```
heat saved (Btu)  = area x (U old - U new) x HDD x 24
fuel saved        = heat / (efficiency x Btu per unit);   heating $ = fuel x price
cooling kWh saved = area x (U old - U new) x CDD x 24 / SEER / 1,000;   cooling $ = kWh x rate
payback           = project cost / (heating $ + cooling $)   (none when the cost is 0)
```

Degree-day conduction only; solar heat gain and air leakage are named as not counted.

Refused: area not in (0, 1,000,000] sq ft; old U not in (0, 5]; new U not in (0, old U); HDD not in [0, 20,000];
CDD not in [0, 10,000]; efficiency not in (0, 6]; fuel price not in [0, 1,000]; Btu per unit not in (0, 10,000,000];
SEER not in (0, 40]; rate not in [0, 10]; cost not in [0, 100,000,000].

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 150 sq ft, U 1.1 -> 0.30, 5,000 HDD, 1,000 CDD, 80% gas $1.40/therm, SEER 14 $0.16/kWh, $9,000 | 180 therms ($252) + 205.7 kWh ($32.91) = $284.91/yr; 31.6 yr |
| Heat pump | COP 2.5, 3,412 Btu/kWh | 1,688.16 kWh of heating saved |
| No cost | $0 | no payback |

Reference suite: `test/unit/calc-hvacsystems-envelope-upgrade-savings.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

# roughlogic.com Specification v2029 -- Battery Charge Time (`calc-mechanic.js`, Group K, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group K, beside `reserve-capacity-amp-hours`, no new dependency.
>
> **The gap.** The website ranker answered "how long to charge a car battery" with `ev-charge-cost` and
> `ev-charge-time`, which take an EV's kWh and an AC Level 2 charger. Nothing charged a 12 V battery from a
> charger's amps.

## 1. The tile: `battery-charge-time`

```
Ah to replace    = capacity x (target% - start%) / 100
Ah from charger  = Ah to replace / (efficiency / 100)
hours            = Ah from charger / charger amps
```

Charge (coulombic) efficiency is an input: about 85% for lead acid and better than 99% for lithium-ion (Battery
University BU-808c). The note states the lead-acid absorption taper above about 80% (BU-403).

Refused: capacity not in (0, 10,000] Ah; start not in [0, 100]; target not above start or above 100; charger not in
(0, 1,000] A; efficiency not in (0, 100].

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 100 Ah, 50% to 100%, 10 A, 85% | 50 Ah back, 58.8 Ah from the charger, 5.88 h |
| Lossless | same at 100% | 5.00 h |
| Lithium | same at 99% | 5.05 h |

Reference suite: `test/unit/calc-mechanic-battery-charge-time.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

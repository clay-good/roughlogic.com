# roughlogic.com Specification v2035 -- LED Series Resistor (`calc-stage.js`, Group N, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group N, beside `led-tape-run` and `led-tape-max-run`, no new dependency.
>
> **The gap.** The website ranker answered "what resistor do i need for an led" with `led-video-wall`. `ohms-law` solves
> one relation but does not subtract the forward voltages, pick a standard part, or size its wattage.

## 1. The tile: `led-resistor`

```
R exact    = (supply - n x Vf) / I
R standard = next IEC 60063 E12 value at or above R exact
I actual   = (supply - n x Vf) / R standard;   P = I^2 x R standard
rating     = next of 1/8, 1/4, 1/2, 1, 2, 3, 5, 10 W at or above 2 P
```

Refused: supply not in (0, 1,000] V; Vf not in (0, 50] V; current not in (0, 10,000] mA; LEDs not a whole number
1 to 100; n x Vf not below the supply.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 12 V, 2.0 V, 20 mA, 1 LED | 500 exact, 560 ohms, 17.86 mA, 1/2 W |
| Three in series | n = 3 | 330 ohms, 1/4 W |
| Decade boundary | 5 V, 3.2 V | 90 exact -> 100 ohms |

Reference suite: `test/unit/calc-stage-led-resistor.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

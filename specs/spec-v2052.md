# roughlogic.com Specification v2052 -- Solar Panels to Recharge a Battery (`calc-elecdesign.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** Group A, beside Circuit Capacity in Watts
> in `calc-elecdesign.js`; no new dependency.
>
> **The gap.** "How many solar panels to charge a 100ah battery" found no calculator at the agent door. The website
> sent it to PV Array Size, which sizes from a target annual energy, not from a battery.

## 1. The tile: `solar-panels-for-battery`

```
energy_wh = Ah x V x DoD / charge efficiency
array_w   = energy_wh / (days x peak-sun-hours x performance ratio)
panels    = ceil(array_w / panel W);  controller_a = panels x panel W / V
```

Stand-alone PV sizing by daily energy balance after IEEE 1562, by name. Defaults: 12 V, 50% DoD, 0.85 charge
efficiency, 100 W panels, 4 peak-sun-hours, 0.77 performance ratio (the PV Array Size default), 1 day.
Refused: a blank capacity, and any value outside its stated range.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 100 Ah, 12 V, defaults | 706 Wh; 229 W; 3 panels; 25 A |
| Lithium | 200 Ah, 24 V, 80%, 0.95, 400 W, 5 psh, 2 days | 4,042 Wh; 525 W; 2 panels |
| Exact multiple | 770 Wh at 5 x 0.77 | 200 W, 2 panels (no round-up) |

Reference suite: `test/unit/calc-elecdesign-solar-panels-for-battery.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

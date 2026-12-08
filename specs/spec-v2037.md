# roughlogic.com Specification v2037 -- Labor Hours, Crew Days and Labor Cost (`calc-cross.js`, Group R, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group R, beside `labor-burden-rate` and `overhead-recovery-rate`, no new dependency.
>
> **The gap.** The website ranker answered "how many hours to install flooring" with `flooring-takeoff` and "how many
> man hours to frame a house" with `gas-appliance-demand`. The catalog prices an hour of labor but never counted the
> hours a job takes.

## 1. The tile: `labor-hours-estimate`

```
worker-hours = quantity / (units per worker-hour x productive % / 100)
crew-hours   = worker-hours / crew size;   working days = crew-hours / shift hours  (book ceil)
labor cost   = worker-hours x burdened rate;   per unit = cost / quantity
```

Refused: quantity not in (0, 100,000,000]; rate not in (0, 1,000,000]; crew not a whole number 1 to 1,000; shift not
in (0, 24] h; productive share not in (1, 100]% (a fraction like 0.85 is refused); rate not in [0, 10,000] $/h.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 2,000 units, 25/worker-hour, 85%, crew 2, 8 h, $45 | 94.12 worker-hours, 5.88 days (book 6), $4,235.29 |
| Crew of 4 | same | same hours, half the days |

Reference suite: `test/unit/calc-cross-labor-hours-estimate.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

# roughlogic.com Specification v2049 -- Cylinder Volume (`calc-restoration.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: a cross-trade utility rendered beside room-volume (spec-v2048) in `calc-restoration.js`, no new dependency.
>
> **The gap.** "Cubic feet of a cylinder 2 ft diameter 4 ft tall" found no calculator at the agent door or on the
> website. The round-tank tiles need a liquid depth or a dished-head type, and concrete's column shape answers only
> in concrete yards and bags; none turned a plain diameter and height into cubic feet and gallons.

## 1. The tile: `cylinder-volume`

```
cubic feet = pi x (D / 2)^2 x H
cubic yards = cubic feet / 27
US gallons = cubic feet x 1,728 / 231
liters = cubic feet x 28.316846592;  cubic meters = cubic feet x 0.028316846592
```

Refused: a diameter or height not in (0, 1,000] ft. Nothing is defaulted, so a missing side is asked for.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | D 2 ft, H 4 ft | 12.5664 cubic ft; 0.4654 cubic yd; 94.003 gal; 355.84 L |
| 55-gal drum check | D 1.875 ft, H 2.833 ft | about 7.82 cubic ft = 58.5 gal (a drum's brimful volume) |

Reference suite: `test/unit/calc-restoration-cylinder-volume.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

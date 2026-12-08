# roughlogic.com Specification v2048 -- Room or Box Volume (`calc-restoration.js`, Group G, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: a cross-trade utility rendered in `calc-restoration.js` (restoration sizes air scrubbers, foggers and
> dehumidifiers on room volume), no new dependency.
>
> **The gap.** "How many cubic feet in a 10x10x8 room" found no calculator at the agent door or on the website.
> The volume tiles in the catalog are shaped (tanks, piles, frustums, aquariums in inches) or take a volume as an
> input (air changes, blower door); none turned three plain sides into cubic feet.

## 1. The tile: `room-volume`

```
cubic feet = L x W x H
cubic yards = cubic feet / 27
US gallons = cubic feet x 1,728 / 231
liters = cubic feet x 28.316846592;  cubic meters = cubic feet x 0.028316846592
```

Refused: a length or width not in (0, 10,000] ft, a height not in (0, 1,000] ft.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 12 x 10 x 8 ft | 960 cubic ft; 35.56 cubic yd; 7,181 gal; 27,184 L |
| Exact yard | 3 x 3 x 3 ft | 27 cubic ft = 1 cubic yd |

Reference suite: `test/unit/calc-restoration-room-volume.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

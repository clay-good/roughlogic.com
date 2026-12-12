# roughlogic.com Specification v2043 -- Aquarium Gallons and Filled Weight (`calc-plumbing.js`, Group M, 1 New Tile)

> **Status: CUT 2026-12-12 (proposed 2026-12-08, landed 2026-12-08, removed 2026-12-12 by `spec-v2056`). Single-tile spec.**
> Out of scope: a home aquarium is a hobby, not a trade. Original text preserved below.
> In scope under the spec-v106 trades-only
> charter: Group M water volumes, rendered in `calc-plumbing.js`, no new dependency.
>
> **The gap.** The website ranker answered "how many gallons in my fish tank" with `liquid-weight`. `pool-volume`
> works in feet and counts only water; nothing turned a tank's outside inches into real gallons and filled weight.

## 1. The tile: `aquarium-volume`

```
gallons = (L - 2t) x (W - 2t) x (H - t - gap) / 231;   nominal = L x W x H / 231
glass   = (L x W x t + 2 x L x (H - t) x t + 2 x (W - 2t) x (H - t) x t) x 156 / 1,728 lb;   filled = gal x 8.34 + glass
```

Refused: sides not in (0, 600] in; glass not in [0, 3] in; negative gap; glass too thick for the footprint; no water
depth left.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 48 x 13 x 21 in, 1/4 in glass, 1 in gap | 50.76 gal (nominal 56.7), 70.7 lb glass, 494 lb filled |
| Identity | 231 x 1 x 1 in, no glass or gap | 1 gal, 8.34 lb |

Reference suite: `test/unit/calc-plumbing-aquarium-pond.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

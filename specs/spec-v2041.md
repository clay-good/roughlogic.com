# roughlogic.com Specification v2041 -- Hot Tub, Aquarium or Piano Floor Load (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-08 (proposed 2026-12-08). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `room-size-check` and the deck tiles, no new dependency.
>
> **The gap.** The website ranker answered "how much does a hot tub weigh on a deck" with `galvanize-coating-weight`,
> "can my floor hold a fish tank" with `liquid-weight`, and "how many people can stand on my deck" with
> `standing-seam-takeoff`. No tile set a heavy object's footprint pressure beside a residential design live load.

## 1. The tile: `heavy-object-floor-load`

```
total = object lb + water gal x 8.34 + people x person lb
psf   = total / (length x width);   ratio = psf / design live load (IRC Table R301.5: 40 decks, 30 bedrooms)
```

A screen only: the code load is uniform, this one is concentrated. Refused: negative weights or water; people not a
whole number 0 to 100; footprint sides not in (0, 200] ft; design load not in (0, 1,000] psf; a zero total.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Example | 800 lb tub, 400 gal, 4 x 175 lb, 7 x 7 ft, 40 psf | 4,836 lb, 98.7 psf, 2.47x: over |
| Boundary | 1,200 lb on 6 x 5 ft at 40 psf | exactly 40 psf: within |

Reference suite: `test/unit/calc-construction-heavy-object-floor-load.test.js`. Bounds pin: `bounds-fuzzer.test.js`.

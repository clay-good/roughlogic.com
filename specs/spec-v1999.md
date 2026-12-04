# roughlogic.com Specification v1999 -- Liquid Weight by Volume (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `metal-weight` and `beam-reactions`, no new dependency.
>
> **The gap.** A free-text sweep asked "how much does a gallon of water weigh", "weight of water in a full 55
> gallon drum", and "weight of diesel by volume". All came back `NO_MATCH`. The catalog weighs metal by shape and
> alloy (`metal-weight`) and a piece of lumber (`lumber-weight`, spec-v1998), but nothing weighs the water or other
> liquid in a tank, drum, or line -- the number a plumber needs to size a hanger or a floor, a rigger needs for a
> pick, and an estimator needs for a delivery. `metal-weight` and `lumber-weight` are the sibling pattern: this is
> the liquid one, and it weighs the contents only, not the vessel.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `liquid-weight`

```
weight/gal  = 8.34 x G                   lb/gal      (water is 8.34 lb/US gal)
weight      = gallons x weight/gal       lb
cubic feet  = gallons / 7.48052          ft^3        (7.48052 US gal/ft^3, from 231 in^3/gal)
density     = weight/gal x 7.48052       lb/ft^3
```

`G` is specific gravity relative to water (water is 1.0); it is an **input**, not a bundled fluids table. `8.34
lb/gal` is the weight of water at ordinary temperature. `7.48052 US gal/ft^3` is exact: a US gallon is 231 in^3,
and 1728 / 231 = 7.48052.

Refused: volume not positive, specific gravity not positive, specific gravity above 25 (mercury, the densest
common liquid, is about 13.6, so a value above 25 is an input error rather than a fluid).

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Water, per gallon | 1 gal, G = 1.0 | 8.34 lb |
| Full 55-gallon drum of water | 55 gal, G = 1.0 | 55 x 8.34 = 458.7 lb |
| Diesel (G about 0.85) | 100 gal, G = 0.85 | 100 x 8.34 x 0.85 = 708.9 lb |
| Density of water | -- | 8.34 x 7.48052 = 62.4 lb/ft^3 |

The density check closes the loop against the independently known value of water: 62.4 lb/ft^3 is the figure the
catalog already uses for water elsewhere, so 8.34 lb/gal and 7.48052 gal/ft^3 are consistent with it.

The worked example is the 55-gallon drum: a full drum of water is **458.7 lb** of contents, in 7.35 ft^3.

## 3. Scope

Specific gravity is an **input**, not a bundled fluids table: per-fluid values (diesel about 0.85, gasoline about
0.74, seawater about 1.03) live in the field's help and the description, not as shipped constants. Temperature is
not modeled -- 8.34 lb/gal is water at ordinary temperature, and a reader who needs hot-water or cryogenic density
enters the specific gravity for their condition. The tile weighs the liquid only, not the tank, drum, or pipe that
holds it.

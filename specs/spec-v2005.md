# roughlogic.com Specification v2005 -- Brick Weight (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `cmu-block-weight`, `concrete-weight`, `wood-panel-weight`, and the rest of the weight
> family, no new dependency.
>
> **The gap.** The website ranker returned nothing for "how much does a brick weigh", "weight of a brick", "how
> heavy is a brick", and "brick weight" -- an empty result. The catalog counts units (`masonry-count`) and sizes
> brick veneer (`brick-veneer-anchor-spacing`, `brick-veneer-weep-count`), but none gives a brick's own weight: the
> number for a mason's lift, a pallet's load, and material planning. This is the brick member of the weight family,
> beside `cmu-block-weight`.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `brick-weight`

```
brick volume (ft^3)     = (length_in/12) x (width_in/12) x (height_in/12)
weight per brick (lb)   = brick volume x (percent solid / 100) x clay density (lb/ft^3)
weight total (lb)       = weight per brick x count
```

Dimensions are entered as the brick's **actual** size (a standard modular brick is 3-5/8 x 2-1/4 x 7-5/8 in), so
no nominal/joint convention is baked in -- unlike `cmu-block-weight`, brick sizes are many and non-standard, and
entering the real size keeps the arithmetic first-principles. Clay density is an **input** because fired-clay brick
runs about 120 to 135 lb/ft^3 (it varies with the clay and firing), and percent solid is an **input** because
building brick is usually solid (100%) while face brick is commonly cored at about 75 to 90%. The fields state
typical values so a reader has a figure without a product data sheet in hand.

Refused: any dimension not positive or above 24 in (larger than any brick); percent solid not positive or above
100; density not positive or above 200 lb/ft^3 (denser than any masonry brick); count not a whole number of 1 or
more.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Solid modular, one brick | 7.625 x 3.625 x 2.25 in, 125 lb/ft^3, 100% | 0.036 x 125 = 4.5 lb (widely cited) |
| Cored face brick | 80% solid | 3.6 lb |
| Pallet of 500 modular | count 500 | 2,249 lb (well over a ton) |
| Queen brick (2-3/4 in high) | height 2.75 in | 5.5 lb |

A solid modular brick at about 4.5 lb is the widely cited figure (0.036 ft^3 x 125 lb/ft^3). Coring a face brick
to 75 to 90% solid drops it to roughly 3.4 to 4.0 lb, and larger units (queen, king, utility) scale with volume.

## 3. Scope

The weight is of the **brick alone**, before mortar. Density and coring vary by product, so a manufacturer's listed
unit weight governs for ordering and lifting. ASTM C62 (building brick) and C216 (facing brick) classify the units;
neither publishes a per-unit weight, which is why density and net area are entered rather than bundled.

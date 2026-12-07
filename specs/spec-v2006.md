# roughlogic.com Specification v2006 -- Stone Countertop & Slab Weight (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `brick-weight`, `cmu-block-weight`, `wood-panel-weight`, and the rest of the weight family,
> no new dependency.
>
> **The gap.** The website ranker answered "how much does a granite countertop weigh" with
> `countertop-overhang-support` (a bracket check), `brick-weight`, and `concrete-weight` -- none of which weighs a
> stone top. Nothing in the catalog gives a stone slab's weight: the number for the install crew's lift, the load on
> the cabinets and floor, and a slab's delivery.

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `stone-slab-weight`

```
area (ft^2)                  = (length_in/12) x (width_in/12)
weight per square foot (psf) = stone density (lb/ft^3) x thickness_in/12
weight per piece (lb)        = area x weight per square foot
weight total (lb)            = weight per piece x count
```

Stone density is an **input** because it varies by stone and quarry: granite about 165 to 175 lb/ft^3 (ASTM C615
minimum 160), calcite marble about 165 to 170 (ASTM C503 minimum 162), quartzite about 160 to 170 (ASTM C616),
soapstone about 170 to 180, engineered quartz about 150. The ASTM figures are acceptance minimums, not the stone's
actual density, so the fabricator's listed weight governs. Thickness is in inches; the field states the metric
slab sizes (2 cm = 0.79 in, 3 cm = 1.18 in).

Refused: length or width not positive or above 240 in; thickness not positive or above 12 in (a block, not a
slab); density not positive or above 250 lb/ft^3; count not a whole number of 1 or more.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| 10 ft kitchen run, 3 cm granite | 120 x 25.5 x 1.18 in, 170 lb/ft^3 | 21.25 ft^2 x 16.72 psf = 355 lb |
| Metric cross-check | 0.03 m x 2,723 kg/m^3 = 81.7 kg/m^2 | 16.7 lb/ft^2 |
| 2 cm granite | 0.79 in | 11.2 lb/ft^2 |
| Engineered quartz | 150 lb/ft^3 | 313 lb for the same run |

## 3. Scope

The weight is of the **stone alone**, before cabinets, a plywood subtop, the sink, or a backsplash. Sink and
cooktop cutouts reduce it; subtract them as a second piece if the difference matters for the lift.

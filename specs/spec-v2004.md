# roughlogic.com Specification v2004 -- Concrete Block (CMU) Weight (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-04 (proposed 2026-12-04). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group E, beside `metal-weight`, `lumber-weight`, `liquid-weight`, `gypsum-board-weight`,
> `concrete-weight`, and `wood-panel-weight`, no new dependency.
>
> **The gap.** The website ranker returned nothing for "how much does a concrete block weigh", "how much does a
> cinder block weigh", and "cmu block weight" -- an empty result, not a low-rank one. The catalog counts units
> (`masonry-count`), lays out courses (`masonry-coursing`), sizes grout (`cmu-grout-volume`), and gives a wall's
> dead load per square foot (`masonry-wall-weight`), but none gives a single unit's own weight: the number for a
> mason's lift, a pallet's load, and material planning. This is the unit-masonry member of the weight family, and
> it does not overlap `masonry-wall-weight` (a per-area wall dead load, not a per-block weight).

Repository: github.com/clay-good/roughlogic.com -- US customary units.

## 1. The tile: `cmu-block-weight`

```
actual dimension (in)  = nominal dimension - mortar joint          (ASTM C90: specified = nominal - 3/8 in)
gross volume (ft^3)     = (L_actual/12) x (H_actual/12) x (W_actual/12)
weight per block (lb)   = gross volume x (percent solid / 100) x concrete density (lb/ft^3)
weight total (lb)       = weight per block x count
```

Concrete density is an **input** (the ASTM C90 weight class: lightweight under 105 lb/ft^3, medium 105 to under
125, normal 125 and over, with typical example values of 103, 115, and 135) and percent solid is an **input**
(the unit's net area: about 53% for a standard two-core hollow 8 in unit, 100% for a solid unit) -- the same way
`metal-weight` takes alloy density and `wood-panel-weight` takes panel density. Both vary by product, so the fields
state typical values and the manufacturer's listed weight governs for ordering.

Refused: any nominal dimension not positive or above 24 in (larger than any stock CMU); mortar joint negative or
above 1 in (larger than any standard bed joint); a mortar joint that leaves no block; percent solid not positive or
above 100; density not positive or above 200 lb/ft^3 (denser than any masonry concrete); count not a whole number
of 1 or more.

## 2. Verification

| What | Input | Result |
| --- | --- | --- |
| Normal-weight hollow 8x8x16 | 135 lb/ft^3, 53% solid | 0.5257 x 0.53 x 135 = 37.6 lb (published ~38 lb) |
| Lightweight hollow 8x8x16 | 103 lb/ft^3, 53% solid | 28.7 lb |
| Medium-weight hollow 8x8x16 | 115 lb/ft^3, 53% solid | 32.0 lb |
| Solid normal-weight 8x8x16 | 135 lb/ft^3, 100% solid | 71.0 lb |
| Normal-weight hollow 12x8x16 | nominal width 12 | 57.3 lb |

The normal-weight hollow 8x8x16 at about 38 lb is the widely published figure; lightweight (28 to 32 lb) and
medium-weight units fall below it, and a 12 in normal-weight unit at about 57 lb is a known heavy block. Specified
dimensions follow ASTM C90: a nominal 8x8x16 unit is 7.625 x 7.625 x 15.625 in (nominal minus the 3/8 in joint).

## 3. Scope

The weight is of the **block alone**, before mortar and any grout fill (grout is about 140 lb/ft^3 in the hollow
cores). Density and net area vary by aggregate, configuration, and web geometry, so a manufacturer's listed unit
weight governs for ordering and lifting. The 50 lb note is the one-person lifting guideline, not a code limit.

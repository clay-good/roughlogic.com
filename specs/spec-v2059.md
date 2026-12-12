# roughlogic.com Specification v2059 -- Steel Beam Weight From Its Designation (`calc-construction.js`, Group E, 1 New Tile)

> **Status: LANDED 2026-12-12. Single-tile spec.** In scope under the spec-v106 trades-only charter: riggers,
> steel erectors and fabricators bill for picks, load lists and hauls. Group E, beside the weight family
> (`concrete-weight`, `wood-panel-weight`, `stone-slab-weight`). No new dependency.

## 1. The gap

"How much does a W8x18 beam weigh" and "weight of a 20 ft W12x26" matched no calculator, or went to a
beam-buckling check that asked for inputs it didn't need. `metal-weight` weighs plate, bar, tube and angle
from their dimensions, but a rolled beam's weight isn't computed from dimensions. It is written in its name.

## 2. The tile: `steel-beam-weight`

```
weight per piece (lb) = nominal weight (lb/ft) x length (ft)
total (lb)            = weight per piece x pieces;   tons = total / 2,000
```

In an AISC shape designation (W, S, M, HP, C, MC, WT), the number after the x is the nominal weight in
lb/ft. A W8x18 is a nominal 8 in deep and weighs 18 lb/ft. ASTM A6 sets the rolling tolerance on weight, so no
shape table is needed. Length and nominal weight have **no default**: a pick weight should never assume a
size or a length. Pieces default to 1.

Refused: nominal weight not positive or above 1,000 lb/ft (the heaviest W shapes run about 900); length not
positive or above 200 ft; pieces not a whole number of 1 or more.

## 3. Verification

| Input | Result |
| --- | --- |
| W8x18, 20 ft | 360 lb |
| W12x26, 30 ft, 4 pieces | 780 lb each, 3,120 lb, 1.56 tons |
| Cross-check, W8x18 | AISC area 5.26 in² / 144 x 490 lb/ft³ = 17.9 lb/ft (vs 18) |
| Cross-check, W12x26 | 7.65 in² / 144 x 490 = 26.0 lb/ft |

## 4. Search

On this tile only, the query reader turns a designation into its weight: "W8x18" becomes 18 lb/ft (W, S,
M, HP, C, MC and WT). Next to a weight word, the website ranker adds "steel beam" for a designation, the
same way it adds "lumber" for a 2x6. "Base plate size for a W10x49 column" is unaffected.

## 5. Scope

The weight is of the bare member. Connection plates, stiffeners, bolts and welds add to it. HSS tube and
angle are named by their dimensions, so `metal-weight` weighs them.

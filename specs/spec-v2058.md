# roughlogic.com Specification v2058 -- Aggregate: Weight From a Volume in Cubic Yards (`calc-construction.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Adds one optional input to `aggregate`. No new tile, no
> new output; area-and-depth answers are unchanged.

## 1. The gap

"How much does a yard of gravel weigh" reached `aggregate` through a curated search phrase, but the
tile only took an area and a depth, so it answered nothing. "3 yards of crushed stone" was worse: the reader
read 3 yards as a length and put 108 in into the depth box. Gravel, stone and road base are ordered and
weighed by the cubic yard, so a volume is the natural way in.

## 2. The change

```
volume (ft^3) = volume_yd3 x 27                 when "Or volume (yd³)" is entered
              = area_ft2 x depth_in / 12        otherwise (unchanged)
tons          = volume x density (lb/ft^3) / 2,000
```

The volume replaces area and depth when it is entered. A negative volume is refused. With neither, the
error asks for "the area and depth, or the volume in cubic yards".

The query reader already treats "N yards of gravel" as cubic yards. That rule now also accepts one word
naming the kind before the material: crushed, pea, river, road, washed, clean, bank, fill, lava or
decomposed. So "crushed stone", "pea gravel" and "road base" are read as volumes, not lengths.

## 3. Verification

| Input | Tons |
| --- | --- |
| 1 yd³ crushed stone (100 lb/ft³) | 27 x 100 / 2,000 = 1.35 |
| 3 yd³ crushed stone | 4.05 |
| 1 yd³ pea gravel (110) | 1.485 |
| 2 yd³ road base (130) | 3.51 |
| 1,000 ft² x 4 in (unchanged path) | 16.67 |

Pinned in `test/unit/calc-construction-aggregate-volume.test.js` and `door-everyday-batch-89`.

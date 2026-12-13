# roughlogic.com Specification v2069 -- Box Fill Says How Many Conductors Fit (`calc-electrical.js`, enhancement)

> **Status: LANDED 2026-12-13. Enhancement spec.** `box-fill` gains a flat conductor count and a
> most-that-fit answer.

## 1. The gap

"How many 12 gauge wires in a 4 inch square box" matched nothing. `box-fill` only checked a fill, and
took its wires as a per-size list no sentence can fill (the page's "Conductor count" box was passed
inside that list, so the door never saw it).

## 2. The change

- `count` (flat) with the Conductor AWG builds the one-size list; a list passed in still wins.
- A blank count returns `max_conductors` = floor((box volume - allowances) / per-conductor volume),
  allowances per NEC 314.16(B): internal clamps one conductor, each device yoke two, the equipment
  grounding conductors one plus a quarter per one beyond four. The page shows "Most that fit".
- `box_volume_in3` and `conductors_by_size` default to null: a standard box supplies the volume and a
  flat count the list, so neither is "missing" when the other is given.
- Door: "12 gauge", "#14 wires", "6 #12" (size and count); "4 x 1-1/2 square box" and the other Table
  314.16(A) 4 in and 4-11/16 in square and round boxes; "a receptacle/switch/device" = one device;
  "clamps" (not after "no") checks internal clamps. The door's trial run accepts an output the worked
  example itself returns as 0 (the grounding allowance), as it already accepted an example null.

## 3. Verification (NEC Table 314.16(A) maximum number of conductors)

| Box | AWG | Table | Computed |
| --- | --- | --- | --- |
| 4 x 1-1/4 square (18.0) | 14 | 9 | 9 |
| 4 x 1-1/2 square (21.0) | 12 | 9 | 9 |
| 4 x 2-1/8 square (30.3) | 12 | 13 | 13 |
| 4 x 2-1/8 square (30.3) | 14 | 15 | 15 |

With one device and clamps, 4 x 1-1/2 at #12 is (21.0 - 3 x 2.25) / 2.25 = 6.
`test/unit/calc-electrical-box-fill-max.test.js`; door test in batch-90.

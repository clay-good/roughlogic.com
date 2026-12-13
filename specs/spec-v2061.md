# roughlogic.com Specification v2061 -- Motor Full-Load Current: The Full NEC Tables (`calc-electrical.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Extends the data behind `motor-fla`. No new input or
> output; the seven sizes already offered answer exactly as before.

## 1. The gap

`motor-fla` bundled seven horsepower rows (1/2, 1, 2, 5, 10, 25, 50), so "a 3/4 hp motor", "1/3 hp",
"15 hp" or "7-1/2 hp" -- the sizes on most pumps, fans and shop tools -- had no answer. The single-phase
115 V column was also missing at 2 and 5 hp, and nothing answered 10 hp single-phase.

## 2. The change

The table is now the whole of NEC 2023 Table 430.248 (single-phase, 115, 200, 208 and 230 V: 1/6 to 10 hp) and
Table 430.250 (three-phase induction, 200, 208, 230 and 460 V: 1/2 to 100 hp), 21 horsepower rows. The 26
values bundled before are unchanged and agree with the new rows entry by entry.

At the door, a 120, 240 or 480 V system reads the 115, 230 or 460 V column, as the tables' own notes direct,
and "1/3 hp" or "3/4 hp" is read as that rating.

## 3. Verification (NEC 2023 Tables 430.248 / 430.250)

| Motor | FLC |
| --- | --- |
| 3/4 hp, 230 V single | 6.9 A |
| 1/3 hp, 115 V single | 7.2 A |
| 2 hp, 115 V single (new column) | 24 A |
| 10 hp, 230 V single (new) | 50 A |
| 5 hp, 208 V single (new column) | 30.8 A |
| 1/2 hp, 208 V single | 5.4 A |
| 7-1/2 hp, 208 V three | 24.2 A |
| 15 hp, 460 V three | 21 A |
| 100 hp, 460 V (480 V system) three | 124 A |
| 1/2 hp, 200 V single | 5.6 A |
| 100 hp, 200 V three | 285 A |

Pinned in `test/unit/calc-electrical-motor-fla-full.test.js` and `door-everyday-batch-90`.

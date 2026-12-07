# roughlogic.com Specification v2017 -- Wire Size for Amps (`calc-elecdesign.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group A, beside `circuit-capacity-watts`; no new dependency.
>
> **The gap.** "What size wire for 50 amps" was aliased to `wire-ampacity`, which goes the other way (gauge to amps) and is a free-air physics estimate that reads high above 8 AWG. `termination-temp-ampacity` and `ambient-ampacity-adjust` take the table value as an input. Nothing read NEC Table 310.16 to pick the conductor.

## 1. The tile: `conductor-size-for-amps`

| | |
|---|---|
| Inputs | `load_a` (required ampacity: the breaker, or 125% of a continuous load; default 40), `material` (copper / aluminum), `termination_c` (auto / 75 / 60) |
| Rule | auto = 60 C column at 100 A or less, 75 C above (110.14(C)(1)); size = smallest Table 310.16 row at or above the load in that column whose 240.4(D) limit (Cu 14/12/10 AWG 15/20/30 A, Al 12/10 AWG 15/25 A) also covers it |
| Table | NEC 2023 Table 310.16, 14 AWG-500 kcmil Cu and 12 AWG-500 kcmil Al, 60/75/90 C (90 C kept for reference); values unchanged from 2020, read against a 2020 reprint |
| Guards | load > 0; copper or aluminum; 60/75/auto; above the 500 kcmil row is refused with the parallel-conductor pointer |
| Out of scope | ambient and bundling derating, 310.12 dwelling service allowance, motor/HVAC articles, voltage drop (each is its own tile) |

## 2. Worked example

40 A on auto (60 C): 8 AWG copper, 40 A. 25 A: 10 AWG, because 12 AWG copper is held to a 20 A device. 100 A on 75 C lugs: 3 AWG copper or 1 AWG aluminum.

## 3. Tests

`test/unit/elecdesign-conductor-size-for-amps.test.js` (sizes read from the table, monotone sweep 1-380 A in both columns and materials); a bounds pin; a worked-example row; 13 search aliases. "What size wire for 50 amps" now routes here instead of `wire-ampacity`.

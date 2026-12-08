# roughlogic.com Specification v2018 -- Amps, Watts, and kVA (`calc-elecdesign.js`, Group A, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** Group A, beside `conductor-size-for-amps`; no new dependency.
>
> **The gap.** "Amps to watts" and "watts to amps 240v" ranked a speaker-amplifier tile first, and "kva to amps" a transformer step-series sizer. `ohms-law` solves P = V x I with no power factor or phase; `three-phase` goes from line values to kW and kVA but not back.

## 1. The tile: `amps-watts-kva`

| | |
|---|---|
| Inputs | `phase` (single / three), `volts` (240; line to line on three-phase), `power_factor` (1), and exactly one of `amps`, `watts` (5,000), `kva` |
| Math | VA = k V I, k = 1 or sqrt(3); W = VA x pf; kVAR = kVA sqrt(1 - pf^2); I = VA / (k V) |
| Guards | phase single/three; 0 < V <= 50,000; 0 < pf <= 1; no negatives; exactly one of the three entered |

## 2. Worked example

5,000 W at 240 V single-phase = 20.83 A. 50 kVA at 480 V three-phase = 60.14 A. 30 A at 208 V three-phase, pf 0.85 = 10.81 kVA, 9,187 W, 5.69 kVAR.

## 3. Tests

`test/unit/calc-elecdesign-amps-watts-kva.test.js` (hand-worked values, pf scaling, round trips in both phases); a bounds pin; a worked-example row; 6 search aliases, plus 4 for neighbors from the same probe (a wire count in EMT to conduit fill, fixture units, irrigation pump).

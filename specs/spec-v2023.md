# roughlogic.com Specification v2023 -- Firewood to Heat a House for a Season (`calc-farmproduction.js`, Group L, 1 New Tile)

> **Status: LANDED 2026-12-07 (proposed 2026-12-07). Single-tile spec.** In scope under the spec-v106 trades-only
> charter: Group L, beside `firewood-cord` (which measures a stack), no new dependency.
>
> **The gap.** The website ranker answered "how much firewood do i need for winter" with `hay-needed`,
> `firewood-cord` and `solar-altitude-angle` at a weak score. `firewood-cord` measures a pile; nothing sized a
> season's wood, and `degree-day-energy` has no wood fuel.

## 1. The tile: `firewood-for-heating`

```
season heat (Btu)   = annual fuel x heat value x current efficiency
usable Btu / cord   = solid cu ft x density (lb/cu ft) x Btu per lb x stove efficiency
cords               = season heat / usable Btu per cord
fuel per cord       = usable Btu per cord / (heat value x current efficiency)
```

Fuel heat values and efficiencies are MU Extension G5450's (Table 1 footnotes): No. 2 oil 140,000 Btu/gal, propane
92,000, natural gas 100,000 per therm, each at 75%; electricity 3,400 Btu/kWh at 100%. The current efficiency can be
entered. The cord basis is an input set to G5450's: 80 solid cu ft, 40 lb per cu ft, 7,100 Btu per lb (20% moisture),
50% stove efficiency.

Refused: unknown fuel; fuel not positive or over 1,000,000; efficiencies not in (0, 100]; solid wood not in (0, 128]
cu ft; density not in (0, 70]; heat value not in (0, 9,500] Btu per lb.

## 2. Verification

| What | Input | Result | Source |
| --- | --- | --- | --- |
| Oil row | 108 gal | 0.998 cord | G5450 Table 1 |
| Propane row | 165 gal | 1.002 cords | G5450 Table 1 |
| Electricity row | 3,341 kWh | 1.000 cord | G5450 Table 1 |
| Gas row | 150 therms | 0.990 cord (its footnotes give 152 therms) | G5450 Table 1 |
| Default | 800 gal oil | 84 million Btu, 7.39 cords, buy 8 | arithmetic |

Reference suite: `test/unit/calc-farmproduction-lime-rate.test.js` (spec-v2023 block). Bounds pin: `bounds-fuzzer.test.js`.

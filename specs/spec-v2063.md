# roughlogic.com Specification v2063 -- Fixture-Unit Totals Size the Pipe (`calc-plumbing.js`, enhancement)

> **Status: LANDED 2026-12-12. Enhancement spec.** Two plumbing tiles take a total a reader has
> already added up. Blank, both answer exactly as before.

## 1. The gap

"What size water line for 20 fixture units" and "what size drain for 40 DFU" read nothing. Pipe
Sizing and Sanitary DFU only take a count per fixture type, and the WSFU demand tile, which does
take a total, stopped at gpm.

## 2. The change

| Tile | Added | Rule |
| --- | --- | --- |
| `wsfu-demand` | output `recommended_supply_size` | the demand ladder `pipe-sizing` already applies to its own total: to 4 gpm 1/2 in, 12 gpm 3/4 in, 25 gpm 1 in, 50 gpm 1-1/4 in, 80 gpm 1-1/2 in, else 2 in or larger. The note sends a long run or low pressure to `supply-pressure-budget`. |
| `sanitary-dfu` | input `dfu_total` | replaces the fixture counts; sized against the same IPC 2027 Table 710.1(1)/(2) columns. 0 or less is refused. |

The door reads "N fixture units"/"N WSFU" as the WSFU box, "N DFU"/"N drainage fixture units" as the
DFU total, "sewer" or "house drain" as the building-drain column, and "1/8 inch per foot" as that
slope option.

## 3. Verification

| Case | Result | Source |
| --- | --- | --- |
| 20 WSFU, flush tank | 19.6 gpm -> 1 in | Table E103.3(3) row; ladder |
| 120 WSFU, flush valve | 73 gpm -> 1-1/2 in | same |
| 40 DFU, horizontal branch | 4 in (holds 160) | Table 710.1(2) |
| 40 DFU, building drain 1/4 in/ft | 3 in (holds 42) | Table 710.1(1) |
| 180 DFU, building drain 1/8 in/ft | 4 in (holds 180, exactly at capacity) | Table 710.1(1) |
| 200 DFU, sewer 1/8 in/ft | 5 in (holds 390) | Table 710.1(1) |

Pinned in `test/unit/calc-plumbing-fixture-unit-totals.test.js` and `door-everyday-batch-90`.

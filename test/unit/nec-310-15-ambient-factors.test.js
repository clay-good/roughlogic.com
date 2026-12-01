// NEC Table 310.15(B)(1) ambient-temperature correction factors: value hold.
//
// _AMBIENT_FACTORS (calc-electrical.js) carries the three published correction-
// factor columns (60/75/90 C insulation) used to derate conductor ampacity for
// ambient temperatures other than the 30 C (86 F) table basis. The mutation
// screen (docs/table-mutation-screen.md) found 61 of its 78 numbers held by no
// test. A wrong correction factor over-derates (wasteful) or, worse, under-
// derates (an overheated conductor -- a fire risk), so every cell is pinned.
//
// The expected factors below are authored directly from NEC 2023 Table
// 310.15(B)(1), NOT copied from the code: a test that echoed the code's own
// numbers would verify nothing (docs/table-mutation-screen.md). The table is
// internal, so each cell is driven through the public compute function
// computeAmbientAmpacityAdjust, which returns the raw ambient_factor.
//
// NEC Table 310.15(B)(1), "Ambient Temperature Correction Factors Based on 30 C
// (86 F)". Each code row keys the NEC temperature RANGE by its upper bound, and
// the lookup takes the first row whose bound is >= the ambient, so the bound
// itself uniquely selects that row (free read-only at nfpa.org/freeaccess).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAmbientAmpacityAdjust } from "../../calc-electrical.js";

// [range upper bound (C), correction factor] per column, from NEC 310.15(B)(1).
const NEC_310_15_B_1 = {
  60: [[10, 1.29], [15, 1.22], [20, 1.15], [25, 1.08], [30, 1.0], [35, 0.91], [40, 0.82], [45, 0.71], [50, 0.58], [55, 0.41]],
  75: [[10, 1.2], [15, 1.15], [20, 1.11], [25, 1.05], [30, 1.0], [35, 0.94], [40, 0.88], [45, 0.82], [50, 0.75], [55, 0.67], [60, 0.58], [65, 0.47], [70, 0.33]],
  90: [[10, 1.15], [15, 1.12], [20, 1.08], [25, 1.04], [30, 1.0], [35, 0.96], [40, 0.91], [45, 0.87], [50, 0.82], [55, 0.76], [60, 0.71], [65, 0.65], [70, 0.58], [75, 0.5], [80, 0.41], [85, 0.29]],
};

// Drive one cell: base 100 A, 3 conductors (fill factor 1.0) so the returned
// ambient_factor is the table value itself.
const factorAt = (temp_column, ambient_c) =>
  computeAmbientAmpacityAdjust({ base_ampacity_a: 100, temp_column, ambient_c, conductor_count: 3 }).ambient_factor;

test("NEC 310.15(B)(1): every correction factor matches the standard", () => {
  for (const col of [60, 75, 90]) {
    for (const [maxC, f] of NEC_310_15_B_1[col]) {
      assert.equal(factorAt(col, maxC), f, `${col} C column, <= ${maxC} C ambient`);
    }
  }
});

test("NEC 310.15(B)(1): factor is exactly 1.00 at the 30 C table basis in every column", () => {
  for (const col of [60, 75, 90]) {
    assert.equal(factorAt(col, 30), 1.0, `${col} C column at 30 C`);
  }
});

test("NEC 310.15(B)(1): factor strictly decreases as ambient rises, and stays positive", () => {
  for (const col of [60, 75, 90]) {
    const rows = NEC_310_15_B_1[col];
    let prev = Infinity;
    for (const [maxC] of rows) {
      const f = factorAt(col, maxC);
      assert.ok(f > 0, `${col} C <= ${maxC} C: factor ${f} not positive`);
      assert.ok(f < prev, `${col} C <= ${maxC} C: factor ${f} did not fall below the cooler row (${prev})`);
      prev = f;
    }
  }
});

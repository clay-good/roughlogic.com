// NEC load-calculation demand factors (calc-service.js).
//
// _DRYER_DEMAND_FACTOR (NEC Table 220.54) and _COL_A_PCT / _COL_B_PCT (NEC
// Table 220.55 Columns A and B) set the demand factors for household dryers and
// ranges in the service-load tools. A mutation screen
// (docs/table-mutation-screen.md) found most values held by no test. A wrong
// demand factor mis-sizes the service load.
//
// Values authored here from NEC Tables 220.54 and 220.55, not copied from the
// code. Dryer factors drive computeDryerDemand22054 (demand_factor); the range
// columns drive computeRangeDemand22055 (column_pct) with a sub-3.5 kW range
// (Column A) and a 3.5-8.75 kW range (Column B).

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDryerDemand22054, computeRangeDemand22055 } from "../../calc-service.js";

// NEC Table 220.54: demand factor by number of household dryers (first 11).
const DRYER = { 1: 1.0, 2: 1.0, 3: 1.0, 4: 1.0, 5: 0.85, 6: 0.75, 7: 0.65, 8: 0.6, 9: 0.55, 10: 0.5, 11: 0.47 };

test("NEC 220.54: computeDryerDemand22054 pins the dryer demand factors", () => {
  for (const [n, df] of Object.entries(DRYER)) {
    const r = computeDryerDemand22054({ num_dryers: Number(n), nameplate_w: 5000, supply_v: 240 });
    assert.ok(!r.error, `${n} dryers: ${r.error || "ok"}`);
    assert.equal(r.demand_factor, df, `${n} dryers demand factor`);
  }
});

// NEC Table 220.55 Column A (under 3.5 kW) and Column B (3.5-8.75 kW), %, n=1..25.
const COL_A = [80, 75, 70, 66, 62, 59, 56, 53, 51, 49, 47, 45, 43, 41, 40, 39, 38, 37, 36, 35, 34, 33, 32, 31, 30];
const COL_B = [80, 65, 55, 50, 45, 43, 40, 36, 35, 34, 32, 32, 32, 32, 32, 28, 28, 28, 28, 28, 26, 26, 26, 26, 26];

test("NEC 220.55 Column A: computeRangeDemand22055 pins every percentage", () => {
  COL_A.forEach((pct, i) => {
    const r = computeRangeDemand22055({ num_ranges: i + 1, nameplate_kw: 3, supply_v: 240 }); // < 3.5 kW -> Column A
    assert.ok(!r.error, `A n=${i + 1}: ${r.error || "ok"}`);
    assert.equal(r.column, "A", `A n=${i + 1} column`);
    assert.equal(r.column_pct, pct, `A n=${i + 1} pct`);
  });
});

test("NEC 220.55 Column B: computeRangeDemand22055 pins every percentage", () => {
  COL_B.forEach((pct, i) => {
    const r = computeRangeDemand22055({ num_ranges: i + 1, nameplate_kw: 5, supply_v: 240 }); // 3.5-8.75 kW -> Column B
    assert.ok(!r.error, `B n=${i + 1}: ${r.error || "ok"}`);
    assert.equal(r.column, "B", `B n=${i + 1} column`);
    assert.equal(r.column_pct, pct, `B n=${i + 1} pct`);
  });
});

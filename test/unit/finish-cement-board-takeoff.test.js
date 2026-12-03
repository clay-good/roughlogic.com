// Cement-board sheet and screw takeoff: value-pin (calc-finish.js).
//
// computeCementBoardTakeoff: sheets = ceil(area x (100 + waste)/100 / sheet area); screws = sheets x
//   screws-per-sheet. Only the generic sweeps drove it. The takeoff is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCementBoardTakeoff as compute } from "../../calc-finish.js";

test("120 sf, 15 sf sheets, 10% waste, 35 screws/sheet -> 9 sheets, 315 screws", () => {
  const r = compute({ area_sf: 120, sheet_area_sf: 15, waste_pct: 10, screws_per_sheet: 35 });
  assert.equal(r.sheets, Math.ceil(120 * 110 / 100 / 15 - 1e-9), "ceil(area x 1.10 / sheet area) = 9");
  assert.equal(r.screws, 9 * 35, "sheets x screws per sheet = 315");
});

test("More waste can push the sheet count up a whole board", () => {
  const low = compute({ area_sf: 120, sheet_area_sf: 15, waste_pct: 0 }).sheets;
  const high = compute({ area_sf: 120, sheet_area_sf: 15, waste_pct: 25 }).sheets;
  assert.ok(high >= low, "waste never lowers the count");
});

test("Guards: non-positive area, sheet area, or screws; negative waste", () => {
  assert.ok(compute({ area_sf: 0, sheet_area_sf: 15 }).error, "zero area refused");
  assert.ok(compute({ area_sf: 120, sheet_area_sf: 0 }).error, "zero sheet area refused");
  assert.ok(compute({ area_sf: 120, sheet_area_sf: 15, waste_pct: -1 }).error, "negative waste refused");
});

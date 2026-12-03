// Haul-road total resistance and required rimpull: value-pin (calc-earthwork.js).
//
// computeHaulRoadResistance: total resistance % = grade % + rolling resistance %; required rimpull =
//   (total%/100) x gross vehicle weight; rimpull per ton = 20 lb/ton per 1% (20 x total%). Only the
//   generic sweeps drove it. The grade-plus-rolling sum and the 20 lb/ton rule are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHaulRoadResistance } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150,000 lb GVW, 5% grade, 4% rolling -> 9% total, 13,500 lb rimpull, 180 lb/ton", () => {
  const r = computeHaulRoadResistance({ gvw_lb: 150000, grade_pct: 5, rolling_resistance_pct: 4 });
  assert.equal(r.total_resistance_pct, 9, "grade + rolling");
  assert.ok(near(r.required_rimpull_lb, 0.09 * 150000), "rimpull = total% x GVW");
  assert.equal(r.required_rimpull_lb, 13500);
  assert.ok(near(r.rimpull_per_ton_lb, 20 * 9), "20 lb/ton per 1%");
  assert.equal(r.rimpull_per_ton_lb, 180);
});

test("A downhill grade subtracts from rolling resistance", () => {
  const r = computeHaulRoadResistance({ gvw_lb: 150000, grade_pct: -3, rolling_resistance_pct: 4 });
  assert.equal(r.total_resistance_pct, 1, "4% rolling less a 3% downhill grade");
  assert.ok(near(r.required_rimpull_lb, 0.01 * 150000));
});

test("Required rimpull is linear in GVW", () => {
  const light = computeHaulRoadResistance({ gvw_lb: 100000, grade_pct: 5, rolling_resistance_pct: 4 });
  const heavy = computeHaulRoadResistance({ gvw_lb: 200000, grade_pct: 5, rolling_resistance_pct: 4 });
  assert.ok(near(heavy.required_rimpull_lb, light.required_rimpull_lb * 2), "twice the weight, twice the rimpull");
});

test("Guards: non-positive GVW, negative rolling, fractional rolling, absurd grade", () => {
  assert.ok(computeHaulRoadResistance({ gvw_lb: 0, grade_pct: 5, rolling_resistance_pct: 4 }).error, "zero GVW refused");
  assert.ok(computeHaulRoadResistance({ gvw_lb: 150000, grade_pct: 5, rolling_resistance_pct: -1 }).error, "negative rolling refused");
  assert.ok(computeHaulRoadResistance({ gvw_lb: 150000, grade_pct: 5, rolling_resistance_pct: 0.04 }).error, "fractional rolling refused");
  assert.ok(computeHaulRoadResistance({ gvw_lb: 150000, grade_pct: 80, rolling_resistance_pct: 4 }).error, "absurd grade refused");
});

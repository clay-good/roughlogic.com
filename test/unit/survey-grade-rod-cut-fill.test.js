// Grade-rod cut/fill: value-pin (calc-survey.js).
//
// computeGradeRodCutFill: HI = BM + BS, grade rod = HI - design, cut/fill = grade rod - ground rod;
//   ground elev = HI - ground rod. Only the generic sweeps drove it. Values authored from the grade-rod
//   method, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGradeRodCutFill as compute } from "../../calc-survey.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("BM 100, BS 5.20, design 98.50, ground rod 4.90 -> 1.80 ft cut", () => {
  const r = compute({ benchmark_elev_ft: 100, backsight_ft: 5.20, design_elev_ft: 98.50, ground_rod_ft: 4.90 });
  assert.ok(near(r.hi_ft, 105.20), "HI = BM + BS");
  assert.ok(near(r.grade_rod_ft, 6.70), "grade rod = HI - design");
  assert.ok(near(r.ground_elevation_ft, 100.30), "ground elev = HI - ground rod");
  assert.ok(near(r.cut_fill_ft, 1.80), "cut = grade rod - ground rod");
  assert.equal(r.label, "CUT 1.80 ft");
});

test("Ground rod larger than grade rod is a fill (negative)", () => {
  // same setup, ground rod 7.55 -> 6.70 - 7.55 = -0.85 (fill)
  const r = compute({ benchmark_elev_ft: 100, backsight_ft: 5.20, design_elev_ft: 98.50, ground_rod_ft: 7.55 });
  assert.ok(near(r.cut_fill_ft, -0.85), "6.70 - 7.55");
  assert.ok(r.label.startsWith("FILL"), "labeled FILL");
});

test("Guards: blank design elevation, non-positive rod readings", () => {
  assert.ok(compute({ benchmark_elev_ft: 100, backsight_ft: 5, ground_rod_ft: 4 }).error, "blank design refused");
  assert.ok(compute({ benchmark_elev_ft: 100, backsight_ft: 0, design_elev_ft: 98, ground_rod_ft: 4 }).error, "zero BS");
  assert.ok(compute({ benchmark_elev_ft: 100, backsight_ft: 5, design_elev_ft: 98, ground_rod_ft: 0 }).error, "zero ground rod");
});

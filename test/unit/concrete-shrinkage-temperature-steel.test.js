// ACI 318-19 shrinkage & temperature reinforcement: value-pin (calc-concrete.js).
//
// computeConcreteShrinkageTemperatureSteel is ACI 318-19 24.4.3.2/24.4.3.3:
// As,min = 0.0018 * b * h (the ratio is 0.0018 for deformed bars and welded wire
// of EVERY grade in the 2019 edition -- 318-14's 0.0020 for Grade 40/50 was
// dropped), with max spacing min(5h, 18 in). Only the generic bounds sweeps
// drove it; no test pinned the values. These are the ACI 24.4.3 provisions, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteShrinkageTemperatureSteel } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("As,min = 0.0018 b h, spacing capped at 18 in", () => {
  const r = computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 12, grade_ksi: 60 });
  assert.ok(near(r.ratio, 0.0018), "ratio = 0.0018");
  assert.ok(near(r.ag_in2, 12 * 6), "gross area b*h");
  assert.ok(near(r.as_min_in2, 0.0018 * 12 * 6), "As,min formula");
  assert.ok(near(r.as_min_in2, 0.1296), `As,min = 0.1296 in^2, got ${r.as_min_in2}`);
  assert.ok(near(r.s_max_in, 18), "5h=30 -> 18 in cap governs");
  assert.equal(r.spacing_governor, "18 in cap", "18 in cap governs for h=6");
});

test("The 0.0018 ratio is the same for Grade 40 (2019 dropped the 0.0020)", () => {
  const g60 = computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 12, grade_ksi: 60 });
  const g40 = computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 12, grade_ksi: 40 });
  assert.ok(near(g40.ratio, 0.0018), "Grade 40 ratio still 0.0018, not 0.0020");
  assert.ok(near(g40.as_min_in2, g60.as_min_in2), "grade does not change As,min");
});

test("A thin slab is governed by the 5h spacing limit", () => {
  const r = computeConcreteShrinkageTemperatureSteel({ h_in: 3, b_in: 12 });
  assert.ok(near(r.s_max_in, 15), "min(5*3, 18) = 15 in");
  assert.equal(r.spacing_governor, "5h", "5h governs when 5h < 18");
  assert.ok(near(r.as_min_in2, 0.0018 * 12 * 3), "As,min scales with h");
});

test("As,min scales linearly with the strip width", () => {
  const b = computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 12 });
  const w = computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 36 });
  assert.ok(near(w.as_min_in2, 3 * b.as_min_in2), "3x width -> 3x As,min");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeConcreteShrinkageTemperatureSteel({ h_in: 0, b_in: 12 }).error, "h <= 0");
  assert.ok(computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 0 }).error, "b <= 0");
  assert.ok(computeConcreteShrinkageTemperatureSteel({ h_in: 6, b_in: 12, grade_ksi: 0 }).error, "grade <= 0");
});

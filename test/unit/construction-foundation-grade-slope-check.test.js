// IRC R401.3 foundation grade slope: value-pin (calc-construction.js).
//
// computeFoundationGradeSlopeCheck reads the fall over a run as a uniform slope
// (slope = fall_in / (run_ft * 12)) and applies IRC R401.3: a pervious surface must
// fall at least 6 in within the first 10 ft (5%), projected from a shorter run, while
// an impervious surface within 10 ft must slope at least 2% away from the building.
// Only the generic bounds sweeps drove it; no test pinned the values. These are the
// R401.3 figures, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFoundationGradeSlopeCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Pervious: exactly 6 in over 10 ft is 5% and just passes", () => {
  const r = computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 6, run_ft: 10, barrier: "no" });
  assert.ok(near(r.slope_pct, 5), "6 in / 120 in = 5%");
  assert.ok(near(r.slope_in_per_ft, 0.6), "0.6 in per ft");
  assert.ok(near(r.fall_in_10ft, 6), "6 in projected over 10 ft");
  assert.ok(near(r.required_fall_in, 6), "requires 6 in");
  assert.equal(r.passes, true, "meets the 6 in / 10 ft rule");
  assert.ok(near(r.margin_in, 0), "exactly on the line");
});

test("Pervious under 6 in fails by the shortfall", () => {
  const r = computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 4, run_ft: 10, barrier: "no" });
  assert.ok(near(r.fall_in_10ft, 4), "4 in over 10 ft");
  assert.equal(r.passes, false, "4 in < 6 in -> fails");
  assert.ok(near(r.margin_in, 4 - 6), "2 in short");
  // 5.5 in is above 5% but below the 6 in rule -> still fails (pins the 6 in threshold, not 5)
  const edge = computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 5.5, run_ft: 10, barrier: "no" });
  assert.ok(near(edge.fall_in_10ft, 5.5), "5.5 in over 10 ft");
  assert.equal(edge.passes, false, "5.5 in is short of the 6 in requirement");
});

test("A short run is read as a uniform slope and projected to 10 ft", () => {
  // 3 in over 5 ft is 5%; projected to 10 ft that is 6 in -> passes
  const r = computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 3, run_ft: 5, barrier: "no" });
  assert.ok(near(r.slope_pct, 5), "3 in / 60 in = 5%");
  assert.ok(near(r.fall_in_10ft, 6), "projected 6 in over 10 ft");
  assert.equal(r.passes, true, "a 5% grade over 5 ft projects to the required 6 in");
});

test("Impervious surfaces use the 2% rule", () => {
  // 2.4 in over 10 ft = 2% -> just passes
  const r = computeFoundationGradeSlopeCheck({ surface: "impervious", fall_in: 2.4, run_ft: 10, barrier: "no" });
  assert.ok(near(r.required_fall_in, 0.02 * 10 * 12), "required = 2% * run = 2.4 in");
  assert.ok(near(r.slope_pct, 2), "2.4 in / 120 in = 2%");
  assert.equal(r.passes, true, "2% meets the impervious rule");
  const fail = computeFoundationGradeSlopeCheck({ surface: "impervious", fall_in: 2.0, run_ft: 10, barrier: "no" });
  assert.ok(near(fail.slope_pct, 2.0 / 120 * 100), "1.67%");
  assert.equal(fail.passes, false, "under 2% fails");
});

test("The slope is fall_in / (run_ft * 12)", () => {
  const r = computeFoundationGradeSlopeCheck({ surface: "impervious", fall_in: 3, run_ft: 10, barrier: "no" });
  assert.ok(near(r.slope_pct, 3 / (10 * 12) * 100), "3 in over 10 ft = 2.5%");
  assert.ok(near(r.slope_in_per_ft, 3 / 10), "0.3 in per ft");
});

test("A run over 10 ft, a 1:1+ fall, and bad surface/barrier are refused", () => {
  assert.ok(computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 6, run_ft: 12, barrier: "no" }).error, "run over 10 ft refused");
  assert.ok(computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 200, run_ft: 10, barrier: "no" }).error, "fall steeper than 1:1 refused");
  assert.ok(computeFoundationGradeSlopeCheck({ surface: "pervious", fall_in: 6, run_ft: 0, barrier: "no" }).error, "zero run refused");
  assert.ok(computeFoundationGradeSlopeCheck({ surface: "grass", fall_in: 6, run_ft: 10, barrier: "no" }).error, "bad surface refused");
});

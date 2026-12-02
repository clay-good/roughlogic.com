// ADA / IBC 1012 accessible ramp layout: value-pin (calc-construction.js).
//
// computeAdaRampSlope lays out an accessible ramp: run = rise * slope ratio (1:12
// max = 8.33%), slope% = 100 / ratio, a single run rises at most 30 in before a
// level landing so runs = ceil(rise / 30), intermediate landings add (runs - 1) *
// landing length, and handrails are required where the rise exceeds 6 in. Only the
// generic bounds sweeps drove it; no test pinned the values. These are the ADA 405
// / IBC 1012 limits, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAdaRampSlope } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in rise at 1:12: a single 24 ft run, handrails required", () => {
  const r = computeAdaRampSlope({ rise_in: 24, slope_ratio: 12, landing_in: 60 });
  assert.ok(near(r.run_in, 24 * 12), "run = rise * ratio = 288 in");
  assert.ok(Math.abs(r.slope_pct - 8.3333) < 0.001, "100/12 = 8.33%");
  assert.equal(r.runs, 1, "24 in < 30 in -> a single run");
  assert.ok(near(r.landings_in, 0), "no intermediate landing for one run");
  assert.ok(near(r.total_len_in, 288), "total = run + landings = 288 in");
  assert.equal(r.handrails, true, "24 in > 6 in -> handrails required");
});

test("Slope percent is 100 / ratio; run is linear in rise", () => {
  assert.ok(near(computeAdaRampSlope({ rise_in: 12, slope_ratio: 20, landing_in: 60 }).slope_pct, 5.0), "1:20 -> 5%");
  assert.ok(near(computeAdaRampSlope({ rise_in: 12, slope_ratio: 16, landing_in: 60 }).slope_pct, 6.25), "1:16 -> 6.25%");
  const r1 = computeAdaRampSlope({ rise_in: 10, slope_ratio: 12, landing_in: 60 }).run_in;
  const r2 = computeAdaRampSlope({ rise_in: 20, slope_ratio: 12, landing_in: 60 }).run_in;
  assert.ok(near(r2, 2 * r1), "double rise -> double run");
});

test("A run rises at most 30 in: runs = ceil(rise/30), landings add (runs-1)*landing", () => {
  assert.equal(computeAdaRampSlope({ rise_in: 30, slope_ratio: 12, landing_in: 60 }).runs, 1, "exactly 30 in -> 1 run");
  const two = computeAdaRampSlope({ rise_in: 36, slope_ratio: 12, landing_in: 60 });
  assert.equal(two.runs, 2, "36 in -> 2 runs");
  assert.ok(near(two.landings_in, 60), "one 60 in intermediate landing");
  assert.ok(near(two.total_len_in, 36 * 12 + 60), "total = 432 + 60 = 492 in");
  assert.equal(computeAdaRampSlope({ rise_in: 61, slope_ratio: 12, landing_in: 60 }).runs, 3, "61 in -> 3 runs");
});

test("Handrails trip above 6 in of rise, not at or below", () => {
  assert.equal(computeAdaRampSlope({ rise_in: 6, slope_ratio: 12, landing_in: 60 }).handrails, false, "6 in rise -> no handrails");
  assert.equal(computeAdaRampSlope({ rise_in: 7, slope_ratio: 12, landing_in: 60 }).handrails, true, "7 in rise -> handrails");
});

test("Steeper than 1:12, a short landing, and a non-positive rise are refused", () => {
  assert.ok(computeAdaRampSlope({ rise_in: 24, slope_ratio: 11, landing_in: 60 }).error, "1:11 is steeper than the 1:12 max");
  assert.ok(computeAdaRampSlope({ rise_in: 24, slope_ratio: 12, landing_in: 48 }).error, "a 48 in landing is below the 60 in minimum");
  assert.ok(computeAdaRampSlope({ rise_in: 0, slope_ratio: 12, landing_in: 60 }).error, "zero rise refused");
});

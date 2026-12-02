// IRC R310.2.1 emergency egress window: value-pin (calc-construction.js).
//
// computeEgressWindowCheck screens the four dimensional criteria of an emergency
// escape and rescue opening: net clear width >= 20 in, net clear height >= 24 in,
// net clear area >= 5.7 sq ft (5.0 for a grade-floor / below-grade opening), and the
// sill <= 44 in above the floor. The signature trap: 20 x 24 = 480 sq in is far short
// of the 820.8 sq in the area rule demands, so the three minimums cannot all be met at
// their minimums. Only the generic bounds sweeps drove it; no test pinned the values.
// These are the IRC R310.2.1 figures, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEgressWindowCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("The 20x24 trap: both dimensions meet their minimums but the area fails", () => {
  const r = computeEgressWindowCheck({ clear_width_in: 20, clear_height_in: 24, sill_height_in: 40, location: "above-grade" });
  assert.ok(near(r.clear_area_sqin, 480), "20 x 24 = 480 sq in");
  assert.ok(near(r.required_area_sf, 5.7), "above-grade requires 5.7 sq ft");
  assert.ok(near(r.required_area_sqin, 5.7 * 144), "= 820.8 sq in");
  assert.equal(r.width_ok, true, "20 in meets the 20 in width minimum");
  assert.equal(r.height_ok, true, "24 in meets the 24 in height minimum");
  assert.equal(r.area_ok, false, "480 < 820.8 -> area fails");
  assert.equal(r.passes, false, "fails overall on area");
  assert.ok(near(r.minimums_area_sqin, 480), "the two minimums make only 480 sq in");
  assert.ok(near(r.minimums_shortfall_sqin, 820.8 - 480), "340.8 sq in short of the area rule");
});

test("The partner dimension each minimum forces", () => {
  const r = computeEgressWindowCheck({ clear_width_in: 20, clear_height_in: 24, sill_height_in: 40, location: "above-grade" });
  assert.ok(near(r.width_needed_in, 820.8 / 24), "at 24 in tall, width must reach 34.2 in");
  assert.ok(near(r.height_needed_in, 820.8 / 20), "at 20 in wide, height must reach 41.04 in");
});

test("A grade-floor / below-grade opening uses the 5.0 sq ft minimum", () => {
  const gf = computeEgressWindowCheck({ clear_width_in: 30, clear_height_in: 30, sill_height_in: 20, location: "grade-floor" });
  assert.ok(near(gf.required_area_sf, 5.0), "grade-floor -> 5.0 sq ft");
  assert.ok(near(gf.required_area_sqin, 720), "= 720 sq in");
  assert.ok(gf.grade_floor, "grade_floor flag set");
  const bg = computeEgressWindowCheck({ clear_width_in: 30, clear_height_in: 30, sill_height_in: 20, location: "below-grade" });
  assert.ok(near(bg.required_area_sf, 5.0), "below-grade also 5.0 sq ft");
});

test("A properly sized window passes all four criteria", () => {
  const r = computeEgressWindowCheck({ clear_width_in: 36, clear_height_in: 40, sill_height_in: 30, location: "above-grade" });
  assert.ok(near(r.clear_area_sqin, 1440), "36 x 40 = 1440 sq in > 820.8");
  assert.equal(r.passes, true, "passes width, height, area, and sill");
});

test("The width 20, height 24, and sill 44 thresholds are exact", () => {
  assert.equal(computeEgressWindowCheck({ clear_width_in: 19.9, clear_height_in: 40, sill_height_in: 30, location: "above-grade", min_area_override_sf: 1 }).width_ok, false, "19.9 in fails the 20 in width");
  assert.equal(computeEgressWindowCheck({ clear_width_in: 40, clear_height_in: 23.9, sill_height_in: 30, location: "above-grade", min_area_override_sf: 1 }).height_ok, false, "23.9 in fails the 24 in height");
  assert.equal(computeEgressWindowCheck({ clear_width_in: 40, clear_height_in: 40, sill_height_in: 44, location: "above-grade", min_area_override_sf: 1 }).sill_ok, true, "44 in sill is allowed");
  assert.equal(computeEgressWindowCheck({ clear_width_in: 40, clear_height_in: 40, sill_height_in: 45, location: "above-grade", min_area_override_sf: 1 }).sill_ok, false, "45 in sill fails");
});

test("Non-positive dimensions and a negative sill are refused", () => {
  assert.ok(computeEgressWindowCheck({ clear_width_in: 0, clear_height_in: 24, sill_height_in: 40 }).error, "zero width refused");
  assert.ok(computeEgressWindowCheck({ clear_width_in: 20, clear_height_in: 0, sill_height_in: 40 }).error, "zero height refused");
  assert.ok(computeEgressWindowCheck({ clear_width_in: 20, clear_height_in: 24, sill_height_in: -1 }).error, "negative sill refused");
});

// Tree height by clinometer (percent-slope method): value-pin (calc-arborist.js).
//
// computeTreeHeightClinometer: at a horizontal distance D, a percent-slope reading p gives a vertical offset
//   of D x p/100; tree height = above-eye - below-eye = D x (top - base)/100. A base reading below eye level
//   is negative, so its height ADDS. Only the generic sweeps drove it. The tangent method is authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTreeHeightClinometer as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 ft out, +58% to top, -4% to base -> 58 above, -4 below, 62 ft tree", () => {
  const r = compute({ horizontal_distance_ft: 100, top_reading_pct: 58, base_reading_pct: -4 });
  assert.ok(near(r.above_eye_ft, 100 * 58 / 100), "D x top/100 = 58 ft");
  assert.ok(near(r.below_eye_ft, 100 * -4 / 100), "D x base/100 = -4 ft");
  assert.ok(near(r.tree_height_ft, 58 - (-4)), "above - below = 62 ft");
});

test("Height scales with the horizontal distance for the same readings", () => {
  const near_d = compute({ horizontal_distance_ft: 50, top_reading_pct: 58, base_reading_pct: -4 }).tree_height_ft;
  const far_d = compute({ horizontal_distance_ft: 100, top_reading_pct: 58, base_reading_pct: -4 }).tree_height_ft;
  assert.ok(near(far_d, 2 * near_d), "double distance -> double computed height for the same angles");
});

test("Guards: non-positive distance, missing top reading, top not above base", () => {
  assert.ok(compute({ horizontal_distance_ft: 0, top_reading_pct: 58, base_reading_pct: -4 }).error, "zero distance refused");
  assert.ok(compute({ horizontal_distance_ft: 100, base_reading_pct: -4 }).error, "missing top reading refused");
  assert.ok(compute({ horizontal_distance_ft: 100, top_reading_pct: -4, base_reading_pct: 58 }).error, "top below base refused");
});

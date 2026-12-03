// Waterline length for a target hull speed (Froude, inverse): value-pin (calc-mechanic.js).
//
// computeWaterlineForHullSpeed inverts hull_speed = 1.34 x sqrt(LWL):
//   LWL = (target speed / coefficient)^2 ; blank coefficient defaults to 1.34
// Only the generic sweeps drove it. The (speed/coeff)^2 inversion and the 1.34 default are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterlineForHullSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 kn target at 1.34 -> 35.6 ft waterline", () => {
  const r = computeWaterlineForHullSpeed({ target_hull_speed_kn: 8, coefficient: 1.34 });
  assert.ok(near(r.waterline_length_ft, (8 / 1.34) ** 2), "LWL = (speed/coeff)^2");
  assert.ok(near(r.waterline_length_ft, 35.64268211182891));
  assert.equal(r.coefficient, 1.34);
});

test("It inverts hull_speed = coeff x sqrt(LWL): 1.34 x sqrt(35.6) recovers 8 kn", () => {
  const r = computeWaterlineForHullSpeed({ target_hull_speed_kn: 8, coefficient: 1.34 });
  assert.ok(near(1.34 * Math.sqrt(r.waterline_length_ft), 8), "round-trips through the hull-speed relation");
});

test("Required waterline grows with the square of the target speed", () => {
  const slow = computeWaterlineForHullSpeed({ target_hull_speed_kn: 6, coefficient: 1.34 });
  const fast = computeWaterlineForHullSpeed({ target_hull_speed_kn: 12, coefficient: 1.34 });
  assert.ok(near(fast.waterline_length_ft / slow.waterline_length_ft, (12 / 6) ** 2), "2x speed -> 4x waterline");
});

test("Guards: non-positive target speed or coefficient are refused", () => {
  assert.ok(computeWaterlineForHullSpeed({ target_hull_speed_kn: 0, coefficient: 1.34 }).error, "zero speed refused");
  assert.ok(computeWaterlineForHullSpeed({ target_hull_speed_kn: 8, coefficient: 0 }).error, "zero coefficient refused");
});

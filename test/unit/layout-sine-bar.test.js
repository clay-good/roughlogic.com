// Sine bar setup: value-pin (calc-layout.js).
//
// computeSineBar: sin(theta) = H/L, so stack H = L sin(theta) and angle = arcsin(H/L). Only the generic
//   sweeps drove it. Values authored from the sine-bar relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSineBar as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 in bar to 30 deg needs a 2.5 in stack (H = L sin theta)", () => {
  const r = compute({ solve_for: "stack", bar_length_in: 5, target_angle_deg: 30 });
  assert.ok(near(r.stack_height_in, 5 * Math.sin(30 * Math.PI / 180)), "H = L sin(30) = 2.5");
  assert.ok(near(r.angle_deg, 30));
});

test("5 in bar on a 2.5 in stack reads 30 deg (theta = arcsin(H/L))", () => {
  const r = compute({ solve_for: "angle", bar_length_in: 5, stack_height_in: 2.5 });
  assert.ok(near(r.angle_deg, Math.asin(2.5 / 5) * 180 / Math.PI), "arcsin(0.5) = 30");
});

test("Guards: stack exceeds bar length, out-of-range angle", () => {
  assert.ok(compute({ solve_for: "angle", bar_length_in: 5, stack_height_in: 6 }).error, "H > L");
  assert.ok(compute({ solve_for: "stack", bar_length_in: 5, target_angle_deg: 95 }).error, "angle > 90");
});

// U-joint operating angle and the two-joint cancellation check: value-pin (calc-mechanic.js).
//
// computeUjointOperatingAngle is the Cardan speed-variation and equal-angle rule:
//   per-joint peak-to-peak variation = 1/cos(b) - cos(b) (= sin^2 b / cos b)
//   cancelled when the two working angles are equal within 1 degree
// Only the generic sweeps drove it. The 1/cos - cos variation and the equal-angle cancellation
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUjointOperatingAngle } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const varPct = (deg) => { const b = deg * Math.PI / 180; return 100 * (1 / Math.cos(b) - Math.cos(b)); };

test("Equal 10 deg angles -> 3.06% per-joint variation, CANCELLED", () => {
  const r = computeUjointOperatingAngle({ input_angle_deg: 10, output_angle_deg: 10 });
  assert.ok(near(r.first_joint_variation_pct, varPct(10)), "1/cos(b) - cos(b)");
  assert.ok(near(r.first_joint_variation_pct, 3.0618858873537103));
  assert.ok(near(r.second_joint_variation_pct, varPct(10)));
  assert.equal(r.angle_difference_deg, 0);
  assert.equal(r.cancelled, true, "equal working angles cancel the 2/rev fluctuation");
});

test("Unequal angles do NOT cancel; the variation climbs fast with angle", () => {
  const r = computeUjointOperatingAngle({ input_angle_deg: 10, output_angle_deg: 15 });
  assert.equal(r.angle_difference_deg, 5);
  assert.equal(r.cancelled, false, "5 deg mismatch is uncancelled");
  assert.ok(near(r.second_joint_variation_pct, varPct(15)), "15 deg -> 6.94%");
  assert.ok(near(r.second_joint_variation_pct, 6.935035412101465));
  assert.ok(r.second_joint_variation_pct > 2 * r.first_joint_variation_pct, "15 deg is more than double the 10 deg variation");
});

test("A 1-degree mismatch is still within the cancellation tolerance", () => {
  const edge = computeUjointOperatingAngle({ input_angle_deg: 10, output_angle_deg: 11 });
  assert.equal(edge.cancelled, true, "<= 1 degree counts as cancelled");
  const past = computeUjointOperatingAngle({ input_angle_deg: 10, output_angle_deg: 11.5 });
  assert.equal(past.cancelled, false, "> 1 degree does not");
});

test("Guards: blank angles and angles at or beyond 90 degrees are refused", () => {
  assert.ok(computeUjointOperatingAngle({ input_angle_deg: null, output_angle_deg: 10 }).error, "blank input angle refused");
  assert.ok(computeUjointOperatingAngle({ input_angle_deg: 10, output_angle_deg: 90 }).error, "90 deg refused");
});

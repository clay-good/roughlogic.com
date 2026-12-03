// Cardan universal-joint speed and torque variation: value-pin (calc-mechanic.js).
//
// computeUniversalJointSpeed is the Hooke-joint kinematic relation:
//   output speed ranges omega cos(b) to omega/cos(b) ; fluctuation = 1/cos(b) - cos(b)
//   output torque (power conserved) ranges T cos(b) to T/cos(b)
// Only the generic sweeps drove it. The cos(b) / 1/cos(b) speed and torque bounds are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeUniversalJointSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 deg, 1000 rpm, 100 lb-ft -> 985-1015 rpm, 3.06% fluctuation, 98.5-101.5 lb-ft torque", () => {
  const r = computeUniversalJointSpeed({ joint_angle_deg: 10, input_speed_rpm: 1000, input_torque_lbft: 100 });
  const cb = Math.cos(10 * Math.PI / 180);
  assert.ok(near(r.max_output_rpm, 1000 / cb), "fastest = omega / cos(b)");
  assert.ok(near(r.max_output_rpm, 1015.426611885745));
  assert.ok(near(r.min_output_rpm, 1000 * cb), "slowest = omega cos(b)");
  assert.ok(near(r.fluctuation_pct, (1 / cb - cb) * 100), "fluctuation = 1/cos - cos");
  assert.ok(near(r.fluctuation_pct, 3.0618858873537103));
  assert.ok(near(r.velocity_ratio_max, 1 / cb));
  // power conserved: torque is HIGH when the output runs slow.
  assert.ok(near(r.max_output_torque_lbft, 100 / cb), "peak torque = T / cos(b)");
  assert.ok(near(r.min_output_torque_lbft, 100 * cb), "min torque = T cos(b)");
});

test("The swing grows fast with angle: ~3% at 10 deg but ~29% peak-to-peak at 30 deg", () => {
  const ten = computeUniversalJointSpeed({ joint_angle_deg: 10, input_speed_rpm: 1000 });
  const thirty = computeUniversalJointSpeed({ joint_angle_deg: 30, input_speed_rpm: 1000 });
  assert.ok(ten.fluctuation_pct < 4, "small at 10 deg");
  assert.ok(thirty.fluctuation_pct > 28 && thirty.fluctuation_pct < 30, "nearly 29% at 30 deg");
});

test("With no torque entered the torque range is omitted (has_torque false)", () => {
  const r = computeUniversalJointSpeed({ joint_angle_deg: 10, input_speed_rpm: 1000 });
  assert.equal(r.has_torque, false);
});

test("Guards: angle out of 0..85, non-positive speed, and negative torque are refused", () => {
  assert.ok(computeUniversalJointSpeed({ joint_angle_deg: 90, input_speed_rpm: 1000 }).error, "angle > 85 refused");
  assert.ok(computeUniversalJointSpeed({ joint_angle_deg: 10, input_speed_rpm: 0 }).error, "zero speed refused");
  assert.ok(computeUniversalJointSpeed({ joint_angle_deg: 10, input_speed_rpm: 1000, input_torque_lbft: -5 }).error, "negative torque refused");
});

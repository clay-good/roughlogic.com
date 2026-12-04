// Motor across-the-line acceleration time: value-pin (calc-motor.js).
//
// computeMotorAccelerationTime: t = WK^2 x dN / (308 x T_net), the rotational F = m a (308 folds 2pi/60
//   and g). Only the generic sweeps drove it. Values authored from the relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorAccelerationTime as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 lb-ft^2 inertia to 1750 rpm on 50 lb-ft net torque", () => {
  const r = compute({ inertia_lbft2: 100, speed_change_rpm: 1750, net_accel_torque_lbft: 50 });
  assert.ok(near(r.accel_time_s, 100 * 1750 / (308 * 50)), "11.36 s");
});

test("Halving net torque doubles the time", () => {
  const a = compute({ inertia_lbft2: 100, speed_change_rpm: 1750, net_accel_torque_lbft: 50 });
  const b = compute({ inertia_lbft2: 100, speed_change_rpm: 1750, net_accel_torque_lbft: 25 });
  assert.ok(near(b.accel_time_s / a.accel_time_s, 2), "time inversely proportional to torque");
});

test("Guards: non-positive inertia, net torque", () => {
  assert.ok(compute({ inertia_lbft2: 0, speed_change_rpm: 1750, net_accel_torque_lbft: 50 }).error, "inertia positive");
  assert.ok(compute({ inertia_lbft2: 100, speed_change_rpm: 1750, net_accel_torque_lbft: 0 }).error, "net torque positive");
});

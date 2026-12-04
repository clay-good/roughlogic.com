// Low-speed (geometric) off-tracking: value-pin (calc-trucking.js).
//
// computeTruckOffTracking: the rearmost axle tracks OT = R - sqrt(R^2 - sum(L_i^2)) inside the front axle's
//   turn radius R; wheelbases sum in quadrature, effective wheelbase = sqrt(sum L_i^2). Only the generic
//   sweeps drove it. The AASHTO relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTruckOffTracking as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 ft radius, 20 ft tractor + 40 ft trailer -> eff WB 44.72 ft, 27.64 ft off-tracking", () => {
  const r = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 40 });
  assert.ok(near(r.sum_wb_sq_ft2, 20 * 20 + 40 * 40), "20^2 + 40^2 = 2000");
  assert.ok(near(r.effective_wheelbase_ft, Math.sqrt(2000)), "sqrt(2000) = 44.72 ft");
  assert.ok(near(r.off_tracking_ft, 50 - Math.sqrt(50 * 50 - 2000)), "R - sqrt(R^2 - sum) = 27.64 ft");
  assert.ok(near(r.off_tracking_ft, 27.639, 0.001), "pinned decimal");
});

test("A single unit (one wheelbase) off-tracks far less than the combination", () => {
  const single = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 0 }).off_tracking_ft;
  const combo = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 40 }).off_tracking_ft;
  assert.ok(near(single, 50 - Math.sqrt(50 * 50 - 400)), "20 ft unit only");
  assert.ok(single < combo, "adding a trailer wheelbase widens off-tracking");
});

test("Guards: radius not exceeding the effective wheelbase, non-positive inputs", () => {
  assert.ok(compute({ turn_radius_ft: 40, wheelbase1_ft: 20, wheelbase2_ft: 40 }).error, "R < eff WB refused");
  assert.ok(compute({ turn_radius_ft: 0, wheelbase1_ft: 20 }).error, "zero radius refused");
  assert.ok(compute({ turn_radius_ft: 50, wheelbase1_ft: 0 }).error, "zero tractor WB refused");
});

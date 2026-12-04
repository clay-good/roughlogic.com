// Truck swept-path width: value-pin (calc-trucking.js).
//
// computeTruckSweptPathWidth: SPW = vehicle width + low-speed off-tracking (+ front swing-out), where
//   OT = R - sqrt(R^2 - sum(L_i^2)) is the same off-tracking as the off-tracking tile. Only the generic sweeps
//   drove it. The AASHTO relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTruckSweptPathWidth as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 ft radius, 20+40 ft WB, 8.5 ft wide, no swing-out -> 27.64 ft OT, 36.14 ft swept path", () => {
  const r = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 40, vehicle_width_ft: 8.5, front_swingout_ft: 0 });
  assert.ok(near(r.off_tracking_ft, 50 - Math.sqrt(50 * 50 - 2000)), "27.64 ft, matching the off-tracking tile");
  assert.ok(near(r.swept_path_width_ft, 8.5 + (50 - Math.sqrt(50 * 50 - 2000))), "width + OT = 36.14 ft");
  assert.ok(near(r.swept_path_width_ft, 36.139, 0.001), "pinned decimal");
});

test("A single unit on the same turn sweeps far less (why a combination needs a wide turn lane)", () => {
  const single = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 0, vehicle_width_ft: 8.5 }).swept_path_width_ft;
  assert.ok(near(single, 8.5 + (50 - Math.sqrt(50 * 50 - 400))), "20 ft unit, 12.7 ft swept");
  assert.ok(single < 13, "well under the 36 ft combination");
});

test("Front swing-out adds directly to the swept path", () => {
  const r = compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 40, vehicle_width_ft: 8.5, front_swingout_ft: 1.5 });
  assert.ok(near(r.swept_path_width_ft, 8.5 + (50 - Math.sqrt(50 * 50 - 2000)) + 1.5), "+1.5 ft swing-out");
});

test("Guards: radius not exceeding effective wheelbase, non-positive width", () => {
  assert.ok(compute({ turn_radius_ft: 40, wheelbase1_ft: 20, wheelbase2_ft: 40 }).error, "R < eff WB refused");
  assert.ok(compute({ turn_radius_ft: 50, wheelbase1_ft: 20, wheelbase2_ft: 40, vehicle_width_ft: 0 }).error, "zero width refused");
});

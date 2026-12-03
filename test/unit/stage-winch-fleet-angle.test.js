// Winch drum fleet angle: value-pin (calc-stage.js).
//
// computeWinchFleetAngle: fleet_angle = atan(lateral_offset / lead_distance) in degrees (Wire Rope Users
//   Manual; ANSI E1.6). Keep at or below 1.5 deg (grooved) / 2 deg (smooth); under ~0.5 deg the rope may
//   pile up. Only the generic sweeps drove it. The geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWinchFleetAngle as compute } from "../../calc-stage.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const deg = (off, lead) => Math.atan(off / lead) * 180 / Math.PI;

test("6 offset over 240 lead -> 1.43 deg (within the 1.5 deg grooved guideline)", () => {
  const r = compute({ lateral_offset: 6, lead_distance: 240 });
  assert.ok(near(r.fleet_angle_deg, deg(6, 240)), "atan(offset/lead) in degrees");
  assert.ok(near(r.fleet_angle_deg, 1.43210, 1e-5), "~1.43 deg");
});

test("Over 2 deg trips the flange-climb warning", () => {
  const r = compute({ lateral_offset: 12, lead_distance: 240 });
  assert.ok(near(r.fleet_angle_deg, deg(12, 240)), "~2.86 deg");
  assert.ok(/over the 2 deg/.test(r.status), "flagged over the 2 deg smooth-drum limit");
});

test("A longer lead distance shrinks the fleet angle", () => {
  const near_lead = compute({ lateral_offset: 6, lead_distance: 120 }).fleet_angle_deg;
  const far_lead = compute({ lateral_offset: 6, lead_distance: 480 }).fleet_angle_deg;
  assert.ok(far_lead < near_lead, "more lead -> shallower angle");
});

test("Guards: negative offset, non-positive lead distance", () => {
  assert.ok(compute({ lateral_offset: -1, lead_distance: 240 }).error, "negative offset refused");
  assert.ok(compute({ lateral_offset: 6, lead_distance: 0 }).error, "zero lead refused");
});

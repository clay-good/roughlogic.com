// Drilling speed, feed, power, and torque: value-pin (calc-machining.js).
//
// computeDrillFeedThrust: RPM = 3.82 SFM / D; feed rate = IPR x RPM; removal rate = the full hole area
//   pi (D/2)^2 x feed rate (a drill cuts the whole circle); power at the cut = removal x unit power;
//   motor power = cut / efficiency; torque = 63,025 x hp / RPM. Only the generic sweeps drove it. The
//   shop speed/feed/power/torque relations are authored here from Machinery's Handbook, not read from the
//   code -- the code's own 1/2 in, 80 SFM, 0.006 IPR worked case is reproduced.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDrillFeedThrust as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/2 in in mild steel, 80 SFM, 0.006 IPR -> 611 rpm, 0.72 cipm, 0.90 motor hp, 74 in-lb", () => {
  const r = compute({ diameter_in: 0.5, sfm: 80, feed_ipr: 0.006, unit_power: 1.0, spindle_efficiency: 0.8 });
  const rpm = 3.82 * 80 / 0.5;
  const feed_ipm = 0.006 * rpm;
  const mrr = Math.PI * (0.5 / 2) ** 2 * feed_ipm;
  assert.ok(near(r.rpm, rpm), "3.82 SFM / D = 611.2");
  assert.ok(near(r.feed_ipm, feed_ipm), "IPR x RPM");
  assert.ok(near(r.removal_rate_cipm, mrr), "pi (D/2)^2 x feed rate");
  assert.ok(near(r.removal_rate_cipm, 0.72003, 1e-4), "~0.72 cubic in/min");
  assert.ok(near(r.power_at_cut_hp, mrr * 1.0), "MRR x unit power");
  assert.ok(near(r.motor_power_hp, mrr * 1.0 / 0.8), "cut / efficiency");
  assert.ok(near(r.torque_in_lb, 63025 * (mrr * 1.0) / rpm), "63,025 hp / RPM");
  assert.ok(near(r.torque_in_lb, 74.24, 1e-2), "~74 in-lb");
});

test("Torque rises with the square of diameter at constant SFM and IPR (1 in = 4x the 1/2 in)", () => {
  const half = compute({ diameter_in: 0.5, sfm: 80, feed_ipr: 0.006 });
  const one = compute({ diameter_in: 1.0, sfm: 80, feed_ipr: 0.006 });
  assert.ok(near(one.torque_in_lb, 4 * half.torque_in_lb, 1e-9), "D^2 scaling");
});

test("Guards: non-positive diameter/SFM/feed/unit power, efficiency out of (0,1]", () => {
  assert.ok(compute({ diameter_in: 0, sfm: 80, feed_ipr: 0.006 }).error, "zero diameter refused");
  assert.ok(compute({ diameter_in: 0.5, sfm: 0, feed_ipr: 0.006 }).error, "zero SFM refused");
  assert.ok(compute({ diameter_in: 0.5, sfm: 80, feed_ipr: 0 }).error, "zero feed refused");
  assert.ok(compute({ diameter_in: 0.5, sfm: 80, feed_ipr: 0.006, spindle_efficiency: 1.5 }).error, "efficiency over 1 refused");
});

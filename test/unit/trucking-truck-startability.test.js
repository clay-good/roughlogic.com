// Truck startability (traction-limited grade): value-pin (calc-trucking.js).
//
// computeTruckStartability: the steepest grade a truck can START on is limited by drive-axle traction, not
//   power -- max grade% = 100 (mu x (W_drive/W_gross) - f); tractive effort = mu x W_drive. Only the generic
//   sweeps drove it. The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTruckStartability as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("80,000 lb GCW, 34,000 lb on drives, mu 0.6 dry, f 0.012 -> 24.3% grade, 20,400 lb effort, 42.5% drive", () => {
  const r = compute({ gross_weight_lb: 80000, drive_axle_weight_lb: 34000, friction_coeff: 0.6, rolling_resistance_coeff: 0.012 });
  assert.ok(near(r.max_grade_pct, 100 * (0.6 * 34000 / 80000 - 0.012)), "100(mu k - f) = 24.3%");
  assert.ok(near(r.tractive_effort_lb, 0.6 * 34000), "mu x W_drive = 20,400 lb");
  assert.ok(near(r.drive_fraction_pct, 100 * 34000 / 80000), "42.5% of gross on the drives");
});

test("On ice (mu 0.15) the same loaded rig can barely start a mild grade", () => {
  const r = compute({ gross_weight_lb: 80000, drive_axle_weight_lb: 34000, friction_coeff: 0.15, rolling_resistance_coeff: 0.012 });
  assert.ok(near(r.max_grade_pct, 100 * (0.15 * 34000 / 80000 - 0.012)), "~5.2% on ice");
  assert.ok(r.max_grade_pct < 6, "far below the 24% dry figure");
});

test("Guards: drive weight over gross, friction out of (0,1], negative rolling resistance", () => {
  assert.ok(compute({ gross_weight_lb: 80000, drive_axle_weight_lb: 90000 }).error, "drive > gross refused");
  assert.ok(compute({ gross_weight_lb: 80000, drive_axle_weight_lb: 34000, friction_coeff: 1.5 }).error, "mu>1 refused");
  assert.ok(compute({ gross_weight_lb: 80000, drive_axle_weight_lb: 34000, rolling_resistance_coeff: -0.1 }).error, "negative f refused");
});

// Center-pivot outer-span application rate vs soil intake: value-pin (calc-farmproduction.js).
//
// computePivotApplicationRate: end-tower speed = 2 pi L / (T x 60); wetting = W / speed; app rate =
//   D x 2 pi L / (T x W); compared against the soil intake rate. Only the generic sweeps drove it. The
//   relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePivotApplicationRate as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in pass, 1320 ft, 24 hr rev, 100 ft band, 0.5 in/hr intake -> 3.46 in/hr, 6.9x the intake", () => {
  const r = compute({ pass_depth_in: 1.0, pivot_length_ft: 1320, revolution_hr: 24, wetted_band_ft: 100, soil_intake_in_hr: 0.5 });
  assert.ok(near(r.speed_ft_min, 2 * Math.PI * 1320 / (24 * 60)), "2 pi L / (T 60) = 5.76 ft/min");
  assert.ok(near(r.wetting_min, 100 / r.speed_ft_min), "band / speed = 17.4 min");
  assert.ok(near(r.app_rate_in_hr, 1.0 * 2 * Math.PI * 1320 / (24 * 100)), "D 2 pi L / (T W) = 3.46 in/hr");
  assert.ok(near(r.ratio, r.app_rate_in_hr / 0.5), "6.91x the intake");
  assert.equal(r.exceeds_intake, true, "3.46 > 0.5 -> runoff risk");
});

test("A high intake soil clears the rate", () => {
  const r = compute({ pass_depth_in: 1.0, pivot_length_ft: 1320, revolution_hr: 24, wetted_band_ft: 100, soil_intake_in_hr: 5 });
  assert.equal(r.exceeds_intake, false, "3.46 < 5 -> within intake");
});

test("Guards: every input must be positive", () => {
  assert.ok(compute({ pass_depth_in: 0, pivot_length_ft: 1320, revolution_hr: 24, wetted_band_ft: 100, soil_intake_in_hr: 0.5 }).error, "zero depth refused");
  assert.ok(compute({ pass_depth_in: 1, pivot_length_ft: 0, revolution_hr: 24, wetted_band_ft: 100, soil_intake_in_hr: 0.5 }).error, "zero length refused");
  assert.ok(compute({ pass_depth_in: 1, pivot_length_ft: 1320, revolution_hr: 0, wetted_band_ft: 100, soil_intake_in_hr: 0.5 }).error, "zero revolution refused");
  assert.ok(compute({ pass_depth_in: 1, pivot_length_ft: 1320, revolution_hr: 24, wetted_band_ft: 100, soil_intake_in_hr: 0 }).error, "zero intake refused");
});

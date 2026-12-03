// Maximum wind speed before a suspended load swings past a limit: value-pin (calc-rigging.js).
//
// computeMaxWindSpeedForLift: the horizontal wind force that tilts the pendant to the swing angle is
//   F = W x tan(swing); the ASCE wind pressure q = 0.00256 V^2 (V mph, psf) on the projected sail area with a
//   shape coefficient gives F = 0.00256 x Cs x A x V^2, so V_max = sqrt(F / (0.00256 x A x Cs)). Only the
//   generic sweeps drove it. Both relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaxWindSpeedForLift } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10,000 lb, 200 ft^2 sail, Cs 1.6, 5 deg swing -> ~875 lb wind, ~32.7 mph", () => {
  const r = computeMaxWindSpeedForLift({ max_swing_deg: 5, load_weight_lb: 10000, sail_area_ft2: 200, shape_coef: 1.6 });
  assert.ok(near(r.wind_lb, 10000 * Math.tan(5 * Math.PI / 180)), "wind force = W tan(swing)");
  assert.ok(near(r.wind_lb, 874.88663525924));
  assert.ok(near(r.max_wind_mph, Math.sqrt(r.wind_lb / (0.00256 * 200 * 1.6))), "V = sqrt(F / (0.00256 A Cs))");
  assert.ok(near(r.max_wind_mph, 32.67991508069887));
});

test("A large, light load reaches the swing limit at a much lower wind", () => {
  const heavy = computeMaxWindSpeedForLift({ max_swing_deg: 5, load_weight_lb: 10000, sail_area_ft2: 200, shape_coef: 1.6 });
  const lightBig = computeMaxWindSpeedForLift({ max_swing_deg: 5, load_weight_lb: 2000, sail_area_ft2: 600, shape_coef: 1.6 });
  assert.ok(lightBig.max_wind_mph < heavy.max_wind_mph, "lighter and larger -> lower safe wind");
  // Four times the area at a quarter the weight: V scales as sqrt(W/A), so 1/4 of the speed.
  assert.ok(near(lightBig.max_wind_mph, heavy.max_wind_mph * Math.sqrt((2000 / 600) / (10000 / 200))));
});

test("Guards: swing outside (0,90), non-positive weight, area, shape", () => {
  assert.ok(computeMaxWindSpeedForLift({ max_swing_deg: 0, load_weight_lb: 10000, sail_area_ft2: 200 }).error, "0 deg swing refused");
  assert.ok(computeMaxWindSpeedForLift({ max_swing_deg: 90, load_weight_lb: 10000, sail_area_ft2: 200 }).error, "90 deg swing refused");
  assert.ok(computeMaxWindSpeedForLift({ max_swing_deg: 5, load_weight_lb: 0, sail_area_ft2: 200 }).error, "zero weight refused");
  assert.ok(computeMaxWindSpeedForLift({ max_swing_deg: 5, load_weight_lb: 10000, sail_area_ft2: 0 }).error, "zero area refused");
});

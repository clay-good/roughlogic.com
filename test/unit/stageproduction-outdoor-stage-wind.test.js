// Outdoor banner wind load and ballast (ANSI E1.21): value-pin (calc-stageproduction.js).
//
// computeOutdoorStageWind: q = 0.00256 V^2 psf; force = q Cd area; moment = force x centroid; required
//   ballast = moment x SF / (base/2). Only the generic sweeps drove it. Values authored from the velocity-
//   pressure / moment balance, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOutdoorStageWind as compute } from "../../calc-stageproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 x 8 ft banner, centroid 12 ft, 40 mph, Cd 1.3, 8 ft base, SF 1.5", () => {
  const r = compute({ banner_height_ft: 8, banner_width_ft: 20, centroid_height_ft: 12, wind_speed_mph: 40, drag_coefficient: 1.3, base_width_ft: 8, safety_factor: 1.5, available_ballast_lb: 2000 });
  assert.ok(near(r.area_sqft, 160), "160 sq ft");
  assert.ok(near(r.velocity_pressure_psf, 0.00256 * 40 * 40), "4.096 psf");
  assert.ok(near(r.wind_force_lb, 0.00256 * 1600 * 1.3 * 160), "852 lb force");
  assert.ok(near(r.overturning_moment_ftlb, 851.968 * 12), "10,224 ft-lb");
  assert.ok(near(r.resisting_arm_ft, 4), "half the base");
  assert.ok(near(r.required_ballast_lb, 851.968 * 12 * 1.5 / 4), "3834 lb required");
});

test("Ballast on hand sets the survivable wind speed (inverse square law)", () => {
  const r = compute({ banner_height_ft: 8, banner_width_ft: 20, centroid_height_ft: 12, wind_speed_mph: 40, drag_coefficient: 1.3, base_width_ft: 8, safety_factor: 1.5, available_ballast_lb: 2000 });
  assert.ok(near(r.capacity_speed_mph, Math.sqrt(2000 * 4 / (1.5 * 1.3 * 160 * 12 * 0.00256))), "28.9 mph on 2000 lb");
});

test("Guards: non-positive wind, safety factor below 1", () => {
  assert.ok(compute({ banner_height_ft: 8, banner_width_ft: 20, centroid_height_ft: 12, wind_speed_mph: 0, base_width_ft: 8 }).error, "wind positive");
  assert.ok(compute({ banner_height_ft: 8, banner_width_ft: 20, centroid_height_ft: 12, wind_speed_mph: 40, base_width_ft: 8, safety_factor: 0.5 }).error, "SF >= 1");
});

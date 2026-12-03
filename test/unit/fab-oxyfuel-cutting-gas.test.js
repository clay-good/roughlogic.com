// Oxy-fuel cutting gas usage and runtime: value-pin (calc-fab.js).
//
// computeOxyfuelCuttingGas: cut time = cut length / cut speed; gas used = flow x cut time / 60 (each
//   gas); runtime = cylinder volume / flow (each gas). Only the generic sweeps drove it. The arithmetic
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOxyfuelCuttingGas as compute } from "../../calc-fab.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100/20 cfh O2/fuel, 120 in at 15 ipm -> 8 min, 13.33/2.67 ft3, 2.44/16.5 hr", () => {
  const r = compute({ oxygen_cfh: 100, fuel_cfh: 20, cut_length_in: 120, cut_speed_ipm: 15 });
  assert.ok(near(r.cut_time_min, 120 / 15), "length / speed = 8 min");
  assert.ok(near(r.oxygen_used_ft3, 100 * 8 / 60), "O2 flow x time / 60 = 13.33 ft3");
  assert.ok(near(r.fuel_used_ft3, 20 * 8 / 60), "fuel flow x time / 60 = 2.67 ft3");
  assert.ok(near(r.oxygen_runtime_hr, 244 / 100), "default 244 ft3 O2 cyl / flow = 2.44 hr");
  assert.ok(near(r.fuel_runtime_hr, 330 / 20), "default 330 ft3 fuel cyl / flow = 16.5 hr");
});

test("Custom cylinder sizes carry through the runtime", () => {
  const r = compute({ oxygen_cfh: 100, fuel_cfh: 20, cut_length_in: 120, cut_speed_ipm: 15, oxygen_cyl_ft3: 300, fuel_cyl_ft3: 420 });
  assert.ok(near(r.oxygen_runtime_hr, 300 / 100), "3.0 hr");
  assert.ok(near(r.fuel_runtime_hr, 420 / 20), "21 hr");
});

test("Guards: both flows, cut length, cut speed positive", () => {
  assert.ok(compute({ oxygen_cfh: 0, fuel_cfh: 20, cut_length_in: 120, cut_speed_ipm: 15 }).error, "zero O2 refused");
  assert.ok(compute({ oxygen_cfh: 100, fuel_cfh: 0, cut_length_in: 120, cut_speed_ipm: 15 }).error, "zero fuel refused");
  assert.ok(compute({ oxygen_cfh: 100, fuel_cfh: 20, cut_length_in: 0, cut_speed_ipm: 15 }).error, "zero length refused");
  assert.ok(compute({ oxygen_cfh: 100, fuel_cfh: 20, cut_length_in: 120, cut_speed_ipm: 0 }).error, "zero speed refused");
});

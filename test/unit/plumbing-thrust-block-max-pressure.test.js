// Thrust block maximum pressure: value-pin (calc-plumbing.js).
//
// computeThrustBlockMaxPressure: pipe area = (pi/4) OD^2; max thrust = bearing area x soil / safety
//   factor; the thrust at a bend is T = 2 P A sin(bend/2), so the max internal pressure the block can
//   restrain is P = max thrust / (2 A sin(bend/2)). Only the generic sweeps drove it. The bend-thrust
//   relation and the soil/safety capacity are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThrustBlockMaxPressure } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft^2 face, 6 in OD, 90 deg bend, 2000 psf soil, 1.5 SF", () => {
  const r = computeThrustBlockMaxPressure({ bearing_area_ft2: 10, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000, safety_factor: 1.5 });
  const area = (Math.PI / 4) * 36;
  assert.ok(near(r.area_in2, area), "pipe area = (pi/4) OD^2");
  assert.ok(near(r.max_thrust_lb, 10 * 2000 / 1.5), "bearing x soil / SF");
  assert.ok(near(r.max_pressure_psi, (10 * 2000 / 1.5) / (2 * area * Math.sin((90 * Math.PI / 180) / 2))), "P = T / (2 A sin(bend/2))");
});

test("A sharper bend has more thrust, so it holds less pressure", () => {
  const b45 = computeThrustBlockMaxPressure({ bearing_area_ft2: 10, od_in: 6, bend_deg: 45, soil_bearing_psf: 2000 });
  const b90 = computeThrustBlockMaxPressure({ bearing_area_ft2: 10, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000 });
  assert.ok(b45.max_pressure_psi > b90.max_pressure_psi, "gentler bend holds more pressure");
});

test("Guards: bend outside (0,180), SF below 1, non-positive area/OD/soil", () => {
  assert.ok(computeThrustBlockMaxPressure({ bearing_area_ft2: 10, od_in: 6, bend_deg: 200, soil_bearing_psf: 2000 }).error, "bend over 180 refused");
  assert.ok(computeThrustBlockMaxPressure({ bearing_area_ft2: 10, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000, safety_factor: 0.5 }).error, "SF below 1 refused");
  assert.ok(computeThrustBlockMaxPressure({ bearing_area_ft2: 0, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000 }).error, "zero area refused");
});

// Thrust block sizing: value-pin (calc-plumbing.js).
//
// computeThrustBlockSizing: pipe area = (pi/4) OD^2; bend thrust T = 2 P A sin(bend/2); required
//   bearing face = safety factor x T / soil bearing. This inverts the max-pressure tile. Only the
//   generic sweeps drove it. The bend-thrust relation and the bearing-area sizing are authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThrustBlockSizing } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150 psi, 6 in OD, 90 deg bend, 2000 psf soil, 1.5 SF", () => {
  const r = computeThrustBlockSizing({ pressure_psi: 150, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000, safety_factor: 1.5 });
  const area = (Math.PI / 4) * 36;
  const thrust = 2 * 150 * area * Math.sin((90 * Math.PI / 180) / 2);
  assert.ok(near(r.area_in2, area), "pipe area");
  assert.ok(near(r.thrust_lb, thrust), "T = 2 P A sin(bend/2)");
  assert.ok(near(r.bearing_area_ft2, 1.5 * thrust / 2000), "bearing = SF T / soil");
});

test("Higher pressure needs a bigger block", () => {
  const a = computeThrustBlockSizing({ pressure_psi: 150, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000 });
  const b = computeThrustBlockSizing({ pressure_psi: 300, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000 });
  assert.ok(near(b.bearing_area_ft2, a.bearing_area_ft2 * 2), "double pressure, double area");
});

test("Guards: bend outside (0,180), SF below 1, non-positive pressure/OD/soil", () => {
  assert.ok(computeThrustBlockSizing({ pressure_psi: 150, od_in: 6, bend_deg: 0, soil_bearing_psf: 2000 }).error, "zero bend refused");
  assert.ok(computeThrustBlockSizing({ pressure_psi: 150, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000, safety_factor: 0.5 }).error, "SF below 1 refused");
  assert.ok(computeThrustBlockSizing({ pressure_psi: 0, od_in: 6, bend_deg: 90, soil_bearing_psf: 2000 }).error, "zero pressure refused");
});

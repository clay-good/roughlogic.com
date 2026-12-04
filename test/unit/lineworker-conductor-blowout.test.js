// Conductor blowout: value-pin (calc-lineworker.js).
//
// computeConductorBlowout: RUS 1724E-200 Eq. 5-1. Wind load per foot = pressure x diameter/12;
//   swing angle = atan(wind load / weight per foot) (depends only on the load/weight ratio);
//   blowout = (insulator string + sag) x sin(swing angle). Only the generic sweeps drove it.
//   Values authored from the RUS relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConductorBlowout as compute } from "../../calc-lineworker.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("ACSR Drake 1.108 in / 1.094 lb/ft, 9 psf, 12 ft sag, 10 ft clearance", () => {
  const r = compute({ conductor_diameter_in: 1.108, weight_lb_per_ft: 1.094, wind_pressure_psf: 9, sag_ft: 12, still_air_clearance_ft: 10 });
  assert.ok(near(r.wind_load_lb_per_ft, 9 * (1.108 / 12)), "0.831 lb/ft");
  assert.ok(near(r.swing_angle_deg, Math.atan(9 * (1.108 / 12) / 1.094) * 180 / Math.PI), "37.2 deg");
  assert.ok(near(r.blowout_ft, 12 * Math.sin(Math.atan(9 * (1.108 / 12) / 1.094))), "7.26 ft sideways");
  assert.ok(near(r.remaining_clearance_ft, 10 - r.blowout_ft), "2.74 ft left");
  assert.equal(r.clears, true);
});

test("The swing angle depends only on the load-to-weight ratio, not span or sag", () => {
  const a = compute({ conductor_diameter_in: 1.108, weight_lb_per_ft: 1.094, wind_pressure_psf: 9, sag_ft: 6, still_air_clearance_ft: 10 });
  const b = compute({ conductor_diameter_in: 1.108, weight_lb_per_ft: 1.094, wind_pressure_psf: 9, sag_ft: 24, still_air_clearance_ft: 10 });
  assert.ok(near(a.swing_angle_deg, b.swing_angle_deg), "same angle at any sag");
  assert.ok(near(b.blowout_ft, 4 * a.blowout_ft), "blowout proportional to sag");
});

test("Guards: non-positive diameter, sag", () => {
  assert.ok(compute({ conductor_diameter_in: 0, weight_lb_per_ft: 1.094, wind_pressure_psf: 9, sag_ft: 12 }).error, "diameter positive");
  assert.ok(compute({ conductor_diameter_in: 1.108, weight_lb_per_ft: 1.094, wind_pressure_psf: 9, sag_ft: 0 }).error, "sag positive");
});

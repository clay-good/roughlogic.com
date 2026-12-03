// Terzaghi vertical effective stress: value-pin (calc-geotech.js).
//
// computeSoilVerticalEffectiveStress: total stress = surcharge + moist unit weight to the water table +
//   saturated unit weight below it; pore pressure u = 62.4 x (depth below the table); effective stress
//   sigma' = sigma - u (equivalently the buoyant weight below the table). Only the generic sweeps drove
//   it. The effective-stress principle is authored here (Das / NAVFAC DM-7.01), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilVerticalEffectiveStress as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const GAMMA_W = 62.4;

test("20 ft, table at 10 ft, 120/125 pcf -> total 2450, u 624, effective 1826 psf", () => {
  const r = compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 125, depth_ft: 20, water_table_depth_ft: 10, surcharge_psf: 0 });
  assert.ok(near(r.total_stress_psf, 120 * 10 + 125 * 10), "moist to table + saturated below");
  assert.ok(near(r.pore_pressure_psf, GAMMA_W * 10), "62.4 x 10 ft below table");
  assert.ok(near(r.effective_stress_psf, 2450 - 624), "sigma - u = 1826");
  assert.ok(near(r.gamma_buoy_pcf, 125 - GAMMA_W), "buoyant weight 62.6 pcf");
});

test("A dry profile (table at or below the point) has no pore pressure; surcharge adds to both", () => {
  const dry = compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 125, depth_ft: 20, water_table_depth_ft: 20, surcharge_psf: 0 });
  assert.ok(near(dry.pore_pressure_psf, 0), "no water above the point");
  assert.ok(near(dry.effective_stress_psf, 120 * 20), "total = effective = 2400");
  const sur = compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 125, depth_ft: 20, water_table_depth_ft: 10, surcharge_psf: 500 });
  assert.ok(near(sur.total_stress_psf, 2450 + 500), "surcharge raises total");
  assert.ok(near(sur.effective_stress_psf, 1826 + 500), "and effective equally (no pore)");
});

test("Guards: missing water table, saturated weight not above water, non-positive depth", () => {
  assert.ok(compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 125, depth_ft: 20 }).error, "null water table refused");
  assert.ok(compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 60, depth_ft: 20, water_table_depth_ft: 10 }).error, "gamma_sat <= 62.4 refused");
  assert.ok(compute({ gamma_moist_pcf: 120, gamma_sat_pcf: 125, depth_ft: 0, water_table_depth_ft: 10 }).error, "zero depth refused");
});

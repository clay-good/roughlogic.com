// HDD annular pressure: value-pin (calc-trenchless.js).
//
// computeHddAnnularPressure: overburden = gamma depth / 144; hydrostatic = 0.052 ppg depth;
//   annular = hydrostatic + friction; limiting = overburden + cohesion/144; FoS = limiting /
//   annular. The governing station is the one with the lower FoS. Authored from the mud-pressure
//   balance, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHddAnnularPressure as compute } from "../../calc-trenchless.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft deep / 10 ft shallow, gamma 120, cohesion 500, 9.0 ppg, 5 psi friction", () => {
  const r = compute({ cover_depth_ft: 30, shallow_cover_ft: 10, soil_unit_weight_pcf: 120, soil_cohesion_psf: 500, fluid_density_ppg: 9.0, annular_friction_psi: 5, required_fs: 1.5 });
  assert.ok(near(r.overburden_psi, 120 * 30 / 144), "deep overburden = 25 psi");
  assert.ok(near(r.hydrostatic_psi, 0.052 * 9.0 * 30), "0.052 ppg depth = 14.04 psi");
  assert.ok(near(r.annular_pressure_psi, 14.04 + 5), "hydrostatic + friction = 19.04 psi");
  assert.ok(near(r.limiting_psi, 25 + 500 / 144), "overburden + cohesion/144 = 28.47 psi");
  assert.ok(near(r.factor_of_safety, (25 + 500 / 144) / 19.04), "~ 1.495");
});

test("the shallow station has the thinner margin and governs", () => {
  const r = compute({ cover_depth_ft: 30, shallow_cover_ft: 10, soil_unit_weight_pcf: 120, soil_cohesion_psf: 500, fluid_density_ppg: 9.0, annular_friction_psi: 5, required_fs: 1.5 });
  assert.ok(r.shallow_factor_of_safety < r.factor_of_safety, "less overburden up shallow");
  assert.equal(r.governing_station, "the shallow station");
});

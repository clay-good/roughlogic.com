// Wind on a solid freestanding sign (ASCE 7-22 §29.3): value-pin (calc-construction.js).
//
// computeWindSolidSign gives the design wind force F = qh x G x Cf x As (qh
// already carrying Kd) and the Case B eccentric moment M = F x 0.2 x B, where the
// resultant acts at a 0.2B eccentricity that twists the post and footing. Only the
// generic sweeps drove it. The force equation and the 0.2B Case B eccentricity are
// the ASCE 7-22 §29.3 / Figure 29.3-1 values, authored here from the standard,
// not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWindSolidSign } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("F = qh x G x Cf x As", () => {
  const r = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  assert.ok(near(r.wind_force_lb, 17 * 0.85 * 1.35 * 64), "force = product of the four factors");
  assert.ok(near(r.wind_force_lb, 1248.48), "1,248 lb");
});

test("Case B eccentric moment M = F x 0.2 x B", () => {
  const r = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  assert.ok(near(r.moment_caseb_lbft, r.wind_force_lb * 0.2 * 8), "moment = F x 0.2B");
  assert.ok(near(r.moment_caseb_lbft, 1997.5680000000002), "~1,998 lb-ft");
  // Independent of the force anchor: 0.2B eccentricity means M/F = 0.2 x width.
  assert.ok(near(r.moment_caseb_lbft / r.wind_force_lb, 0.2 * 8), "eccentricity arm = 0.2 x B = 1.6 ft");
});

test("The gust factor defaults to the 0.85 rigid value", () => {
  const def = computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  const explicit = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  assert.ok(near(def.wind_force_lb, explicit.wind_force_lb), "omitting G uses 0.85");
  assert.ok(near(def.wind_force_lb, 17 * 0.85 * 1.35 * 64), "default is exactly 0.85");
});

test("Force is linear in each of qh, G, Cf, and As", () => {
  const base = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  const dq = computeWindSolidSign({ velocity_pressure_psf: 34, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  const dA = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 1.35, solid_area_ft2: 128, width_ft: 8 });
  const dCf = computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 0.85, force_coefficient: 2.70, solid_area_ft2: 64, width_ft: 8 });
  assert.ok(near(dq.wind_force_lb, 2 * base.wind_force_lb), "double qh doubles F");
  assert.ok(near(dA.wind_force_lb, 2 * base.wind_force_lb), "double area doubles F");
  assert.ok(near(dCf.wind_force_lb, 2 * base.wind_force_lb), "double Cf doubles F");
});

test("The Case B moment also scales with the sign width B", () => {
  const narrow = computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 });
  const wide = computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 16 });
  assert.ok(near(wide.wind_force_lb, narrow.wind_force_lb), "same force (area unchanged)");
  assert.ok(near(wide.moment_caseb_lbft, 2 * narrow.moment_caseb_lbft), "double B doubles the Case B torsion");
});

test("Bad gust factor and non-positive inputs are refused", () => {
  assert.ok(computeWindSolidSign({ velocity_pressure_psf: 0, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 }).error, "zero qh refused");
  assert.ok(computeWindSolidSign({ velocity_pressure_psf: 17, gust_factor: 2.5, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 8 }).error, "G > 2 refused");
  assert.ok(computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 0, solid_area_ft2: 64, width_ft: 8 }).error, "zero Cf refused");
  assert.ok(computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 1.35, solid_area_ft2: 0, width_ft: 8 }).error, "zero area refused");
  assert.ok(computeWindSolidSign({ velocity_pressure_psf: 17, force_coefficient: 1.35, solid_area_ft2: 64, width_ft: 0 }).error, "zero width refused");
});

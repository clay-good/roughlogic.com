// Awning/canopy wind and snow load: value-pin (calc-specialtytrades.js).
//
// computeAwningCanopyLoad: velocity pressure q = 0.00256 V^2 Kz Kzt Kd (ASCE 7); a canopy uses
//   NET coefficients, so uplift = q Cn_uplift, downward = q Cn_down; snow pf = 0.7 Ce Ct pg
//   (ASCE 7-22, no Is); net uplift = uplift force - dead. Authored from ASCE 7, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAwningCanopyLoad as compute } from "../../calc-specialtytrades.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12x20 ft canopy, 115 mph, Kz 0.98 Kd 0.85, Cn 1.2/0.7, pg 30", () => {
  const r = compute({ projection_ft: 12, width_ft: 20, wind_speed_mph: 115, kz: 0.98, kzt: 1, kd: 0.85, cn_uplift: 1.2, cn_downward: 0.7, ground_snow_psf: 30, ce: 1, ct: 1, dead_load_psf: 3 });
  const q = 0.00256 * 115 * 115 * 0.98 * 1 * 0.85;
  assert.ok(near(r.area_sqft, 240));
  assert.ok(near(r.q_psf, q), "0.00256 V^2 Kz Kzt Kd ~ 28.2 psf");
  assert.ok(near(r.uplift_psf, q * 1.2), "q x Cn_uplift ~ 33.8 psf");
  assert.ok(near(r.uplift_force_lb, q * 1.2 * 240), "~ 8122 lb up");
  assert.ok(near(r.snow_pf_psf, 0.7 * 1 * 1 * 30), "0.7 Ce Ct pg = 21 psf");
  assert.ok(near(r.snow_force_lb, 21 * 240), "5040 lb");
  assert.equal(r.uplift_governs, true, "net uplift beats the gravity case");
});

test("a canopy heavy enough to cancel the uplift flips the governing case", () => {
  const r = compute({ projection_ft: 12, width_ft: 20, wind_speed_mph: 115, kz: 0.98, kzt: 1, kd: 0.85, cn_uplift: 1.2, cn_downward: 0.7, ground_snow_psf: 30, ce: 1, ct: 1, dead_load_psf: 40 });
  assert.equal(r.uplift_governs, false, "40 psf dead load outweighs the net uplift");
});

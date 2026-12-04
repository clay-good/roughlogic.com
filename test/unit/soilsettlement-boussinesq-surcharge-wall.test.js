// Boussinesq line-load surcharge on a rigid wall: value-pin (calc-soilsettlement.js).
//
// computeBoussinesqSurchargeWall: NAVFAC DM-7.2 modified-Boussinesq lateral pressure from a line load
//   qL at setback x, depth z, wall height H, m = x/H, n = z/H. For m <= 0.4: sigma_h = (0.20 qL/H)
//   n/(0.16 + n^2)^2; for m > 0.4: sigma_h = (1.28 qL/H)(m^2 n)/(m^2 + n^2)^2. Authored from NAVFAC
//   DM-7.2, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBoussinesqSurchargeWall as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Near load m = 0.3 <= 0.4 uses the 0.20 form", () => {
  const r = compute({ ql_plf: 1000, h_ft: 10, x_ft: 3, z_ft: 5 });
  assert.ok(near(r.m_ratio, 0.3), "x/H = 0.3");
  assert.ok(near(r.n_ratio, 0.5), "z/H = 0.5");
  const s = (0.20 * 1000 / 10) * 0.5 / Math.pow(0.16 + 0.25, 2);
  assert.ok(near(r.sigma_h_psf, s), "59.49 psf");
});

test("Far load m = 0.6 > 0.4 uses the 1.28 form", () => {
  const r = compute({ ql_plf: 1000, h_ft: 10, x_ft: 6, z_ft: 5 });
  assert.ok(near(r.m_ratio, 0.6), "x/H = 0.6");
  const s = (1.28 * 1000 / 10) * (0.36 * 0.5) / Math.pow(0.36 + 0.25, 2);
  assert.ok(near(r.sigma_h_psf, s), "61.92 psf");
});

test("Guards: nonpositive load, depth below the wall", () => {
  assert.ok(compute({ ql_plf: 0, h_ft: 10, x_ft: 3, z_ft: 5 }).error, "qL > 0");
  assert.ok(compute({ ql_plf: 1000, h_ft: 10, x_ft: 3, z_ft: 12 }).error, "z <= H");
});

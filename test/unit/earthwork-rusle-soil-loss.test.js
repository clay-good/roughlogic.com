// RUSLE sheet-and-rill soil loss: value-pin (calc-earthwork.js).
//
// computeRusleSoilLoss: A = R x K x LS x C x P (tons/acre/yr); site loss = A x acres. C and P are at
//   most 1 (bare fallow / no support practice). Only the generic sweeps drove it. The RUSLE product
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRusleSoilLoss } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R 200, K 0.3, LS 1.5, C 0.1, P 1.0, 5 ac -> 9 tons/ac/yr, 45 tons/yr", () => {
  const r = computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 0.1, p_factor: 1.0, acres: 5 });
  assert.ok(near(r.a_tons_ac_yr, 200 * 0.3 * 1.5 * 0.1 * 1.0), "A = R K LS C P");
  assert.equal(r.a_tons_ac_yr, 9);
  assert.equal(r.site_tons_yr, 45, "A x acres");
});

test("The C factor is the lever: mulch/blanket cuts the loss", () => {
  const bare = computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 1.0, p_factor: 1.0, acres: 5 });
  const mulched = computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 0.1, p_factor: 1.0, acres: 5 });
  assert.ok(near(mulched.a_tons_ac_yr, bare.a_tons_ac_yr * 0.1), "C 0.1 cuts the loss to a tenth");
  const sited = computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 0.1, p_factor: 1.0, acres: 10 });
  assert.ok(near(sited.site_tons_yr, mulched.site_tons_yr * 2), "site loss is linear in area");
});

test("Guards: missing C/P, negative factors, C or P over 1, non-positive acres", () => {
  assert.ok(computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: null, p_factor: 1, acres: 5 }).error, "missing C refused");
  assert.ok(computeRusleSoilLoss({ r_factor: -1, k_factor: 0.3, ls_factor: 1.5, c_factor: 0.1, p_factor: 1, acres: 5 }).error, "negative R refused");
  assert.ok(computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 1.5, p_factor: 1, acres: 5 }).error, "C over 1 refused");
  assert.ok(computeRusleSoilLoss({ r_factor: 200, k_factor: 0.3, ls_factor: 1.5, c_factor: 0.1, p_factor: 1, acres: 0 }).error, "zero acres refused");
});

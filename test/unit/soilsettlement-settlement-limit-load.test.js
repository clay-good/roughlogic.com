// Settlement-limited allowable load: value-pin (calc-soilsettlement.js).
//
// computeSettlementLimitLoad inverts the NC primary-settlement law: with sc_ft = Sc_allow/12,
//   stress ratio = 10^(sc_ft (1+e0)/(Cc H)), d_sigma = sigma'0 (ratio - 1). Authored from the inverse
//   of Sc = (Cc H/(1+e0)) log10((sigma'0 + d_sigma)/sigma'0), not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSettlementLimitLoad as compute } from "../../calc-soilsettlement.js";
import { computeSoilConsolidationSettlement as forward } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1 in allowable, Cc 0.3, 10 ft, e0 0.8, sigma'0 2000 psf", () => {
  const r = compute({ sc_allow_in: 1, cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000 });
  const sr = Math.pow(10, (1 / 12) * 1.8 / (0.3 * 10));
  assert.ok(near(r.stress_ratio, sr), "10^0.05 = 1.12202");
  assert.ok(near(r.dsig_psf, 2000 * (sr - 1)), "244.04 psf");
  assert.ok(near(r.final_stress_psf, 2000 + 2000 * (sr - 1)), "2244.04 psf");
});

test("Feeding d_sigma back through the forward tile reproduces the allowable settlement", () => {
  const r = compute({ sc_allow_in: 1, cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000 });
  const f = forward({ cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000, dsig_psf: r.dsig_psf });
  assert.ok(near(f.sc_in, 1), "round-trips to 1 in");
});

test("Guards: nonpositive allowable, nonpositive Cc", () => {
  assert.ok(compute({ sc_allow_in: 0, cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000 }).error, "Sc > 0");
  assert.ok(compute({ sc_allow_in: 1, cc: 0, h_ft: 10, e0: 0.8, sig0_psf: 2000 }).error, "Cc > 0");
});

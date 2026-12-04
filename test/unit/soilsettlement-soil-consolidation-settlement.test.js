// Normally-consolidated primary settlement: value-pin (calc-soilsettlement.js).
//
// computeSoilConsolidationSettlement: Terzaghi NC primary consolidation
//   Sc = (Cc H/(1+e0)) log10((sigma'0 + d_sigma)/sigma'0). Authored from the Terzaghi law, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilConsolidationSettlement as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Cc 0.3, 10 ft, e0 0.8, sigma'0 2000, d_sigma 2000 (stress doubles)", () => {
  const r = compute({ cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000, dsig_psf: 2000 });
  const sc = (0.3 * 10 / 1.8) * Math.log10(4000 / 2000);
  assert.ok(near(r.sc_ft, sc), "0.5017 ft");
  assert.ok(near(r.sc_in, sc * 12), "6.021 in");
});

test("Settlement grows with the log of the stress ratio, not the stress", () => {
  const a = compute({ cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 1000, dsig_psf: 1000 });
  const b = compute({ cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000, dsig_psf: 2000 });
  assert.ok(near(a.sc_ft, b.sc_ft), "same doubling ratio -> same settlement");
});

test("Guards: nonpositive Cc, negative stress increase", () => {
  assert.ok(compute({ cc: 0, h_ft: 10, e0: 0.8, sig0_psf: 2000, dsig_psf: 2000 }).error, "Cc > 0");
  assert.ok(compute({ cc: 0.3, h_ft: 10, e0: 0.8, sig0_psf: 2000, dsig_psf: -1 }).error, "d_sigma >= 0");
});

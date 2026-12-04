// Over-consolidated primary settlement: value-pin (calc-soilsettlement.js).
//
// computeOverconsolidatedSettlement: with factor = H/(1+e0), settlement follows Cr below the
//   preconsolidation stress sigma'p and Cc beyond it. If final <= sigma'p: Sc = Cr factor
//   log10(final/sigma'0). Else: Sc = Cr factor log10(sigma'p/sigma'0) + Cc factor log10(final/sigma'p).
//   OCR = sigma'p/sigma'0. Authored from Terzaghi recompression/virgin split, not the code. Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOverconsolidatedSettlement as compute } from "../../calc-soilsettlement.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Load stays below sigma'p: recompression only", () => {
  const r = compute({ cc: 0.3, cr: 0.05, h_ft: 10, e0: 0.8, sig0_psf: 2000, sigp_psf: 4000, dsig_psf: 1000 });
  const f = 10 / 1.8;
  assert.ok(near(r.sc_ft, 0.05 * f * Math.log10(3000 / 2000)), "0.04891 ft on the flat Cr curve");
  assert.ok(near(r.sc_in, 0.05 * f * Math.log10(3000 / 2000) * 12), "0.587 in");
  assert.ok(near(r.ocr, 2), "sigma'p/sigma'0 = 2");
  assert.equal(r.crosses_preconsolidation, false);
});

test("Load crosses sigma'p: recompression term plus virgin term", () => {
  const r = compute({ cc: 0.3, cr: 0.05, h_ft: 10, e0: 0.8, sig0_psf: 2000, sigp_psf: 3000, dsig_psf: 3000 });
  const f = 10 / 1.8;
  const sc = 0.05 * f * Math.log10(3000 / 2000) + 0.3 * f * Math.log10(5000 / 3000);
  assert.ok(near(r.sc_ft, sc), "0.4187 ft");
  assert.equal(r.crosses_preconsolidation, true);
});

test("Guards: Cr exceeding Cc, sigma'p below sigma'0", () => {
  assert.ok(compute({ cc: 0.3, cr: 0.4, h_ft: 10, e0: 0.8, sig0_psf: 2000, sigp_psf: 4000, dsig_psf: 1000 }).error, "Cr <= Cc");
  assert.ok(compute({ cc: 0.3, cr: 0.05, h_ft: 10, e0: 0.8, sig0_psf: 2000, sigp_psf: 1500, dsig_psf: 1000 }).error, "sigma'p >= sigma'0");
});

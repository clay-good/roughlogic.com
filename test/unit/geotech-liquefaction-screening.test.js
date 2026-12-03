// Seed-Idriss simplified liquefaction-triggering screen: value-pin (calc-geotech.js).
//
// computeLiquefactionScreening: the stress-reduction factor rd is a Youd et al. (2001) piecewise line in
//   depth; CSR = 0.65 amax (sigma_v/sigma'_v) rd; FS = (CRR/CSR) x MSF, liquefiable when FS < 1. Only the
//   generic sweeps drove it. The CSR relation and the rd depth law are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLiquefactionScreening as compute } from "../../calc-geotech.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("amax 0.30, sv 2000, sv' 1200, z 16.4 ft, CRR 0.20 -> rd 0.962, CSR 0.313, FS 0.64 liquefiable", () => {
  const r = compute({ amax_g: 0.30, sigma_v_psf: 2000, sigma_vp_psf: 1200, depth_ft: 16.4042, crr: 0.20, msf: 1.0 });
  assert.ok(near(r.rd, 1 - 0.00233172 * 16.4042), "shallow branch 1 - 0.00233172 z");
  assert.ok(near(r.rd, 0.961748, 1e-5), "rd ~0.962");
  assert.ok(near(r.csr, 0.65 * 0.30 * (2000 / 1200) * r.rd), "0.65 amax (sv/sv') rd");
  assert.ok(near(r.csr, 0.312568, 1e-5), "CSR ~0.313");
  assert.ok(near(r.fs, (0.20 / r.csr) * 1.0), "(CRR/CSR) MSF");
  assert.equal(r.liquefiable, true, "FS < 1");
});

test("The rd depth law switches to the Youd second branch below 30.02 ft", () => {
  const r = compute({ amax_g: 0.30, sigma_v_psf: 2000, sigma_vp_psf: 1200, depth_ft: 50, crr: 0.20, msf: 1.0 });
  assert.ok(near(r.rd, 1.174 - 0.00813816 * 50), "1.174 - 0.00813816 z for 30.02-75.46 ft");
});

test("Guards: effective stress above total, non-positive inputs", () => {
  assert.ok(compute({ amax_g: 0.30, sigma_v_psf: 1200, sigma_vp_psf: 2000, depth_ft: 16, crr: 0.2 }).error, "sv' > sv refused");
  assert.ok(compute({ amax_g: 0, sigma_v_psf: 2000, sigma_vp_psf: 1200, depth_ft: 16, crr: 0.2 }).error, "zero amax refused");
  assert.ok(compute({ amax_g: 0.30, sigma_v_psf: 2000, sigma_vp_psf: 1200, depth_ft: 16, crr: 0 }).error, "zero CRR refused");
});

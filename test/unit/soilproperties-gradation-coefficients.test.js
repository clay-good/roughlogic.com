// USCS gradation coefficients: value-pin (calc-soilproperties.js).
//
// computeSoilGradationCoefficients: Cu = D60/D10, Cc = D30^2/(D10 D60) (ASTM D2487).
//   Well-graded needs Cu >= 4 (gravel) or >= 6 (sand) AND 1 <= Cc <= 3. Hazen k = D10^2 cm/s,
//   valid only for a uniform clean sand (Cu < 5, D10 0.1-3 mm, < 5% fines). Authored from
//   D2487 / Hazen, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilGradationCoefficients as compute } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D10 0.1, D30 0.5, D60 1.0 mm, 60% passing #4 -> well-graded sand (SW)", () => {
  const r = compute({ d10_mm: 0.1, d30_mm: 0.5, d60_mm: 1.0, pct_coarse_passing_no4: 60, pct_fines: 0 });
  assert.ok(near(r.cu, 1.0 / 0.1), "Cu = D60/D10 = 10");
  assert.ok(near(r.cc, (0.5 * 0.5) / (0.1 * 1.0)), "Cc = D30^2/(D10 D60) = 2.5");
  assert.equal(r.coarse_type, "sand", "majority passes the #4");
  assert.equal(r.cu_threshold, 6, "sand needs Cu >= 6");
  assert.equal(r.well_graded, true, "Cu 10 >= 6 and Cc 2.5 in [1,3]");
  assert.equal(r.uscs_symbol, "SW");
  assert.ok(near(r.hazen_k_cm_s, 0.1 * 0.1), "Hazen k = D10^2 = 0.01 cm/s");
  assert.equal(r.hazen_valid, false, "Cu 10 is not < 5, so Hazen does not apply");
});

test("most of the coarse fraction retained on the #4 reads gravel", () => {
  const r = compute({ d10_mm: 0.5, d30_mm: 3, d60_mm: 10, pct_coarse_passing_no4: 30, pct_fines: 0 });
  assert.equal(r.coarse_type, "gravel", "< 50% passes #4");
  assert.equal(r.cu_threshold, 4, "gravel needs Cu >= 4");
});

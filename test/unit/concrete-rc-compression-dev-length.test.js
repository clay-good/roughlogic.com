// ACI 318-19 compression development length: value-pin (calc-concrete.js).
//
// computeRcCompressionDevLength is ACI 318-19 25.4.9.2:
// ldc = max(fy*psi_r/(50*lambda*sqrt(f'c))*db, 0.0003*fy*psi_r*db, 8 in), with
// sqrt(f'c) capped at 100 psi (25.4.1.4). The 0.0003*fy term governs at high
// f'c where the sqrt term keeps shrinking. Only the generic bounds sweeps drove
// it; no test pinned the values. These are the ACI 25.4.9 equations, not read
// from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRcCompressionDevLength } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Example #8 bar: term1 = fy/(50 lambda sqrt(f'c)) db governs", () => {
  const r = computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 4000, lambda: 1.0, psi_r: 1.0 });
  assert.ok(near(r.term1_in, 60000 * 1.0 / (50 * 1.0 * Math.sqrt(4000)) * 1.0), "term1 formula");
  assert.ok(Math.abs(r.term1_in - 18.974) < 0.01, `term1 ~18.97 in, got ${r.term1_in}`);
  assert.ok(near(r.term2_in, 0.0003 * 60000 * 1.0 * 1.0), "term2 = 0.0003 fy psi_r db");
  assert.ok(near(r.term2_in, 18.0), `term2 = 18.0 in, got ${r.term2_in}`);
  assert.ok(near(r.ldc_in, r.term1_in), "term1 governs (18.97 > 18.0 > 8)");
  assert.equal(r.governing, "term1: fy / (50 lambda sqrt(f'c))", "term1 governing label");
});

test("The 0.0003 fy floor governs at high f'c", () => {
  const r = computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 10000, lambda: 1.0, psi_r: 1.0 });
  // sqrt(10000) = 100 (at the cap): term1 = 60000/(50*100) = 12.0
  assert.ok(near(r.term1_in, 12.0), `term1 = 12.0 in, got ${r.term1_in}`);
  assert.ok(near(r.term2_in, 18.0), "term2 floor = 18.0 in");
  assert.ok(near(r.ldc_in, 18.0), "term2 governs");
  assert.equal(r.governing, "term2: 0.0003 fy floor", "term2 governing label");
});

test("sqrt(f'c) is frozen at the 100 psi cap above 10,000 psi", () => {
  const at10k = computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 10000 });
  const at16k = computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 16000 });
  assert.ok(near(at16k.term1_in, at10k.term1_in), "term1 does not shrink past f'c = 10,000 psi");
  assert.ok(near(at16k.term1_in, 12.0), "frozen at 12.0 in");
});

test("Confinement psi_r = 0.75 cuts both terms proportionally", () => {
  const r = computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 4000, lambda: 1.0, psi_r: 0.75 });
  assert.ok(near(r.term1_in, 60000 * 0.75 / (50 * Math.sqrt(4000)) * 1.0), "term1 with psi_r 0.75");
  assert.ok(Math.abs(r.term1_in - 14.230) < 0.01, `term1 ~14.23 in, got ${r.term1_in}`);
  assert.ok(near(r.term2_in, 0.0003 * 60000 * 0.75), "term2 with psi_r 0.75 = 13.5");
});

test("A small bar hits the 8 in minimum", () => {
  const r = computeRcCompressionDevLength({ bar_diameter_in: 0.375, fy_psi: 60000, fc_psi: 4000 });
  assert.ok(r.term1_in < 8 && r.term2_in < 8, "both computed terms below 8 in");
  assert.ok(near(r.ldc_in, 8.0), "ldc floored at 8 in");
  assert.equal(r.governing, "8 in minimum", "minimum governs");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeRcCompressionDevLength({ bar_diameter_in: 0, fy_psi: 60000, fc_psi: 4000 }).error, "db <= 0");
  assert.ok(computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 0, fc_psi: 4000 }).error, "fy <= 0");
  assert.ok(computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 4000, lambda: 1.5 }).error, "lambda > 1");
  assert.ok(computeRcCompressionDevLength({ bar_diameter_in: 1.0, fy_psi: 60000, fc_psi: 4000, psi_r: 0.5 }).error, "psi_r below 0.75");
});

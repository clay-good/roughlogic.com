// Two-proportion z-test: value-pin (calc-educationassessment.js).
//
// computeTwoProportionZTest: pooled p = (x1+x2)/(n1+n2); z = (p1 - p2) / sqrt(p(1-p)(1/n1 +
//   1/n2)); two-sided p = 2(1 - Phi(|z|)); CI uses the unpooled SE with z* = 1.95996. Authored
//   from the z-test definition and a scipy reference, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTwoProportionZTest as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("45/100 vs 30/100 -> z 2.191, p 0.0285", () => {
  const r = compute({ x1: 45, n1: 100, x2: 30, n2: 100 });
  assert.ok(near(r.p1, 0.45));
  assert.ok(near(r.p2, 0.30));
  assert.ok(near(r.pooled_p, 75 / 200), "(x1+x2)/(n1+n2) = 0.375");
  const se = Math.sqrt(0.375 * 0.625 * (1 / 100 + 1 / 100));
  assert.ok(near(r.z_stat, (0.45 - 0.30) / se), "~ 2.1909");
  assert.ok(Math.abs(r.p_value - 0.02846) < 2e-3, "scipy two-sided p ~ 0.0285");
  const seU = Math.sqrt(0.45 * 0.55 / 100 + 0.30 * 0.70 / 100);
  assert.ok(near(r.ci_low, 0.15 - 1.959963984540054 * seU), "unpooled CI low ~ 0.0174");
  assert.ok(near(r.ci_high, 0.15 + 1.959963984540054 * seU), "unpooled CI high ~ 0.2826");
});

test("a success count above its total is rejected", () => {
  const r = compute({ x1: 120, n1: 100, x2: 30, n2: 100 });
  assert.ok(r.error, "successes must be <= total");
});

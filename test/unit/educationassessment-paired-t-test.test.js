// Paired t-test: value-pin (calc-educationassessment.js).
//
// computePairedTTest: t = d_bar / (s_d / sqrt(n)) on df = n - 1; two-sided p =
//   2(1 - T_cdf(|t|, df)). Authored from the paired t-test definition and a scipy reference
//   p-value, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePairedTTest as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("mean diff 5, SD diff 8, 16 pairs -> t 2.5 on 15 df, p 0.0245", () => {
  const r = compute({ mean_diff: 5, sd_diff: 8, n_pairs: 16 });
  assert.ok(near(r.se, 8 / Math.sqrt(16)), "s_d/sqrt(n) = 2");
  assert.ok(near(r.t_stat, 5 / 2), "d_bar/se = 2.5");
  assert.equal(r.df, 15, "n - 1");
  assert.ok(Math.abs(r.p_value - 0.02451) < 2e-3, "scipy two-sided p ~ 0.0245");
  assert.equal(r.significant, true, "significant at 0.05");
});

test("a fractional pair count is rejected", () => {
  const r = compute({ mean_diff: 5, sd_diff: 8, n_pairs: 16.5 });
  assert.ok(r.error, "pairs must be a whole number");
});

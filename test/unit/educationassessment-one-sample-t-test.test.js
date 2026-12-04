// One-sample t-test: value-pin (calc-educationassessment.js).
//
// computeOneSampleTTest: t = (xbar - mu0) / (s / sqrt(n)) on df = n - 1; two-sided p =
//   2(1 - T_cdf(|t|, df)). Authored from the t-test definition and a scipy reference p-value,
//   not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOneSampleTTest as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("n 25, mean 16.1, SD 0.3, vs 16.0 -> t 1.667 on 24 df, p 0.109", () => {
  const r = compute({ sample_mean: 16.1, sample_sd: 0.3, n: 25, hypothesized_mean: 16.0 });
  assert.ok(near(r.se, 0.3 / Math.sqrt(25)), "s/sqrt(n) = 0.06");
  assert.ok(near(r.t_stat, (16.1 - 16.0) / (0.3 / Math.sqrt(25))), "(xbar - mu0)/se = 1.6667");
  assert.equal(r.df, 24, "n - 1");
  assert.ok(near(r.mean_diff, 0.1));
  assert.ok(Math.abs(r.p_value - 0.1086) < 2e-3, "scipy two-sided p ~ 0.1086");
  assert.equal(r.significant, false, "not significant at 0.05");
});

test("fewer than 2 observations is rejected", () => {
  const r = compute({ sample_mean: 16.1, sample_sd: 0.3, n: 1, hypothesized_mean: 16.0 });
  assert.ok(r.error, "need n >= 2");
});

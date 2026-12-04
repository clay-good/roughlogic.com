import { test } from "node:test";
import assert from "node:assert/strict";
import { computeSampleSizeForMargin } from "../../calc-edu.js";

// Sample size for a target margin of error on a proportion. Expected values
// authored from the published formula, NOT read from the code:
//   n = z^2 * p(1-p) / E^2 , rounded UP
// z is the two-sided critical value: 95% = 1.9600, 99% = 2.5758.
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("worst-case p=0.5, 95% CI, 5% MoE -> 385 (exact 384.16)", () => {
  const r = computeSampleSizeForMargin({ proportion: 0.5, target_moe: 0.05, confidence_pct: 95 });
  assert.equal(r.z_critical, 1.96);
  assert.ok(near(r.exact_n, 1.96 ** 2 * 0.5 * 0.5 / 0.05 ** 2));
  assert.ok(near(r.exact_n, 384.16));
  assert.equal(r.required_n, 385); // ceil
});

test("a planning proportion off 0.5 lowers n; 99% raises it", () => {
  const r = computeSampleSizeForMargin({ proportion: 0.2, target_moe: 0.05, confidence_pct: 99 });
  const z = 2.5758;
  assert.ok(near(r.exact_n, z * z * 0.2 * 0.8 / 0.05 ** 2));
  assert.equal(r.required_n, Math.ceil(r.exact_n - 1e-9));
  assert.equal(r.z_critical, z);
});

test("guards: known confidence level, proportion in (0,1), MoE in (0,1)", () => {
  assert.ok(computeSampleSizeForMargin({ proportion: 0.5, target_moe: 0.05, confidence_pct: 93 }).error);
  assert.ok(computeSampleSizeForMargin({ proportion: 0, target_moe: 0.05, confidence_pct: 95 }).error);
  assert.ok(computeSampleSizeForMargin({ proportion: 0.5, target_moe: 0, confidence_pct: 95 }).error);
  assert.ok(computeSampleSizeForMargin({ proportion: 0.5, target_moe: 1, confidence_pct: 95 }).error);
});

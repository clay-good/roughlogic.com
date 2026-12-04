// Spearman rank correlation: value-pin (calc-educationassessment.js).
//
// computeSpearman: rho = Pearson's r on the ranks; with no ties that equals
//   1 - 6 sum(d^2) / (n(n^2 - 1)); t = rho sqrt(n-2) / sqrt(1 - rho^2) on n-2 df. Authored from
//   the Spearman definition and a scipy reference p, not the code. Only the generic sweeps
//   drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpearman as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("x [10,20,30,40,50], y [12,25,20,45,60] -> rho 0.9", () => {
  const r = compute({ x_values: [10, 20, 30, 40, 50], y_values: [12, 25, 20, 45, 60] });
  // Ranks x 1-5, ranks y 1,3,2,4,5; d^2 sum = 2; rho = 1 - 6(2)/(5(24)).
  const rho = 1 - 6 * 2 / (5 * (25 - 1));
  assert.ok(near(r.rho, rho), "1 - 6 sum d^2 / (n(n^2-1)) = 0.9");
  assert.ok(near(r.rho_squared, 0.81));
  assert.equal(r.df, 3, "n - 2");
  assert.equal(r.direction, "positive");
  assert.ok(near(r.t, rho * Math.sqrt(3) / Math.sqrt(1 - 0.81)), "t = rho sqrt(df)/sqrt(1-rho^2) ~ 3.576");
  assert.ok(Math.abs(r.p_value - 0.03739) < 2e-3, "scipy two-sided p ~ 0.0374");
});

test("fewer than 3 paired values is rejected", () => {
  const r = compute({ x_values: [1, 2], y_values: [2, 4] });
  assert.ok(r.error, "need at least 3 pairs");
});

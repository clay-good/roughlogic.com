// Chi-square test of independence: value-pin (calc-educationassessment.js).
//
// computeChiSquareIndependence: expected E = row total x col total / grand total; chi2 =
//   sum (O - E)^2 / E on (r-1)(c-1) df; Cramer's V = sqrt(chi2 / (N min(r-1, c-1))). Authored
//   from the chi-square definition and a scipy reference p, not the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChiSquareIndependence as compute } from "../../calc-educationassessment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 2x2 table [[20,30],[30,20]] -> chi2 4.0 on 1 df, V 0.2", () => {
  const r = compute({ table_text: "20 30\n30 20" });
  // Every margin is 50 and N = 100, so every expected cell is 25.
  assert.ok(near(r.min_expected, 25), "E = 50 x 50 / 100");
  assert.ok(near(r.chi_square, 4 * Math.pow(20 - 25, 2) / 25), "4 x (5^2/25) = 4.0");
  assert.equal(r.df, 1, "(2-1)(2-1)");
  assert.ok(near(r.cramers_v, Math.sqrt(4 / (100 * 1))), "sqrt(chi2/(N x 1)) = 0.2");
  assert.ok(near(r.n_total, 100));
  assert.ok(Math.abs(r.p_value - 0.04550) < 2e-3, "scipy p ~ 0.0455");
  assert.equal(r.significant, true);
});

test("ragged rows are rejected", () => {
  const r = compute({ table_text: "20 30\n30" });
  assert.ok(r.error, "every row needs the same number of columns");
});

test("chi-square independence: alpha sets the significance cut (2026-12-07)", () => {
  // 2x2 [[20, 30], [30, 20]]: every expected cell is 25, chi2 = 4 x 25/25 = 4 on 1 df, p = 0.0455.
  const r = compute({ table_text: "20 30\n30 20" });
  assert.ok(Math.abs(r.chi_square - 4) < 1e-12);
  assert.equal(r.alpha, 0.05);
  assert.equal(r.significant, true);
  assert.equal(compute({ table_text: "20 30\n30 20", alpha: 0.01 }).significant, false);
  for (const bad of [0, 1, 1.5, -0.1]) assert.ok("error" in compute({ table_text: "20 30\n30 20", alpha: bad }), String(bad));
});

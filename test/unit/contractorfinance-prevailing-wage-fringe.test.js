// Prevailing-wage fringe, cash vs bona-fide plan (Davis-Bacon): value-pin (calc-contractorfinance.js).
//
// computePrevailingWageFringe: package = base + fringe. Paid as cash, the whole package is taxable, so
//   cash cost = package x (1 + tax%). Funded through a bona-fide plan, the fringe is not wages, so
//   plan cost = package + base x tax% only. The employer saving = fringe x tax%. Authored from the
//   Davis-Bacon treatment, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePrevailingWageFringe as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$30 base + $15 fringe at 7.65% payroll tax", () => {
  const r = compute({ base_wage_hr: 30, fringe_hr: 15, payroll_tax: 7.65 });
  assert.ok(near(r.package_hr, 45), "30 + 15");
  assert.ok(near(r.cash_cost_hr, 45 + 45 * 0.0765), "package taxed in full");
  assert.ok(near(r.plan_cost_hr, 45 + 30 * 0.0765), "only the base is taxed");
  assert.ok(near(r.savings_hr, 15 * 0.0765), "fringe x tax rate");
});

test("a bona-fide plan always costs less than cash when tax and fringe are positive", () => {
  const r = compute({ base_wage_hr: 40, fringe_hr: 12, payroll_tax: 10 });
  assert.ok(r.plan_cost_hr < r.cash_cost_hr);
  assert.ok(near(r.cash_cost_hr - r.plan_cost_hr, r.savings_hr), "the gap is the fringe tax saving");
  assert.ok(near(r.savings_hr, 12 * 0.10), "12 * 10%");
});

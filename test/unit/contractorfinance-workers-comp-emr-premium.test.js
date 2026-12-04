// Workers-comp premium and the experience mod (EMR): value-pin (calc-contractorfinance.js).
//
// computeWorkersCompEmrPremium: manual premium = payroll / 100 x class rate (rate per $100 of payroll);
//   actual premium = manual x EMR; EMR swing = manual x (1 - EMR); cost per $100 = modified premium /
//   (payroll/100). An EMR below 1.0 is a credit, above 1.0 a debit. Authored from the NCCI experience-
//   rating method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWorkersCompEmrPremium as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("EMR 0.85 is a credit that cuts a $50,000 manual premium to $42,500", () => {
  const r = compute({ payroll_usd: 1000000, class_rate: 5, emr: 0.85 });
  assert.ok(near(r.manual_premium, 50000), "1,000,000 / 100 * 5");
  assert.ok(near(r.modified_premium, 42500), "50000 * 0.85");
  assert.ok(near(r.emr_swing, 7500), "50000 * (1 - 0.85)");
  assert.ok(near(r.cost_per_100, 4.25), "42500 / (1,000,000/100)");
  assert.equal(r.credit, true, "0.85 < 1.0");
});

test("EMR 1.25 is a debit with a negative swing", () => {
  const r = compute({ payroll_usd: 1000000, class_rate: 5, emr: 1.25 });
  assert.ok(near(r.modified_premium, 62500), "50000 * 1.25");
  assert.ok(near(r.emr_swing, -12500), "50000 * (1 - 1.25)");
  assert.equal(r.credit, false, "1.25 > 1.0");
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { computeFutureValueOfAnnuity } from "../../calc-accounting.js";

// Level-annuity future and present value (time value of money). Expected values
// authored from the published formulas, NOT read from the code:
//   FV = PMT * ((1+i)^n - 1) / i          (ordinary annuity)
//   PV = PMT * (1 - (1+i)^-n) / i
//   annuity-due multiplies both by (1+i); at i=0 both are PMT * n
// i is the PERIODIC rate (annual / periods-per-year).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("FV of $500/mo at 0.5%/mo for 120 mo = $81,939.67", () => {
  const r = computeFutureValueOfAnnuity({ payment: 500, rate_pct: 0.5, periods: 120, timing: "ordinary" });
  const i = 0.005, n = 120;
  assert.ok(near(r.future_value, 500 * ((Math.pow(1 + i, n) - 1) / i)));
  assert.ok(near(r.future_value, 81939.67340322901));
});

test("PV and the contribution / interest split", () => {
  const r = computeFutureValueOfAnnuity({ payment: 500, rate_pct: 0.5, periods: 120, timing: "ordinary" });
  const i = 0.005, n = 120;
  assert.ok(near(r.present_value, 500 * ((1 - Math.pow(1 + i, -n)) / i)));
  assert.ok(near(r.present_value, 45036.72666358362));
  assert.equal(r.total_contributions, 60000); // 500 x 120
  assert.ok(near(r.interest_earned, 81939.67340322901 - 60000));
});

test("annuity-due multiplies the ordinary FV by (1+i)", () => {
  const ord = computeFutureValueOfAnnuity({ payment: 500, rate_pct: 0.5, periods: 120, timing: "ordinary" });
  const due = computeFutureValueOfAnnuity({ payment: 500, rate_pct: 0.5, periods: 120, timing: "due" });
  assert.ok(near(due.future_value, ord.future_value * 1.005));
  assert.ok(near(due.future_value, 82349.37177024515));
});

test("zero rate: FV = PV = PMT x n", () => {
  const r = computeFutureValueOfAnnuity({ payment: 100, rate_pct: 0, periods: 10 });
  assert.equal(r.future_value, 1000);
  assert.equal(r.present_value, 1000);
});

test("guards: positive payment, non-negative rate, at least 1 period, valid timing", () => {
  assert.ok(computeFutureValueOfAnnuity({ payment: 0, rate_pct: 5, periods: 10 }).error);
  assert.ok(computeFutureValueOfAnnuity({ payment: 500, rate_pct: -1, periods: 10 }).error);
  assert.ok(computeFutureValueOfAnnuity({ payment: 500, rate_pct: 5, periods: 0 }).error);
  assert.ok(computeFutureValueOfAnnuity({ payment: 500, rate_pct: 5, periods: 10, timing: "weekly" }).error);
});

// spec-v2046 lease-vs-buy reference: standard amortization worked
// independently (a 0% loan reduces to straight division).
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeLeaseVsBuy } from "../../calc-trucking.js";

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);

test("lease-vs-buy: $31,000 at 6.5% for 60 months is $606.55 a month", () => {
  const r = computeLeaseVsBuy({ vehicle_price: 35000, down_payment: 4000, apr_pct: 6.5, loan_months: 60, lease_monthly: 450, lease_due_at_signing: 3000, lease_months: 36, lease_end_fees: 400, resale_pct: 55 });
  near(r.loan_payment, 606.5506, 0.0001);
  near(r.loan_balance_at_end, 13616.20, 0.01);
  near(r.lease_cost, 19600, 1e-9);
  near(r.buy_cost, 4000 + 606.550594780589 * 36 + 13616.1983390659 - 19250, 0.001);
});

test("lease-vs-buy: a 0% loan paid off inside the lease term owes nothing", () => {
  const r = computeLeaseVsBuy({ vehicle_price: 24000, down_payment: 0, apr_pct: 0, loan_months: 24, lease_monthly: 300, lease_due_at_signing: 0, lease_months: 36, lease_end_fees: 0, resale_pct: 50 });
  near(r.loan_payment, 1000, 1e-9);
  near(r.loan_balance_at_end, 0, 1e-9);
  near(r.buy_cost, 24000 - 12000, 1e-9); // 24 payments of 1,000 less the 12,000 it is worth
  near(r.lease_cost, 10800, 1e-9);
});

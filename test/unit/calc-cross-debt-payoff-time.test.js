// spec-v2016 debt-payoff-time: months to clear a balance with a level monthly
// payment, n = -ln(1 - rB/P) / ln(1 + r) at r = APR / 12. The reference is an
// independent month-by-month simulation, not the closed form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeDebtPayoffTime } from "../../calc-cross.js";

function simulate(balance, apr, pay) {
  const r = apr / 1200;
  let b = balance, months = 0, paid = 0;
  while (b > 1e-9) {
    b *= 1 + r;
    const p = Math.min(pay, b);
    b -= p; paid += p; months++;
  }
  return { months, paid, interest: paid - balance, last: paid - pay * (months - 1) };
}

test("debt-payoff-time: $5,000 at 22% APR, $200 a month -> 34 months, $1,749.88 interest", () => {
  const r = computeDebtPayoffTime({ balance: 5000, apr_pct: 22, monthly_payment: 200 });
  assert.equal(r.months, 34);
  assert.ok(Math.abs(r.total_interest - 1749.88) < 0.01);
  assert.ok(Math.abs(r.last_payment - 149.88) < 0.01);
  assert.ok(Math.abs(r.interest_only_payment - 91.6667) < 1e-4);
});

test("debt-payoff-time: agrees with a month-by-month simulation across balances, rates, and payments", () => {
  for (const [b, apr, p] of [[5000, 22, 200], [1200, 29.99, 50], [18000, 6.5, 400], [300, 18, 400], [10000, 0, 333], [2500, 24, 62.5]]) {
    const r = computeDebtPayoffTime({ balance: b, apr_pct: apr, monthly_payment: p });
    const s = simulate(b, apr, p);
    assert.equal(r.months, s.months, `${b} ${apr} ${p}`);
    assert.ok(Math.abs(r.total_interest - s.interest) < 1e-6, `${b} ${apr} ${p} interest`);
    assert.ok(Math.abs(r.last_payment - s.last) < 1e-6, `${b} ${apr} ${p} last`);
  }
});

test("debt-payoff-time: a payment at or below the month's interest is refused, a cent over is not", () => {
  assert.match(computeDebtPayoffTime({ balance: 5000, apr_pct: 24, monthly_payment: 100 }).error, /never falls/);
  assert.equal(computeDebtPayoffTime({ balance: 5000, apr_pct: 24, monthly_payment: 100.01 }).months, 466);
});

test("debt-payoff-time: a payment larger than the balance clears it in one month", () => {
  const r = computeDebtPayoffTime({ balance: 300, apr_pct: 18, monthly_payment: 400 });
  assert.equal(r.months, 1);
  assert.ok(Math.abs(r.total_paid - 304.5) < 1e-9);
});

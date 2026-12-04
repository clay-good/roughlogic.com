// Invoice factoring cost and effective APR: value-pin (calc-trucking.js).
//
// computeInvoiceFactoringCost: advance = invoice x adv%/100, fee = invoice x fee%/100, reserve = invoice -
//   advance - fee; effective APR = (fee%/adv%) x (365/days) x 100. Only the generic sweeps drove it. The
//   annualization is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInvoiceFactoringCost as compute } from "../../calc-trucking.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$10,000 invoice, 90% advance, 3% fee, 30 days -> $9000 advance, $300 fee, $700 reserve, 40.6% APR", () => {
  const r = compute({ invoice_usd: 10000, advance_pct: 90, fee_pct: 3, days_to_pay: 30 });
  assert.ok(near(r.advance_usd, 10000 * 90 / 100), "advance = $9000");
  assert.ok(near(r.fee_usd, 10000 * 3 / 100), "fee = $300");
  assert.ok(near(r.reserve_usd, 10000 - 9000 - 300), "reserve = $700");
  assert.ok(near(r.apr_percent, (3 / 90) * (365 / 30) * 100), "flat fee annualizes to 40.56%");
});

test("The faster the customer pays, the higher the same fee annualizes (APR)", () => {
  const slow = compute({ invoice_usd: 10000, advance_pct: 90, fee_pct: 3, days_to_pay: 45 }).apr_percent;
  const fast = compute({ invoice_usd: 10000, advance_pct: 90, fee_pct: 3, days_to_pay: 15 }).apr_percent;
  assert.ok(fast > slow, "15 days annualizes higher than 45");
});

test("Guards: non-positive invoice/days, advance out of range, advance as a fraction, advance+fee over 100", () => {
  assert.ok(compute({ invoice_usd: 0, advance_pct: 90, fee_pct: 3, days_to_pay: 30 }).error, "zero invoice refused");
  assert.ok(compute({ invoice_usd: 10000, advance_pct: 0.9, fee_pct: 3, days_to_pay: 30 }).error, "fraction advance refused");
  assert.ok(compute({ invoice_usd: 10000, advance_pct: 98, fee_pct: 5, days_to_pay: 30 }).error, "advance+fee>100 refused");
  assert.ok(compute({ invoice_usd: 10000, advance_pct: 90, fee_pct: 3, days_to_pay: 0 }).error, "zero days refused");
});

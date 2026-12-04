// Retainage on a progress draw (AIA G702/G703): value-pin (calc-contractorfinance.js).
//
// computeRetainageTracker: retention this period = work completed x retainage rate; net payment =
//   work - retention; cumulative retention = prior retained + this period. Authored from the AIA
//   progress-payment method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRetainageTracker as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$100,000 draw at 10% retainage over $50,000 prior retained", () => {
  const r = compute({ work_this_period_usd: 100000, retainage_pct: 10, prior_retained_usd: 50000 });
  assert.ok(near(r.retention_this, 10000), "100000 * 10%");
  assert.ok(near(r.net_payment, 90000), "100000 - 10000");
  assert.ok(near(r.cumulative_ret, 60000), "50000 + 10000");
});

test("a 5% rate frees cash versus 10%", () => {
  const r = compute({ work_this_period_usd: 100000, retainage_pct: 5, prior_retained_usd: 0 });
  assert.ok(near(r.retention_this, 5000), "100000 * 5%");
  assert.ok(near(r.net_payment, 95000));
  assert.ok(near(r.cumulative_ret, 5000), "no prior retained");
});

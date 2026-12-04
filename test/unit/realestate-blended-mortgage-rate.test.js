// Blended mortgage rate (balance-weighted average): value-pin (calc-realestate.js).
//
// computeBlendedMortgageRate: blended = (b1 r1 + b2 r2)/(b1 + b2); monthly interest = (b1 r1 + b2 r2)/1200.
//   Only the generic sweeps drove it. Values authored from the weighted-average definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBlendedMortgageRate as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300k at 4% plus 100k at 8%", () => {
  const r = compute({ balance_1: 300000, rate_1: 4, balance_2: 100000, rate_2: 8 });
  assert.ok(near(r.combined, 400000), "combined 400k");
  assert.ok(near(r.blended_rate, (300000 * 4 + 100000 * 8) / 400000), "blended 5%");
  assert.ok(near(r.monthly_interest, (300000 * 4 + 100000 * 8) / 1200), "$1666.67/mo interest");
});

test("Guards: negative balance, zero combined", () => {
  assert.ok(compute({ balance_1: -1, rate_1: 4, balance_2: 100000, rate_2: 8 }).error, "balance non-negative");
  assert.ok(compute({ balance_1: 0, rate_1: 4, balance_2: 0, rate_2: 8 }).error, "combined positive");
});

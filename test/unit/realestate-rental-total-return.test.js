// Rental total return (four components, % of cash): value-pin (calc-realestate.js).
//
// computeRentalTotalReturn: total = cash flow + paydown + appreciation + tax savings; each as a percent
//   of cash invested. Only the generic sweeps drove it. Values authored from the definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRentalTotalReturn as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50k cash; 3k cash flow, 2.5k paydown, 7.5k appreciation, 1.5k tax", () => {
  const r = compute({ cash_invested_usd: 50000, annual_cash_flow_usd: 3000, principal_paydown_usd: 2500, appreciation_usd: 7500, tax_savings_usd: 1500 });
  assert.ok(near(r.total_usd, 14500), "14.5k total return");
  assert.ok(near(r.total_pct, 14500 / 50000 * 100), "29% of cash");
  assert.ok(near(r.cf_pct, 6), "cash flow 6%");
  assert.ok(near(r.paydown_pct, 5), "paydown 5%");
  assert.ok(near(r.appr_pct, 15), "appreciation 15%");
  assert.ok(near(r.tax_pct, 3), "tax shield 3%");
});

test("Guards: negative paydown, non-positive cash", () => {
  assert.ok(compute({ cash_invested_usd: 50000, principal_paydown_usd: -1 }).error, "paydown non-negative");
  assert.ok(compute({ cash_invested_usd: 0 }).error, "cash positive");
});

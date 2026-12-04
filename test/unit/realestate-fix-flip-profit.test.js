// Fix-and-flip profit and return: value-pin (calc-realestate.js).
//
// computeFixFlipProfit: all-in = purchase+rehab+holding+financing+ARV x selling%; profit = ARV - all-in;
//   margin = profit/ARV; cash ROI = profit/cash, annualized x12/months. Only the generic sweeps drove it.
//   Values authored from the deal arithmetic, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFixFlipProfit as compute } from "../../calc-realestate.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300k ARV, 180k buy, 40k rehab, 8k hold, 12k fin, 6% selling, 114k cash, 6 mo", () => {
  const r = compute({ arv_usd: 300000, purchase_usd: 180000, rehab_usd: 40000, holding_usd: 8000, financing_usd: 12000, selling_pct: 6, cash_invested_usd: 114000, hold_months: 6 });
  assert.ok(near(r.selling_usd, 300000 * 0.06), "18k selling cost");
  assert.ok(near(r.all_in_usd, 180000 + 40000 + 8000 + 12000 + 18000), "258k all-in");
  assert.ok(near(r.profit_usd, 42000), "42k profit");
  assert.ok(near(r.margin, 42000 / 300000), "14% margin");
  assert.ok(near(r.roi, 42000 / 114000), "36.8% cash ROI");
  assert.ok(near(r.annual_roi, 42000 / 114000 * 12 / 6), "73.7% annualized");
});

test("Guards: non-positive ARV, cash, months", () => {
  assert.ok(compute({ arv_usd: 0, cash_invested_usd: 114000, hold_months: 6 }).error, "ARV positive");
  assert.ok(compute({ arv_usd: 300000, cash_invested_usd: 114000, hold_months: 0 }).error, "months positive");
});

// Cost-to-cost percent-complete (POC) revenue recognition: value-pin (calc-contractorfinance.js).
//
// computeWipPercentComplete: percent complete = cost to date / estimated total cost (capped at 100%);
//   earned revenue = percent complete x contract; over/under billing = earned - billed (positive =
//   underbilled asset, negative = overbilled liability). A loss contract (est cost > contract) books
//   the whole projected loss now (ASC 606 / 605-35). Authored from the POC method, not the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWipPercentComplete as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("75% complete, underbilled $50,000", () => {
  const r = compute({ contract_usd: 1000000, cost_to_date_usd: 600000, est_total_cost_usd: 800000, billed_to_date_usd: 700000 });
  assert.ok(near(r.pct_complete, 75), "600000 / 800000, as a percent");
  assert.ok(near(r.earned_revenue, 750000), "0.75 * 1,000,000");
  assert.ok(near(r.over_under, 50000), "750000 - 700000");
  assert.equal(r.underbilled, true, "earned exceeds billed");
  assert.equal(r.overrun, false);
  assert.equal(r.loss_contract, false, "contract exceeds estimated cost");
});

test("a loss contract books the full projected loss now", () => {
  const r = compute({ contract_usd: 800000, cost_to_date_usd: 500000, est_total_cost_usd: 1000000, billed_to_date_usd: 400000 });
  assert.ok(near(r.projected_loss_usd, 200000), "1,000,000 - 800,000");
  assert.equal(r.loss_contract, true);
  assert.ok(near(r.pct_complete, 50), "500000 / 1000000");
  assert.ok(near(r.earned_revenue, 400000), "0.5 * 800,000");
});

test("cost over estimate caps percent complete at 100 and flags an overrun", () => {
  const r = compute({ contract_usd: 1000000, cost_to_date_usd: 900000, est_total_cost_usd: 800000, billed_to_date_usd: 1100000 });
  assert.equal(r.overrun, true, "900000 / 800000 > 1");
  assert.ok(near(r.pct_complete, 100), "capped");
  assert.ok(near(r.earned_revenue, 1000000), "fraction capped at 1.0");
  assert.ok(near(r.over_under, -100000), "1,000,000 earned - 1,100,000 billed");
  assert.equal(r.underbilled, false, "overbilled: earned below billed");
});

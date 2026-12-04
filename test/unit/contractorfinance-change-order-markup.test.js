// Change-order markup (compounded OH + profit): value-pin (calc-contractorfinance.js).
//
// computeChangeOrderMarkup: price = direct x (1 + OH%) x (1 + profit%) compounded; markup = price - direct;
//   margin = markup / price (gross margin); additive alternative = direct x (1 + (OH% + profit%)).
//   Authored from the standard compounded method, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChangeOrderMarkup as compute } from "../../calc-contractorfinance.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$10,000 direct at 10% OH and 10% profit compounds to $12,100", () => {
  const r = compute({ direct_cost_usd: 10000, overhead_pct: 10, profit_pct: 10, current_contract_usd: 50000 });
  assert.ok(near(r.price, 12100), "10000 * 1.1 * 1.1");
  assert.ok(near(r.markup, 2100), "12100 - 10000");
  assert.ok(near(r.margin_pct, 2100 / 12100 * 100), "markup / price");
  assert.ok(near(r.new_contract, 62100), "50000 + 12100");
});

test("additive method yields slightly less than compounded", () => {
  const r = compute({ direct_cost_usd: 10000, overhead_pct: 10, profit_pct: 10 });
  assert.ok(near(r.additive_price, 12000), "10000 * (1 + 0.20)");
  assert.ok(r.price > r.additive_price, "compounded 12100 > additive 12000");
  assert.equal(r.new_contract, null, "no current contract entered");
});

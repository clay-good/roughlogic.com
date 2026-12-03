// Food cost percentage: value-pin (calc-kitchen.js).
//
// computeFoodCostPercentage: COGS = beginning inventory + purchases - ending inventory - employee
//   meals; food cost % = COGS / food sales x 100; variance points = actual - theoretical; variance $ =
//   (points/100) x sales. Only the generic sweeps drove it. The COGS identity and the cost-percent
//   ratio are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFoodCostPercentage } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$5000 + $20,000 - $6000 - $1000 over $60,000 sales -> 30%, +2 pts vs 28% theory", () => {
  const r = computeFoodCostPercentage({ beginning_inventory: 5000, purchases: 20000, ending_inventory: 6000, food_sales: 60000, theoretical_cost_pct: 28, employee_meals: 1000 });
  assert.equal(r.cogs, 18000, "begin + purchases - ending - meals");
  assert.ok(near(r.food_cost_pct, 18000 / 60000 * 100), "COGS / sales x 100");
  assert.equal(r.food_cost_pct, 30);
  assert.ok(near(r.variance_pts, 30 - 28), "actual - theoretical");
  assert.ok(near(r.variance_dollars, 2 / 100 * 60000), "points/100 x sales");
});

test("No theoretical target -> null variance; higher purchases raise cost %", () => {
  const r = computeFoodCostPercentage({ beginning_inventory: 5000, purchases: 20000, ending_inventory: 6000, food_sales: 60000 });
  assert.equal(r.variance_pts, null);
  const more = computeFoodCostPercentage({ beginning_inventory: 5000, purchases: 25000, ending_inventory: 6000, food_sales: 60000 });
  assert.ok(more.food_cost_pct > r.food_cost_pct, "more purchases, higher cost %");
});

test("Guards: negative COGS (miscount), non-positive sales", () => {
  assert.ok(computeFoodCostPercentage({ beginning_inventory: 1000, purchases: 0, ending_inventory: 5000, food_sales: 60000 }).error, "negative COGS refused");
  assert.ok(computeFoodCostPercentage({ beginning_inventory: 5000, purchases: 20000, ending_inventory: 6000, food_sales: 0 }).error, "zero sales refused");
});

// Prime cost: value-pin (calc-kitchen.js).
//
// computePrimeCost: COGS = food + beverage; prime cost = COGS + labor; each as a percent of total
//   sales x 100. Only the generic sweeps drove it. The prime-cost sum and the three percents are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePrimeCost } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("$20,000 food + $5000 bev + $18,000 labor over $60,000 sales", () => {
  const r = computePrimeCost({ food_cost: 20000, beverage_cost: 5000, labor_cost: 18000, total_sales: 60000 });
  assert.equal(r.cogs_total, 25000, "food + beverage");
  assert.equal(r.prime_cost, 43000, "COGS + labor");
  assert.ok(near(r.prime_cost_pct, 43000 / 60000 * 100), "prime / sales x 100");
  assert.equal(r.labor_pct, 30, "labor / sales x 100");
  assert.ok(near(r.cogs_pct, 25000 / 60000 * 100), "COGS / sales x 100");
});

test("Prime cost percent falls as sales rise on the same costs", () => {
  const a = computePrimeCost({ food_cost: 20000, beverage_cost: 5000, labor_cost: 18000, total_sales: 60000 });
  const b = computePrimeCost({ food_cost: 20000, beverage_cost: 5000, labor_cost: 18000, total_sales: 70000 });
  assert.ok(b.prime_cost_pct < a.prime_cost_pct, "more sales, lower prime %");
});

test("Guards: negative costs, non-positive sales", () => {
  assert.ok(computePrimeCost({ food_cost: -1, beverage_cost: 5000, labor_cost: 18000, total_sales: 60000 }).error, "negative cost refused");
  assert.ok(computePrimeCost({ food_cost: 20000, beverage_cost: 5000, labor_cost: 18000, total_sales: 0 }).error, "zero sales refused");
});

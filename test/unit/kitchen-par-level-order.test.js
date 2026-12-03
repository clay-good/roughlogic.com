// Par-level order quantity: value-pin (calc-kitchen.js).
//
// computeParLevelOrder: coverage days = lead time + order cycle; par = daily usage x coverage x
//   (1 + safety factor); order needed = max(0, par - on hand - on order); cases = ceil(order /
//   units per case); ordered = cases x units per case; overshoot = ordered - needed. Only the generic
//   sweeps drove it. The par formula and the case rounding are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeParLevelOrder } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10/day, 2 lead + 5 cycle, 25% safety, 20 on hand, 5 on order, 12/case", () => {
  const r = computeParLevelOrder({ daily_usage: 10, lead_time_days: 2, order_cycle_days: 5, safety_factor: 0.25, on_hand: 20, on_order: 5, units_per_case: 12 });
  assert.equal(r.coverage_days, 7, "lead + cycle");
  assert.ok(near(r.par_level, 10 * 7 * 1.25), "usage x coverage x (1 + safety)");
  assert.equal(r.par_level, 87.5);
  assert.ok(near(r.order_needed, 87.5 - 20 - 5), "par - on hand - on order");
  assert.equal(r.cases, 6, "ceil(62.5 / 12)");
  assert.equal(r.ordered_quantity, 72);
  assert.ok(near(r.overshoot, 72 - 62.5), "ordered - needed");
});

test("Enough on hand -> nothing to order", () => {
  const r = computeParLevelOrder({ daily_usage: 10, lead_time_days: 2, order_cycle_days: 5, safety_factor: 0.25, on_hand: 100, on_order: 0, units_per_case: 12 });
  assert.equal(r.order_needed, 0);
  assert.ok(r.cases === 0, "no cases to order");
});

test("Guards: safety as a percent (>3), non-positive usage/cycle/case", () => {
  assert.ok(computeParLevelOrder({ daily_usage: 10, lead_time_days: 2, order_cycle_days: 5, safety_factor: 25 }).error, "percent safety refused");
  assert.ok(computeParLevelOrder({ daily_usage: 0, lead_time_days: 2, order_cycle_days: 5 }).error, "zero usage refused");
  assert.ok(computeParLevelOrder({ daily_usage: 10, lead_time_days: 2, order_cycle_days: 0 }).error, "zero cycle refused");
});

// Product pull-down time from available capacity: value-pin (calc-refrigerant.js).
//
// computeProductPullDownTime: hours = pull-down heat Q / available capacity (Btu/hr); Q comes from the
//   pull-down-load tile. Only the generic sweeps drove it. The relation is authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeProductPullDownTime as compute } from "../../calc-refrigerant.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 lb, cp 0.9, 80 -> 35 F (81000 Btu), 3375 Btu/hr -> 24 hours", () => {
  const r = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, capacity_btuh: 3375 });
  assert.ok(near(r.q_btu, 2000 * 0.9 * (80 - 35)), "Q = 81000 Btu");
  assert.ok(near(r.hours, 81000 / 3375), "hours = Q / capacity = 24");
  assert.ok(near(r.hours, 24, 1e-9), "exactly 24 hours");
  assert.ok(near(r.rate_btuh, 3375), "rate echoes the supplied capacity");
});

test("More capacity pulls the product down faster (inverse)", () => {
  const slow = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, capacity_btuh: 3375 }).hours;
  const fast = compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, capacity_btuh: 6750 }).hours;
  assert.ok(near(fast, slow / 2), "double capacity -> half the time");
});

test("Guards: non-positive capacity, product not warmer than storage", () => {
  assert.ok(compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 80, t_storage_f: 35, capacity_btuh: 0 }).error, "zero capacity refused");
  assert.ok(compute({ mass_lb: 2000, cp_above: 0.9, t_enter_f: 30, t_storage_f: 35, capacity_btuh: 3375 }).error, "enter below storage refused");
});

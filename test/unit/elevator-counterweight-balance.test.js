// Elevator counterweight balance: value-pin (calc-elevator.js).
//
// computeCounterweightBalance: required counterweight = car weight + overbalance% x rated
//   capacity; unbalanced empty = |car - CW|, full = |car + rated - CW|; worst case is the
//   larger. At under 50% overbalance the full-car-up case governs. Authored from the balance
//   arithmetic (ASME A17.1), not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCounterweightBalance as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 lb car, 3000 lb capacity, 45% overbalance, 6350 lb counterweight", () => {
  const r = compute({ car_weight_lb: 5000, rated_capacity_lb: 3000, overbalance_pct: 45, actual_counterweight_lb: 6350 });
  assert.ok(near(r.counterweight_required_lb, 5000 + 0.45 * 3000), "car + 45% x capacity = 6350 lb");
  assert.ok(near(r.unbalanced_empty_lb, Math.abs(5000 - 6350)), "|car - CW| = 1350 lb");
  assert.ok(near(r.unbalanced_full_lb, Math.abs(5000 + 3000 - 6350)), "|car + rated - CW| = 1650 lb");
  assert.ok(near(r.worst_case_lb, 1650), "full-car-up governs under 50%");
  assert.equal(r.governing, "full car up");
  assert.ok(near(r.overbalance_actual_pct, (6350 - 5000) / 3000 * 100), "measured 45%");
  assert.ok(near(r.equal_overbalance_unbalanced_lb, 3000 / 2), "at 50% both cases equal half the capacity");
});

test("a fraction typed into the overbalance percent field is rejected", () => {
  const r = compute({ car_weight_lb: 5000, rated_capacity_lb: 3000, overbalance_pct: 0.45, actual_counterweight_lb: 6350 });
  assert.ok(r.error, "enter 45, not 0.45");
});

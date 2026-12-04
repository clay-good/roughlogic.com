// Neutral demand (NEC 220.61): value-pin (calc-service.js).
//
// computeNeutralDemand22061: linear load carries the first 200 A at 100% and the excess over 200 A at
//   70% (220.61(B)(1)); a nonlinear load gets no reduction (220.61(C)). Authored from NEC 220.61, not
//   the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNeutralDemand22061 as compute } from "../../calc-service.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 A unbalanced, linear: 200 at 100% + 100 at 70% = 270 A", () => {
  const r = compute({ max_unbalanced_a: 300, nonlinear_excluded: 0 });
  assert.ok(near(r.first_200_a, 200), "first 200 A");
  assert.ok(near(r.excess_a, 100), "over 200 A");
  assert.ok(near(r.neutral_demand_a, 270), "200 + 0.70 x 100");
  assert.equal(r.nonlinear_excluded, false);
});

test("Nonlinear load gets no 70% reduction: the neutral carries the full 300 A", () => {
  const r = compute({ max_unbalanced_a: 300, nonlinear_excluded: 1 });
  assert.ok(near(r.neutral_demand_a, 300), "220.61(C) no reduction");
  assert.equal(r.nonlinear_excluded, true);
});

test("Guard: negative load", () => {
  assert.ok(compute({ max_unbalanced_a: -1 }).error, "load >= 0");
});

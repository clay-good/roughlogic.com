// Projected count from a known doubling time: value-pin (calc-labmolecular.js).
//
// computeGrowthProjectedCount: the inverse of doubling-time. N = N0 x 2^(t/Td); doublings = t/Td;
//   fold increase = 2^(t/Td). Expected values authored from that relation, not read from the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrowthProjectedCount as compute } from "../../calc-labmolecular.js";
import { computeDoublingTime as inverse } from "../../calc-labmolecular.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1e5 cells, 8 h doubling time, 24 h elapsed -> 3 doublings, 8-fold, 8e5", () => {
  const r = compute({ initial_count: 1e5, doubling_time: 8, elapsed_time: 24 });
  assert.ok(near(r.doublings, 24 / 8), "t/Td = 3 doublings");
  assert.ok(near(r.fold_increase, 2 ** (24 / 8)), "2^3 = 8-fold");
  assert.ok(near(r.final_count, 1e5 * 2 ** (24 / 8)), "8e5 cells");
});

test("round-trips with the doubling-time measurement", () => {
  const td = inverse({ initial_count: 1e5, final_count: 8e5, elapsed_time: 24 }).doubling_time;
  const n = compute({ initial_count: 1e5, doubling_time: td, elapsed_time: 24 }).final_count;
  assert.ok(near(n, 8e5), "projecting with the measured Td reproduces the final count");
});

// Cell-culture doubling time: value-pin (calc-labmolecular.js).
//
// computeDoublingTime: exponential-growth kinetics. Td = elapsed x ln(2) / ln(N/N0);
//   specific growth rate mu = ln(N/N0) / elapsed; doublings = log2(N/N0). Expected values authored from
//   those relations, not read from the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoublingTime as compute } from "../../calc-labmolecular.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1e5 -> 8e5 over 24 h = 3 doublings, Td = 8 h", () => {
  const r = compute({ initial_count: 1e5, final_count: 8e5, elapsed_time: 24 });
  assert.ok(near(r.doubling_time, 24 * Math.LN2 / Math.log(8)), "8 h (an 8-fold rise is 3 doublings in 24 h)");
  assert.ok(near(r.growth_rate, Math.log(8) / 24), "mu ~ 0.0866 /h");
  assert.ok(near(r.doublings, Math.log2(8)), "exactly 3 doublings");
});

test("no growth to measure (final not above initial) is rejected", () => {
  assert.ok(compute({ initial_count: 8e5, final_count: 1e5, elapsed_time: 24 }).error);
});

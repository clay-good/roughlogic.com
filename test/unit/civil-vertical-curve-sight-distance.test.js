// Crest vertical curve length for sight distance (AASHTO): value-pin (calc-civil.js).
//
// computeVerticalCurveSightDistance: L1 = A S^2 / C (C = 2158 stopping, 2800 passing); L = L1 when S <= L,
//   else 2 S - C/A; K = L/A. Only the generic sweeps drove it. The two branches are authored here from
//   AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVerticalCurveSightDistance as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A 4%, S 400 ft, C 2158 -> S>L branch: L 260.5 ft, K 65.125", () => {
  const r = compute({ A_pct: 4, S_ft: 400, C: 2158 });
  assert.ok(near(r.L_ft, 2 * 400 - 2158 / 4), "2 S - C/A = 260.5 ft");
  assert.ok(near(r.K_ft_per_pct, 260.5 / 4), "K = 65.125");
  assert.equal(r.branch, "S > L");
  assert.equal(r.constant, 2158);
});

test("Default C is the stopping-sight-distance 2158 when none is given", () => {
  const r = compute({ A_pct: 4, S_ft: 400 });
  assert.equal(r.constant, 2158, "blank C -> 2158");
});

test("On the S<=L branch, a larger sight constant C gives a shorter curve for the same S (L = A S^2 / C)", () => {
  const stop = compute({ A_pct: 10, S_ft: 400, C: 2158 });
  const pass = compute({ A_pct: 10, S_ft: 400, C: 2800 });
  assert.equal(stop.branch, "S <= L", "stopping lands on the S<=L branch");
  assert.ok(near(stop.L_ft, 10 * 400 * 400 / 2158), "A S^2 / C");
  assert.ok(pass.L_ft < stop.L_ft, "larger C -> smaller L at the same S");
});

test("Guards: non-positive A/S, negative C", () => {
  assert.ok(compute({ A_pct: 0, S_ft: 400 }).error, "zero A refused");
  assert.ok(compute({ A_pct: 4, S_ft: 400, C: -2158 }).error, "negative C refused");
});

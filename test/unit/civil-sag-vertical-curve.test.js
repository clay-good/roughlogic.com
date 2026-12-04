// Sag vertical curve length, headlight criterion (AASHTO): value-pin (calc-civil.js).
//
// computeSagVerticalCurve: with denom = 400 + 3.5 S, L1 = A S^2 / denom; L = L1 when S <= L, else
//   2 S - denom/A; K = L/A. Only the generic sweeps drove it. The two branches are authored here from
//   AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSagVerticalCurve as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A 4%, S 400 ft -> S>L branch: denom 1800, L 350 ft, K 87.5", () => {
  const r = compute({ A_pct: 4, S_ft: 400 });
  assert.ok(near(r.denom, 400 + 3.5 * 400), "400 + 3.5 S = 1800");
  assert.ok(near(r.L_ft, 2 * 400 - 1800 / 4), "2 S - denom/A = 350 ft");
  assert.ok(near(r.K_ft_per_pct, 350 / 4), "K = 87.5");
  assert.equal(r.branch, "S > L");
});

test("A large grade change lands on the S<=L branch (L = A S^2/denom)", () => {
  const r = compute({ A_pct: 10, S_ft: 200 });
  const denom = 400 + 3.5 * 200, L1 = 10 * 200 * 200 / denom;
  assert.ok(200 <= L1, "S <= L here");
  assert.ok(near(r.L_ft, L1), "A S^2 / denom branch");
  assert.equal(r.branch, "S <= L");
});

test("Guards: non-positive grade difference or sight distance", () => {
  assert.ok(compute({ A_pct: 0, S_ft: 400 }).error, "zero A refused");
  assert.ok(compute({ A_pct: 4, S_ft: 0 }).error, "zero S refused");
});

// Sag vertical curve, comfort criterion (AASHTO): value-pin (calc-civil.js).
//
// computeSagVerticalCurveComfort: L = A V^2 / 46.5; K = L/A = V^2/46.5; a drainage ceiling at K = 167
//   (L_drainage_max = 167 A). Only the generic sweeps drove it. The relation is authored here from AASHTO,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSagVerticalCurveComfort as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A 4%, V 50 mph -> L 215.05 ft, K 53.76, drainage limit 668 ft, ok", () => {
  const r = compute({ A_pct: 4, V_mph: 50 });
  assert.ok(near(r.L_ft, 4 * 50 * 50 / 46.5), "A V^2 / 46.5 = 215.05 ft");
  assert.ok(near(r.K_ft_per_pct, (4 * 50 * 50 / 46.5) / 4), "K = V^2/46.5 = 53.76");
  assert.ok(near(r.L_drainage_max_ft, 167 * 4), "K=167 drainage ceiling -> 668 ft");
  assert.equal(r.drainage_ok, true, "53.76 <= 167");
});

test("The comfort length grows with the square of the design speed", () => {
  const slow = compute({ A_pct: 4, V_mph: 30 }).L_ft;
  const fast = compute({ A_pct: 4, V_mph: 60 }).L_ft;
  assert.ok(near(fast / slow, (60 * 60) / (30 * 30)), "V^2 scaling -> 4x");
});

test("Guards: non-positive grade difference or speed", () => {
  assert.ok(compute({ A_pct: 0, V_mph: 50 }).error, "zero A refused");
  assert.ok(compute({ A_pct: 4, V_mph: 0 }).error, "zero V refused");
});

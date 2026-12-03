// Cattle live weight from heart girth (Schaeffer's formula): value-pin (calc-farmproduction.js).
//
// computeCattleHeartGirthWeight: weight (lb) = heart girth^2 x body length / 300, both in inches.
//   Only the generic sweeps drove it. The formula is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCattleHeartGirthWeight as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("70 in girth, 55 in length -> 70^2 x 55 / 300 = 898.3 lb", () => {
  const r = compute({ heart_girth_in: 70, body_length_in: 55 });
  assert.ok(near(r.live_weight_lb, 70 * 70 * 55 / 300), "girth^2 x length / 300");
  assert.ok(near(r.live_weight_lb, 898.3333, 1e-3), "~898 lb");
});

test("Weight scales with the square of the girth", () => {
  const small = compute({ heart_girth_in: 40, body_length_in: 50 });
  const big = compute({ heart_girth_in: 80, body_length_in: 50 });
  assert.ok(near(big.live_weight_lb, 4 * small.live_weight_lb), "double the girth, 4x the weight");
});

test("Guards: non-positive girth and length", () => {
  assert.ok(compute({ heart_girth_in: 0, body_length_in: 55 }).error, "zero girth refused");
  assert.ok(compute({ heart_girth_in: 70, body_length_in: 0 }).error, "zero length refused");
});

// Maximum grid resistance for the GPR screen (IEEE 80, inverse): value-pin (calc-elecdesign.js).
//
// computeMaxGridResistanceForTouch: since GPR = Ig Rg and the screen passes at GPR <= tolerable touch, the
//   grid resistance must be <= tolerable_touch / grid_current. Only the generic sweeps drove it. The inverse
//   is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMaxGridResistanceForTouch as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 V tolerable, 2000 A grid current -> 0.5 ohm maximum grid resistance", () => {
  const r = compute({ tolerable_touch_v: 1000, grid_current_a: 2000 });
  assert.ok(near(r.max_grid_resistance_ohm, 1000 / 2000), "Et / Ig = 0.5 ohm");
});

test("It is the inverse of the GPR screen (that resistance makes GPR equal the limit)", () => {
  const r = compute({ tolerable_touch_v: 1000, grid_current_a: 2000 });
  assert.ok(near(2000 * r.max_grid_resistance_ohm, 1000), "Ig x Rmax = Et");
});

test("Guards: non-positive voltage or current", () => {
  assert.ok(compute({ tolerable_touch_v: 0, grid_current_a: 2000 }).error, "zero voltage refused");
  assert.ok(compute({ tolerable_touch_v: 1000, grid_current_a: 0 }).error, "zero current refused");
});

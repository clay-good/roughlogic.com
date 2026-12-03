// Riprap D50 stone size (Isbash): value-pin (calc-earthwork.js).
//
// computeRiprapD50: the Isbash relation D50 = SF x V^2 / (2 g C^2 (Ss - 1)), g = 32.2 ft/s^2, C the
//   turbulence coefficient (enters squared), Ss the stone specific gravity; D50_in = D50_ft x 12.
//   Only the generic sweeps drove it. The public-domain Isbash formula is authored here, not read
//   from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRiprapD50 } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 ft/s, Ss 2.65, C 0.86, SF 1.2 -> D50 by Isbash, ~11.7 in", () => {
  const r = computeRiprapD50({ velocity_fps: 8, specific_gravity: 2.65, turbulence_coeff: 0.86, safety_factor: 1.2 });
  const d50ft = (1.2 * 64) / (2 * 32.2 * 0.86 * 0.86 * (2.65 - 1));
  assert.ok(near(r.d50_ft, d50ft), "D50 = SF V^2 / (2 g C^2 (Ss - 1))");
  assert.ok(near(r.d50_in, d50ft * 12), "inches = ft x 12");
  assert.ok(r.d50_in > 11 && r.d50_in < 12, "~11.7 in");
});

test("D50 grows with the SQUARE of velocity; a higher C (calmer) shrinks it", () => {
  const slow = computeRiprapD50({ velocity_fps: 8, turbulence_coeff: 0.86 });
  const fast = computeRiprapD50({ velocity_fps: 16, turbulence_coeff: 0.86 });
  assert.ok(near(fast.d50_ft / slow.d50_ft, 4), "double the velocity, four times the stone");
  const calm = computeRiprapD50({ velocity_fps: 8, turbulence_coeff: 1.20 });
  assert.ok(calm.d50_ft < slow.d50_ft, "a straight low-turbulence channel needs smaller stone");
});

test("Guards: non-positive velocity/C/SF, specific gravity <= 1, SG entered as pcf", () => {
  assert.ok(computeRiprapD50({ velocity_fps: 0 }).error, "zero velocity refused");
  assert.ok(computeRiprapD50({ velocity_fps: 8, turbulence_coeff: 0 }).error, "zero C refused");
  assert.ok(computeRiprapD50({ velocity_fps: 8, specific_gravity: 1 }).error, "SG at 1 refused");
  assert.ok(computeRiprapD50({ velocity_fps: 8, specific_gravity: 165 }).error, "SG as pcf refused");
});

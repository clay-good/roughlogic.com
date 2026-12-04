// Minimum sound-shell thickness for an allowable strength loss: value-pin (calc-arborist.js).
//
// computeTrunkMinShellThickness: inverting the cube-ratio loss, the hollow may be (loss/100)^(1/3) of the
//   diameter, so the minimum sound shell = (D/2) x (1 - (loss/100)^(1/3)); t/r below 0.30 is below the
//   Mattheck guideline. Only the generic sweeps drove it. The inverse is authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrunkMinShellThickness as compute } from "../../calc-arborist.js";
import { computeTrunkDecayStrength } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in trunk, 29.6% allowable loss -> ~4.00 in minimum shell (inverse of the decay tile)", () => {
  const r = compute({ diameter_in: 24, allow_loss_pct: 29.6 });
  const ratio = Math.pow(29.6 / 100, 1 / 3);
  assert.ok(near(r.min_shell_in, (24 / 2) * (1 - ratio)), "(D/2)(1 - (loss/100)^(1/3))");
  assert.ok(near(r.hollow_d_in, 24 - 2 * r.min_shell_in), "hollow = D - 2 x shell");
  assert.ok(near(r.min_t_over_r, r.min_shell_in / 12), "t/r reported");
  assert.ok(near(r.min_shell_in, 4.0, 0.01), "~4 in, matching the 29.6% decay example");
});

test("Round-trips the decay tile: that shell reproduces the allowable loss", () => {
  const r = compute({ diameter_in: 24, allow_loss_pct: 29.6 });
  const back = computeTrunkDecayStrength({ diameter_in: 24, shell_thick_in: r.min_shell_in });
  assert.ok(near(back.loss_pct, 29.6, 1e-6), "the minimum shell yields 29.6% loss");
});

test("Guards: non-positive diameter, loss out of (0,100)", () => {
  assert.ok(compute({ diameter_in: 0, allow_loss_pct: 29.6 }).error, "zero diameter refused");
  assert.ok(compute({ diameter_in: 24, allow_loss_pct: 0 }).error, "zero loss refused");
  assert.ok(compute({ diameter_in: 24, allow_loss_pct: 100 }).error, "100% loss refused");
});

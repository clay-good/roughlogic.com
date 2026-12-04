// Hollow-trunk strength loss (Wagener / Coder): value-pin (calc-arborist.js).
//
// computeTrunkDecayStrength: for a hollow of diameter (D - 2t), the loss of bending strength is the removed
//   core's share of the solid section. The Wagener convention uses the cube ratio hollow^3/D^3; the true
//   section-modulus loss is hollow^4/D^4. The sound-shell ratio t/r (r = D/2) is the Mattheck t/R; below 0.30
//   is a concern. Only the generic sweeps drove it. Both conventions are authored here, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTrunkDecayStrength as compute } from "../../calc-arborist.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("24 in trunk, 4 in shell -> 16 in hollow, 29.63% (cube) loss, 19.75% section-modulus, t/r 0.333", () => {
  const r = compute({ diameter_in: 24, shell_thick_in: 4 });
  assert.ok(near(r.hollow_d_in, 24 - 8), "D - 2t = 16 in");
  assert.ok(near(r.loss_pct, Math.pow(16, 3) / Math.pow(24, 3) * 100), "hollow^3/D^3 = 29.63%");
  assert.ok(near(r.section_modulus_loss_pct, Math.pow(16, 4) / Math.pow(24, 4) * 100), "hollow^4/D^4 = 19.75%");
  assert.ok(near(r.t_over_r, 4 / 12), "t/(D/2) = 0.333");
  assert.equal(r.concern, false, "0.333 is above the 0.30 Mattheck threshold");
});

test("A thinner shell is a bigger hollow and a larger strength loss", () => {
  const thick = compute({ diameter_in: 24, shell_thick_in: 6 }).loss_pct;
  const thin = compute({ diameter_in: 24, shell_thick_in: 2 }).loss_pct;
  assert.ok(thin > thick, "less sound wood -> more lost strength");
});

test("Guards: non-positive diameter/shell, shell at least half the diameter", () => {
  assert.ok(compute({ diameter_in: 0, shell_thick_in: 4 }).error, "zero diameter refused");
  assert.ok(compute({ diameter_in: 24, shell_thick_in: 0 }).error, "zero shell refused");
  assert.ok(compute({ diameter_in: 24, shell_thick_in: 12 }).error, "shell >= half refused (no hollow)");
});

// Michaelis-Menten enzyme kinetics: value-pin (calc-labmolecular.js).
//
// computeMichaelisMenten: v = Vmax x [S] / (Km + [S]); percent of Vmax = v/Vmax x 100; at [S] = Km the
//   velocity is exactly half of Vmax. Expected values authored from that relation, not read from the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMichaelisMenten as compute } from "../../calc-labmolecular.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("at [S] = Km the velocity is exactly half of Vmax", () => {
  const r = compute({ vmax: 100, km: 25, substrate: 25 });
  assert.ok(near(r.velocity, 100 * 25 / (25 + 25)), "50");
  assert.ok(near(r.percent_vmax, 50));
  assert.equal(r.at_half, true);
});

test("[S] = 3 Km gives 75% of Vmax", () => {
  const r = compute({ vmax: 100, km: 25, substrate: 75 });
  assert.ok(near(r.velocity, 100 * 75 / (25 + 75)), "75");
  assert.ok(near(r.percent_vmax, 75));
  assert.equal(r.at_half, false);
});

test("zero substrate gives zero velocity (valid, not an error)", () => {
  const r = compute({ vmax: 100, km: 25, substrate: 0 });
  assert.ok(near(r.velocity, 0));
  assert.ok(near(r.percent_vmax, 0));
});

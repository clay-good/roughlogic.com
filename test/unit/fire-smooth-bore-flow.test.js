// Smooth-bore nozzle flow and reaction (IFSTA): value-pin (calc-fire.js).
//
// computeSmoothBoreFlow: gpm = 29.7 x d^2 x sqrt(NP); nozzle reaction = 1.57 x d^2 x NP. Authored from
//   the IFSTA smooth-bore discharge relation, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSmoothBoreFlow as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("a 1 in tip at 50 psi flows ~210 gpm with 78.5 lb reaction", () => {
  const r = compute({ bore_in: 1, nozzle_pressure_psi: 50 });
  assert.ok(near(r.gpm, 29.7 * 1 * 1 * Math.sqrt(50)), "210.01 gpm");
  assert.ok(near(r.reaction_lb, 1.57 * 1 * 1 * 50), "78.5 lb");
});

test("flow scales with the square of the bore", () => {
  const r = compute({ bore_in: 1.25, nozzle_pressure_psi: 50 });
  assert.ok(near(r.gpm, 29.7 * 1.25 ** 2 * Math.sqrt(50)), "d^2 dependence");
  assert.ok(near(r.reaction_lb, 1.57 * 1.25 ** 2 * 50));
});

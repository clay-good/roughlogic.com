// Smooth-bore tip diameter for a target flow (IFSTA): value-pin (calc-fire.js).
//
// computeSmoothBoreDiameterForFlow: inverting gpm = 29.7 d^2 sqrt(NP) gives bore = sqrt(gpm / (29.7
//   sqrt(NP))); nozzle reaction = 1.57 x d^2 x NP. Authored from the IFSTA discharge relation, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSmoothBoreDiameterForFlow as compute } from "../../calc-fire.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("the 210 gpm a 1 in tip at 50 psi delivers inverts back to a 1 in bore", () => {
  const gpm = 29.7 * 1 * 1 * Math.sqrt(50); // 210.0107
  const r = compute({ target_gpm: gpm, nozzle_pressure_psi: 50 });
  assert.ok(near(r.bore_in, 1), "round-trip of the smooth-bore flow relation");
  assert.ok(near(r.reaction_lb, 1.57 * 50), "1.57 * 1^2 * 50 = 78.5 lb");
});

test("the bore formula matches the published inverse", () => {
  const r = compute({ target_gpm: 265, nozzle_pressure_psi: 50 });
  assert.ok(near(r.bore_in, Math.sqrt(265 / (29.7 * Math.sqrt(50)))), "sqrt(gpm/(29.7 sqrt NP))");
  assert.ok(near(r.reaction_lb, 1.57 * r.bore_in ** 2 * 50));
});

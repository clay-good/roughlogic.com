// Inelastic stiffness-reduction factor tau_b (AISC 360 Chapter C / DAM): value-pin (calc-steel.js).
//
// computeSteelTauBStiffnessReduction: for alpha Pr/Py <= 0.5, tau_b = 1.0; above 0.5, tau_b = 4 (alpha Pr/Py)
//   (1 - alpha Pr/Py); Py = Fy Ag, alpha = 1.0 LRFD / 1.6 ASD; flexural factor = 0.8 tau_b. Only the generic
//   sweeps drove it. The relation is authored here from AISC, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteelTauBStiffnessReduction as compute } from "../../calc-steel.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("W10x49 (Ag 14.4, Fy 50), Pr 400 kip LRFD -> Py 720, ratio 0.556, tau_b 0.988, 0.790 EI", () => {
  const r = compute({ pr_kip: 400, fy_ksi: 50, ag_in2: 14.4, method: "LRFD" });
  const ratio = 1 * 400 / (50 * 14.4);
  assert.ok(near(r.py_kip, 50 * 14.4), "Py = Fy Ag = 720 kip");
  assert.ok(near(r.ratio, ratio), "alpha Pr/Py = 0.556");
  assert.ok(near(r.tau_b, 4 * ratio * (1 - ratio)), "4 r (1-r) = 0.988");
  assert.ok(near(r.flexural_stiffness_factor, 0.8 * 4 * ratio * (1 - ratio)), "0.8 tau_b = 0.790");
});

test("At or below half of yield, tau_b is flat 1.0 (just the 0.8 reduction)", () => {
  const r = compute({ pr_kip: 300, fy_ksi: 50, ag_in2: 14.4, method: "LRFD" });
  assert.ok(300 / 720 <= 0.5, "ratio 0.417 <= 0.5");
  assert.ok(near(r.tau_b, 1.0), "tau_b = 1");
  assert.ok(near(r.flexural_stiffness_factor, 0.8), "flat 0.8 EI");
});

test("ASD (alpha 1.6) reaches the tau_b < 1 branch at a lower Pr than LRFD", () => {
  const r = compute({ pr_kip: 300, fy_ksi: 50, ag_in2: 14.4, method: "ASD" });
  const ratio = 1.6 * 300 / 720; // 0.667 > 0.5
  assert.ok(near(r.tau_b, 4 * ratio * (1 - ratio)), "tau_b < 1 under ASD");
});

test("Guards: alpha Pr above Py, non-positive inputs", () => {
  assert.ok(compute({ pr_kip: 800, fy_ksi: 50, ag_in2: 14.4, method: "LRFD" }).error, "alpha Pr > Py refused");
  assert.ok(compute({ pr_kip: 400, fy_ksi: 0, ag_in2: 14.4 }).error, "zero Fy refused");
});

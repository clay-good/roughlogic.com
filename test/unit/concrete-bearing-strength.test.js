// ACI 318-19 concrete bearing strength: value-pin (calc-concrete.js).
//
// computeConcreteBearingStrength is ACI 318-19 22.8.3: the confinement factor
// sqrt(A2/A1) capped at 2.0, Bn = 0.85 * f'c * A1 * sqrt_ratio, and the bearing
// design strength phiBn = 0.65 * Bn (phi for bearing, 21.2). Only the generic
// bounds sweeps drove it; no test pinned the values. These are the ACI 22.8.3
// equations, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeConcreteBearingStrength } from "../../calc-concrete.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Bn = 0.85 f'c A1 sqrt(A2/A1), with the confinement factor at its 2.0 cap", () => {
  const r = computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 1296, fc_psi: 4000, factored_load_kip: 500 });
  // sqrt(1296/144) = 3.0 -> capped at 2.0
  assert.ok(near(r.sqrt_ratio, 2.0), "confinement factor pinned at the 2.0 cap");
  assert.ok(near(r.bn_lb, 0.85 * 4000 * 144 * 2.0), "Bn formula");
  assert.ok(near(r.bn_lb, 979200), `Bn = 979,200 lb, got ${r.bn_lb}`);
  assert.ok(near(r.phibn_kip, 0.65 * r.bn_lb / 1000), "phiBn = 0.65 Bn");
  assert.ok(near(r.phibn_kip, 636.48), `phiBn ~636.5 kip, got ${r.phibn_kip}`);
  assert.ok(near(r.dcr, 500 / r.phibn_kip), "demand/capacity ratio");
});

test("Below the cap the factor is sqrt(A2/A1) and scales Bn", () => {
  const r = computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 324, fc_psi: 4000 });
  // sqrt(324/144) = 1.5, below the 2.0 cap
  assert.ok(near(r.sqrt_ratio, 1.5), "sqrt(2.25) = 1.5");
  assert.ok(near(r.bn_lb, 0.85 * 4000 * 144 * 1.5), "Bn with the 1.5 bonus");
  assert.ok(near(r.phibn_kip, 477.36), `phiBn ~477.4 kip, got ${r.phibn_kip}`);
  assert.equal(r.dcr, null, "no demand -> no ratio");
});

test("Equal areas give no confinement bonus (factor 1.0)", () => {
  const r = computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 144, fc_psi: 4000 });
  assert.ok(near(r.sqrt_ratio, 1.0), "A2 = A1 -> factor 1.0");
  assert.ok(near(r.bn_lb, 0.85 * 4000 * 144), "Bn = 0.85 f'c A1");
  assert.ok(near(r.phibn_kip, 318.24), `phiBn ~318.2 kip, got ${r.phibn_kip}`);
});

test("Invalid geometry and inputs are refused", () => {
  assert.ok(computeConcreteBearingStrength({ loaded_area_in2: 0, support_area_in2: 100, fc_psi: 4000 }).error, "A1 <= 0");
  assert.ok(computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 100, fc_psi: 4000 }).error, "A2 < A1 impossible");
  assert.ok(computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 144, fc_psi: 0 }).error, "f'c <= 0");
  assert.ok(computeConcreteBearingStrength({ loaded_area_in2: 144, support_area_in2: 144, fc_psi: 4000, factored_load_kip: -5 }).error, "Pu < 0");
});

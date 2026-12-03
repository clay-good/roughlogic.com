// Max temperature change before the thermal stress reaches allowable: value-pin.
//
// computeThermalStressMaxDeltaT inverts sigma = E*alpha*dT*restraint to give the
// largest temperature change a restrained member can take: dT_max = sigma_allow
// / (E*alpha*restraint). Only the generic sweeps drove it. The relation is the
// inverse of the restrained thermal-stress result, authored here from first
// principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermalStressMaxDeltaT, computeThermalStressRestrained } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A36 steel at 18,850 psi allowable gives a 100 F limit", () => {
  const r = computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 29e6, alpha: 6.5e-6, restraint: 1 });
  assert.ok(near(r.max_dT_F, 18850 / (29e6 * 6.5e-6 * 1)), "dT_max = sigma / (E*alpha*restraint)");
  assert.ok(near(r.max_dT_F, 100), "100 F");
});

test("Round-trip with the restrained-stress tile: sigma(dT) then dT_max(sigma) = dT", () => {
  const dT = 73;
  const sigma = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: dT, restraint: 1 }).sigma_psi;
  const back = computeThermalStressMaxDeltaT({ allowable_stress_psi: sigma, E_psi: 29e6, alpha: 6.5e-6, restraint: 1 });
  assert.ok(near(back.max_dT_F, dT), "the inverse recovers the original temperature change");
});

test("Less restraint allows a larger temperature swing", () => {
  const full = computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 29e6, alpha: 6.5e-6, restraint: 1 });
  const half = computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 29e6, alpha: 6.5e-6, restraint: 0.5 });
  assert.ok(near(half.max_dT_F, 2 * full.max_dT_F), "half restraint doubles the tolerable dT");
});

test("A lower E*alpha material tolerates a larger change", () => {
  const steel = computeThermalStressMaxDeltaT({ allowable_stress_psi: 20000, E_psi: 29e6, alpha: 6.5e-6 });
  const aluminum = computeThermalStressMaxDeltaT({ allowable_stress_psi: 20000, E_psi: 10e6, alpha: 13e-6 });
  assert.ok(near(aluminum.max_dT_F, 20000 / (10e6 * 13e-6)), "aluminum dT_max = sigma/(E*alpha)");
  assert.ok(aluminum.max_dT_F > steel.max_dT_F, "aluminum's lower E*alpha allows a bigger swing");
});

test("The limit is proportional to the allowable stress", () => {
  // dT_max is proportional to the allowable: double the allowable, double the dT.
  const lo = computeThermalStressMaxDeltaT({ allowable_stress_psi: 10000, E_psi: 29e6, alpha: 6.5e-6 });
  const hi = computeThermalStressMaxDeltaT({ allowable_stress_psi: 20000, E_psi: 29e6, alpha: 6.5e-6 });
  assert.ok(near(hi.max_dT_F / lo.max_dT_F, 2), "the limit is proportional to the allowable stress");
});

test("Zero restraint (no limit) and non-positive inputs are refused", () => {
  assert.ok(computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 29e6, alpha: 6.5e-6, restraint: 0 }).error, "unrestrained has no dT limit");
  assert.ok(computeThermalStressMaxDeltaT({ allowable_stress_psi: 0, E_psi: 29e6, alpha: 6.5e-6 }).error, "zero allowable refused");
  assert.ok(computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 0, alpha: 6.5e-6 }).error, "zero E refused");
  assert.ok(computeThermalStressMaxDeltaT({ allowable_stress_psi: 18850, E_psi: 29e6, alpha: 0 }).error, "zero alpha refused");
});

// Restrained thermal stress: value-pin (calc-construction.js).
//
// computeThermalStressRestrained gives the stress a member blocked from
// expanding develops, sigma = E*alpha*dT*restraint (independent of length), the
// restraint force F = sigma*A, and the free expansion alpha*L*dT. Only the
// generic sweeps drove it. sigma = E*alpha*dT is the textbook fully-restrained
// thermal-stress result, authored here from first principles, not from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThermalStressRestrained } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("A36 steel, 100 F rise, fully restrained: sigma = E*alpha*dT = 18,850 psi", () => {
  const r = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, L_in: 240, restraint: 1 });
  assert.ok(near(r.sigma_psi, 29e6 * 6.5e-6 * 100 * 1), "sigma = E*alpha*dT*restraint");
  assert.ok(near(r.sigma_psi, 18850), "18,850 psi (a classic steel result)");
  assert.ok(near(r.F_lb, 18850 * 5), "restraint force = sigma * area");
  assert.ok(near(r.F_lb, 94250), "94,250 lb");
  assert.ok(near(r.free_delta_in, 6.5e-6 * 240 * 100), "free expansion = alpha*L*dT");
  assert.ok(near(r.free_delta_in, 0.156), "0.156 in of blocked movement");
  assert.equal(r.compression, true, "heating a restrained member is compression");
});

test("The stress is independent of length", () => {
  const short = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, L_in: 12 });
  const long = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, L_in: 1200 });
  assert.ok(near(short.sigma_psi, long.sigma_psi), "sigma does not depend on L");
  // ...but the free expansion blocked does scale with length.
  assert.ok(near(long.free_delta_in / short.free_delta_in, 1200 / 12), "free movement scales with L");
});

test("Partial restraint scales the stress linearly; zero restraint gives zero", () => {
  const full = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, restraint: 1 });
  const half = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, restraint: 0.5 });
  assert.ok(near(half.sigma_psi, 0.5 * full.sigma_psi), "half restraint -> half stress");
  const free = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5, restraint: 0 });
  assert.equal(free.sigma_psi, 0, "an unrestrained member develops no thermal stress");
});

test("Cooling a restrained member is tension (negative stress)", () => {
  const r = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: -100, A_in2: 5 });
  assert.ok(near(r.sigma_psi, 29e6 * 6.5e-6 * -100), "sigma follows the sign of dT");
  assert.ok(near(r.sigma_psi, -18850), "-18,850 psi");
  assert.equal(r.compression, false, "cooling is tension, not compression");
});

test("Aluminum vs steel: larger alpha but lower E", () => {
  // Aluminum: E 10e6 psi, alpha 13e-6/F. Steel: E 29e6, alpha 6.5e-6.
  const al = computeThermalStressRestrained({ E_psi: 10e6, alpha: 13e-6, dT_F: 100, A_in2: 5 });
  const steel = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, A_in2: 5 });
  assert.ok(near(al.sigma_psi, 10e6 * 13e-6 * 100), "aluminum sigma = E*alpha*dT");
  assert.ok(al.sigma_psi < steel.sigma_psi, "aluminum's lower E*alpha nets a lower thermal stress");
});

test("Area and length may be omitted; bad inputs are refused", () => {
  const noAL = computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100 });
  assert.equal(noAL.F_lb, null, "no force without an area");
  assert.equal(noAL.free_delta_in, null, "no free expansion without a length");
  assert.ok(computeThermalStressRestrained({ E_psi: 0, alpha: 6.5e-6, dT_F: 100 }).error, "zero E refused");
  assert.ok(computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 0 }).error, "zero dT refused");
  assert.ok(computeThermalStressRestrained({ E_psi: 29e6, alpha: 6.5e-6, dT_F: 100, restraint: 1.5 }).error, "restraint over 1 refused");
});

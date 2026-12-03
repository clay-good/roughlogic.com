// Interference needed for a target holding force (inverse press-fit): value-pin (calc-shop.js).
//
// computePressFitInterferenceForForce inverts the Lame holding-force relation (linear in i):
//   i = holding x 2 Do^2 / (E (Do^2 - D^2) pi L mu)
// then reports the resulting contact pressure and hub bore stress, flagging them against an
// optional hub yield. Only the generic sweeps drove it. The inverse formula is authored
// here, and the round-trip against computePressFitPressure confirms it, not read from code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePressFitInterferenceForForce, computePressFitPressure } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Target 25,447 lb, D=2, Do=4, E=30e6, mu=0.12, L=3 -> i ~ 0.002 in", () => {
  const r = computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  assert.ok(near(r.interference_in, 25447 * 2 * 16 / (30e6 * (16 - 4) * Math.PI * 3 * 0.12)), "i = hold 2 Do^2 / (E (Do^2-D^2) pi L mu)");
  assert.ok(near(r.interference_in, 0.002, 1e-5), "~0.002 in");
});

test("Round-trip: the interference reported reproduces the target holding force", () => {
  const inv = computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  const fwd = computePressFitPressure({ shaft_dia_in: 2, interference_in: inv.interference_in, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  assert.ok(near(fwd.holding_lb, 25447), "forward holding at that interference = the target");
  assert.ok(near(fwd.p_psi, inv.p_psi), "and the same reported contact pressure");
  assert.ok(near(fwd.hub_stress_psi, inv.hub_stress_psi), "and hub bore stress");
});

test("The hub-yield flag fires when the bore stress exceeds the entered yield", () => {
  const safe = computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3, hub_yield_psi: 30000 });
  const burst = computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3, hub_yield_psi: 10000 });
  assert.match(safe.yield_flag, /within hub yield/, "18,750 psi bore < 30,000 yield");
  assert.match(burst.yield_flag, /EXCEEDS/, "18,750 psi bore > 10,000 yield");
  assert.equal(computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 }).yield_flag, null, "no yield entered -> no flag");
});

test("Guards: non-positive target/inputs, Do <= D, and zero friction are refused", () => {
  assert.ok(computePressFitInterferenceForForce({ target_holding_lb: 0, shaft_dia_in: 2, hub_od_in: 4, engagement_in: 3 }).error, "zero target refused");
  assert.ok(computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 4, hub_od_in: 4, engagement_in: 3 }).error, "Do = D refused");
  assert.ok(computePressFitInterferenceForForce({ target_holding_lb: 25447, shaft_dia_in: 2, hub_od_in: 4, engagement_in: 3, friction_coeff: 0 }).error, "zero friction refused");
});

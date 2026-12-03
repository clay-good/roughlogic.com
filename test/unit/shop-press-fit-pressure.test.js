// Interference (press) fit pressure, holding force, hub stress: value-pin (calc-shop.js).
//
// computePressFitPressure is the Lame same-material solid-shaft model:
//   contact pressure p = (E i / D)(Do^2 - D^2)/(2 Do^2)
//   axial holding force = p pi D L mu
//   hub bore (hoop) stress = p (Do^2 + D^2)/(Do^2 - D^2)
// Only the generic sweeps drove it. The three formulas and the D2/i0.002/Do4 anchor are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePressFitPressure } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("D=2, i=0.002, Do=4, E=30e6, mu=0.12, L=3 -> p 11,250 psi", () => {
  const r = computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.002, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  assert.ok(near(r.p_psi, (30e6 * 0.002 / 2) * (16 - 4) / (2 * 16)), "p = (E i / D)(Do^2 - D^2)/(2 Do^2)");
  assert.ok(near(r.p_psi, 11250));
  assert.ok(near(r.holding_lb, 11250 * Math.PI * 2 * 3 * 0.12), "holding = p pi D L mu");
  assert.ok(near(r.holding_lb, 25446.900494077323));
  assert.ok(near(r.hub_stress_psi, 11250 * (16 + 4) / (16 - 4)), "hoop = p (Do^2 + D^2)/(Do^2 - D^2)");
  assert.ok(near(r.hub_stress_psi, 18750));
});

test("A thinner hub develops less pressure for the same interference", () => {
  const thick = computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.002, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  const thin = computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.002, hub_od_in: 2.5, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  assert.ok(thin.p_psi < thick.p_psi, "Do closer to D -> lower pressure");
  assert.ok(thin.holding_lb < thick.holding_lb, "and the holding force collapses");
});

test("Pressure and holding force are linear in interference", () => {
  const base = computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.002, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  const dbl = computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.004, hub_od_in: 4, modulus_psi: 30e6, friction_coeff: 0.12, engagement_in: 3 });
  assert.ok(near(dbl.p_psi, 2 * base.p_psi), "2x interference -> 2x pressure");
  assert.ok(near(dbl.holding_lb, 2 * base.holding_lb), "and 2x holding force");
});

test("Guards: non-positive inputs and Do <= D are refused", () => {
  assert.ok(computePressFitPressure({ shaft_dia_in: 0, interference_in: 0.002, hub_od_in: 4, engagement_in: 3 }).error, "zero shaft refused");
  assert.ok(computePressFitPressure({ shaft_dia_in: 2, interference_in: 0, hub_od_in: 4, engagement_in: 3 }).error, "zero interference refused");
  assert.ok(computePressFitPressure({ shaft_dia_in: 2, interference_in: 0.002, hub_od_in: 4, engagement_in: 0 }).error, "zero length refused");
  assert.ok(computePressFitPressure({ shaft_dia_in: 4, interference_in: 0.002, hub_od_in: 4, engagement_in: 3 }).error, "Do = D refused");
});

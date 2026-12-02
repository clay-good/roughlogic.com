// ASHRAE 62.2 whole-house ventilation: value-pin (calc-hvacservice.js).
//
// computeAshrae622Ventilation sizes the continuous whole-house fan: the total
// required ventilation Qtot = 0.03*CFA + 7.5*(Nbr+1) (62.2-2019 Eq. 4.1a) and the
// fan flow Qfan = Qtot - Phi*Qinf*Aext (Eq. 4.2), where Phi = 1 for a balanced
// system and Qinf/Qtot for an unbalanced (exhaust- or supply-only) one. Only the
// generic bounds sweeps drove it; no test pinned the equations. Under-sizing the
// fan under-ventilates the house (an indoor-air-quality defect) -- a 2026-09
// regression took the full infiltration credit off an exhaust-only house -- so the
// equations are pinned here, authored from ASHRAE 62.2, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAshrae622Ventilation } from "../../calc-hvacservice.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("62.2 Eq. 4.1a: Qtot = 0.03*CFA + 7.5*(Nbr+1)", () => {
  // 2000 ft^2, 3 bedrooms: 0.03*2000 + 7.5*4 = 60 + 30 = 90 cfm.
  assert.ok(near(computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3 }).q_tot, 90), "2000/3br -> 90");
  // Occupants are assumed Nbr+1, so a studio (0 bedrooms) still gets 7.5*1.
  assert.ok(near(computeAshrae622Ventilation({ floor_area_ft2: 1000, bedrooms: 0 }).q_tot, 0.03 * 1000 + 7.5), "0 br -> 7.5*(0+1)");
  assert.ok(near(computeAshrae622Ventilation({ floor_area_ft2: 3000, bedrooms: 4 }).q_tot, 0.03 * 3000 + 7.5 * 5), "3000/4br");
});

test("62.2 Eq. 4.2: a balanced system takes the full infiltration credit", () => {
  // Phi = 1, Qfan = Qtot - Qinf*Aext. 90 - 40 = 50 cfm.
  const r = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 40, system_type: "balanced" });
  assert.ok(near(r.q_fan, 90 - 40), "balanced: full 40 credit");
});

test("62.2 Eq. 4.2: an unbalanced system takes only a Qinf/Qtot share of the credit", () => {
  // Phi = Qinf/Qtot = 40/90, Qfan = 90 - (40/90)*40 = 90 - 17.78 = 72.2 cfm.
  const r = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 40, system_type: "unbalanced" });
  assert.ok(near(r.q_fan, 90 - (40 / 90) * 40), "unbalanced: reduced credit");
  // The reduced credit means an exhaust-only house needs MORE fan than a balanced
  // one at the same measured infiltration (this is the 2026-09 regression's fix).
  const bal = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 40, system_type: "balanced" });
  assert.ok(r.q_fan > bal.q_fan, "unbalanced fan > balanced fan at equal credit");
});

test("Aext scales the credit, and the fan never goes below zero", () => {
  // Attached unit: only half the envelope is exterior, so half the credit applies.
  const full = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 40, system_type: "balanced", a_ext: 1 });
  const half = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 40, system_type: "balanced", a_ext: 0.5 });
  assert.ok(near(half.q_fan, 90 - 40 * 0.5), "half Aext -> half credit");
  assert.ok(half.q_fan > full.q_fan, "less credit -> more fan");
  // A credit at or above Qtot zeroes the fan (no continuous fan required).
  const none = computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: 200, system_type: "balanced" });
  assert.equal(none.q_fan, 0, "credit >= Qtot -> no fan");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeAshrae622Ventilation({ floor_area_ft2: 0, bedrooms: 3 }).error, "zero area");
  assert.ok(computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: -1 }).error, "negative bedrooms");
  assert.ok(computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, infil_credit_cfm: -1 }).error, "negative credit");
  assert.ok(computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, a_ext: 0 }).error, "Aext out of range");
  assert.ok(computeAshrae622Ventilation({ floor_area_ft2: 2000, bedrooms: 3, system_type: "trickle" }).error, "unknown system");
});

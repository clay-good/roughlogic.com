// Neutral grounding resistor sizing (IEEE 142): value-pin (calc-elecdesign.js).
//
// computeNeutralGroundingResistor: the resistor sees V_LN = V_LL / sqrt(3); R = V_LN / I_ground,
//   P = I_ground^2 R (= V_LN I_ground). Only the generic sweeps drove it. The relation is authored here from
//   IEEE 142, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeNeutralGroundingResistor as compute } from "../../calc-elecdesign.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4160 V L-L, 5 A target (HRG) -> V_LN 2401.8, R 480.4 ohm, P 12,009 W", () => {
  const r = compute({ system_voltage_ll_v: 4160, target_fault_a: 5, duty: "hrg" });
  assert.ok(near(r.v_ln_v, 4160 / Math.sqrt(3)), "V_LL / sqrt(3), NOT V_LL");
  assert.ok(near(r.r_ohm, (4160 / Math.sqrt(3)) / 5), "R = V_LN / I = 480.4 ohm");
  assert.ok(near(r.p_watt, 5 * 5 * ((4160 / Math.sqrt(3)) / 5)), "I^2 R = 12,009 W");
  assert.equal(r.duty, "hrg");
});

test("A higher target current (LRG) gives a smaller resistor", () => {
  const hrg = compute({ system_voltage_ll_v: 4160, target_fault_a: 5, duty: "hrg" }).r_ohm;
  const lrg = compute({ system_voltage_ll_v: 4160, target_fault_a: 200, duty: "lrg" }).r_ohm;
  assert.ok(lrg < hrg, "200 A LRG -> much smaller R");
});

test("Guards: non-positive voltage/current, bad duty", () => {
  assert.ok(compute({ system_voltage_ll_v: 0, target_fault_a: 5, duty: "hrg" }).error, "zero voltage refused");
  assert.ok(compute({ system_voltage_ll_v: 4160, target_fault_a: 0, duty: "hrg" }).error, "zero current refused");
  assert.ok(compute({ system_voltage_ll_v: 4160, target_fault_a: 5, duty: "medium" }).error, "bad duty refused");
});

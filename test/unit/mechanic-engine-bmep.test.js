// Brake mean effective pressure: value-pin (calc-mechanic.js).
//
// computeEngineBmep normalizes torque by displacement (SAE / Heywood):
//   BMEP = 2*pi*n_rev*T / V_d ; with T in lb-ft (x12 to lb-in) and V_d in CID this is
//   48*pi x T/V_d for a 4-stroke (n_rev = 2) and 24*pi for a 2-stroke (n_rev = 1)
//   i.e. 150.796 and 75.398 -- the constants the code stores.
// Only the generic sweeps drove it. The 2*pi*n_rev*12 origin of the constant is authored
// here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEngineBmep } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 lb-ft, 350 CID, 4-stroke -> 172.3 psi, and the factor is 48*pi (150.796)", () => {
  const r = computeEngineBmep({ torque_lb_ft: 400, displacement_cid: 350, cycle_type: "four_stroke" });
  // 4-stroke: 2 crank revs per power stroke, torque x12 to lb-in -> 2*pi*2*12 = 48*pi.
  assert.ok(near(r.factor, 48 * Math.PI, 1e-5), "the physical constant is 48*pi for a 4-stroke");
  assert.ok(near(r.factor, 150.796), "stored to 3 decimals");
  assert.ok(near(r.bmep_psi, r.factor * 400 / 350), "BMEP = factor x torque / displacement");
  assert.ok(near(r.bmep_psi, 172.3382857142857));
  assert.ok(r.band.includes("naturally-aspirated"), "172 psi is a healthy N/A gasoline engine");
});

test("A 2-stroke fires every revolution, so its factor is half the 4-stroke's (24*pi)", () => {
  const two = computeEngineBmep({ torque_lb_ft: 400, displacement_cid: 350, cycle_type: "two_stroke" });
  assert.ok(near(two.factor, 24 * Math.PI, 1e-5), "24*pi for a 2-stroke (n_rev = 1)");
  assert.ok(near(two.factor, 75.398));
  assert.ok(near(two.bmep_psi, 75.398 * 400 / 350));
  assert.ok(near(two.bmep_psi, 86.16914285714284));
});

test("BMEP strips out size: the same BMEP from a small or large engine at proportional torque", () => {
  const big = computeEngineBmep({ torque_lb_ft: 400, displacement_cid: 350, cycle_type: "four_stroke" });
  const small = computeEngineBmep({ torque_lb_ft: 400 * 122 / 350, displacement_cid: 122, cycle_type: "four_stroke" });
  assert.ok(near(small.bmep_psi, big.bmep_psi), "a 2.0L at proportional torque reads the same BMEP as a 350");
});

test("Interpretation bands: a boosted engine reads high, a mild one low", () => {
  const boosted = computeEngineBmep({ torque_lb_ft: 500, displacement_cid: 122, cycle_type: "four_stroke" });
  assert.ok(boosted.bmep_psi > 190, "a 500 lb-ft 2.0L is well into boosted territory");
  assert.ok(/boosted|turbo|high/.test(boosted.band));
});

test("Guards: bad cycle type and non-positive torque/displacement are refused", () => {
  assert.ok(computeEngineBmep({ torque_lb_ft: 400, displacement_cid: 350, cycle_type: "rotary" }).error, "unknown cycle refused");
  assert.ok(computeEngineBmep({ torque_lb_ft: 0, displacement_cid: 350 }).error, "zero torque refused");
  assert.ok(computeEngineBmep({ torque_lb_ft: 400, displacement_cid: 0 }).error, "zero displacement refused");
});

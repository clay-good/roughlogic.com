// Hydraulic motor torque, speed, and power: value-pin (calc-mechanic.js).
//
// computeHydraulicMotorTorqueSpeed is the standard fluid-power motor relation:
//   torque(in-lb) = psi x disp / (2 pi) x mech_eff
//   rpm = 231 x gpm / disp x vol_eff  (231 in^3 per gallon)
//   output hp = torque x rpm / 63025
// Only the generic sweeps drove it. The 2 pi torque divisor, the 231 in^3/gal, and the 63025
// (in-lb x rpm per hp) are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicMotorTorqueSpeed } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2000 psi, 2.0 in^3/rev, 10 gpm, 90%/95% -> 573 in-lb, 1097 rpm, 9.98 hp", () => {
  const r = computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 2.0, gpm: 10, mech_eff: 0.90, vol_eff: 0.95 });
  assert.ok(near(r.torque_inlb, 2000 * 2.0 / (2 * Math.PI) * 0.90), "torque = psi disp / (2 pi) x mech eff");
  assert.ok(near(r.torque_inlb, 572.9577951308232));
  assert.ok(near(r.rpm, 231 * 10 / 2.0 * 0.95), "rpm = 231 gpm / disp x vol eff");
  assert.equal(r.rpm, 1097.25);
  assert.ok(near(r.output_hp, r.torque_inlb * r.rpm / 63025), "hp = torque rpm / 63025");
  assert.ok(near(r.output_hp, 9.97505657607768));
});

test("A larger displacement trades speed for torque at the same flow and pressure", () => {
  const small = computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 2.0, gpm: 10, mech_eff: 0.9, vol_eff: 0.95 });
  const big = computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 4.0, gpm: 10, mech_eff: 0.9, vol_eff: 0.95 });
  assert.ok(near(big.torque_inlb, small.torque_inlb * 2), "double displacement -> double torque");
  assert.ok(near(big.rpm, small.rpm / 2), "and half the speed");
  assert.ok(near(big.output_hp, small.output_hp), "same power");
});

test("Volumetric efficiency scales speed; mechanical efficiency scales torque", () => {
  const base = computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 2.0, gpm: 10, mech_eff: 1, vol_eff: 1 });
  assert.ok(near(base.rpm, 231 * 10 / 2.0), "100% vol eff -> theoretical speed");
  assert.ok(near(base.torque_inlb, 2000 * 2.0 / (2 * Math.PI)), "100% mech eff -> theoretical torque");
});

test("Guards: non-positive pressure/displacement/flow and out-of-range efficiencies", () => {
  assert.ok(computeHydraulicMotorTorqueSpeed({ psi: 0, disp_in3: 2, gpm: 10 }).error, "zero pressure refused");
  assert.ok(computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 0, gpm: 10 }).error, "zero displacement refused");
  assert.ok(computeHydraulicMotorTorqueSpeed({ psi: 2000, disp_in3: 2, gpm: 10, mech_eff: 1.5 }).error, "mech eff > 1 refused");
});

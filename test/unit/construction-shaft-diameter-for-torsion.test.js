// Solid shaft diameter for torsion: value-pin (calc-construction.js).
//
// computeShaftDiameterForTorsion sizes a solid circular shaft for an allowable
// torsional shear: from tau = 16T/(pi*d^3), d = (16T/(pi*tau))^(1/3), with the
// polar moment J = pi*d^4/32 and the angle of twist theta = T*L/(J*G). Only the
// generic sweeps drove it. These are the mechanics-of-materials circular-torsion
// formulas, authored here from first principles, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShaftDiameterForTorsion } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("12,000 lb-in at 8,000 psi allowable sizes a ~1.97 in shaft", () => {
  const r = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000, L_in: 24, G_psi: 11.5e6 });
  assert.ok(near(r.d_in, Math.cbrt((16 * 12000) / (Math.PI * 8000))), "d = (16T/(pi*tau))^(1/3)");
  assert.ok(near(r.d_in, 1.9694900436853933, 1e-6), "d = 1.97 in");
  assert.ok(near(r.J_in4, (Math.PI * r.d_in ** 4) / 32), "J = pi*d^4/32");
});

test("Self-consistency: the sized diameter develops exactly the allowable shear", () => {
  const r = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000 });
  const tauAtD = (16 * 12000) / (Math.PI * r.d_in ** 3);
  assert.ok(near(tauAtD, 8000), "back-substituting d recovers tau = 8,000 psi");
});

test("Angle of twist theta = T*L/(J*G), converted to degrees", () => {
  const r = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000, L_in: 24, G_psi: 11.5e6 });
  assert.ok(near(r.theta_rad, (12000 * 24) / (r.J_in4 * 11.5e6)), "theta = T*L/(J*G)");
  assert.ok(near(r.theta_deg, r.theta_rad * 180 / Math.PI), "deg = rad * 180/pi");
  assert.ok(near(r.theta_deg, 0.9714092324057881, 1e-6), "~0.97 deg");
});

test("Diameter grows with the cube root of torque (stress falls as 1/d^3)", () => {
  const base = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000 });
  const dbl = computeShaftDiameterForTorsion({ T_lbin: 24000, tau_allow_psi: 8000 });
  assert.ok(near(dbl.d_in / base.d_in, Math.cbrt(2)), "double the torque raises d by 2^(1/3) = 1.26");
});

test("A higher allowable stress permits a smaller shaft", () => {
  const soft = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000 }).d_in;
  const hard = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 16000 }).d_in;
  assert.ok(hard < soft, "a higher allowable shrinks the shaft");
  assert.ok(near(soft / hard, Math.cbrt(2)), "halving the stress allowance raises d by 2^(1/3)");
});

test("Twist is reported only with a length and G; bad inputs are refused", () => {
  const noTwist = computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 8000 });
  assert.equal(noTwist.theta_rad, null, "no angle without a length");
  assert.ok(computeShaftDiameterForTorsion({ T_lbin: 0, tau_allow_psi: 8000 }).error, "zero torque refused");
  assert.ok(computeShaftDiameterForTorsion({ T_lbin: 12000, tau_allow_psi: 0 }).error, "zero allowable refused");
});

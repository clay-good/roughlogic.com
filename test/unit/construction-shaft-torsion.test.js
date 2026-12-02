// Circular shaft torsion: value-pin (calc-construction.js).
//
// computeShaftTorsion is the mechanics-of-materials shaft: polar moment
// J = pi*(d^4 - di^4)/32, max surface shear tau = T*(d/2)/J (= 16T/(pi*d^3) for
// a solid shaft), and angle of twist theta = T*L/(J*G). Only the generic bounds
// sweeps drove it; no test pinned the values. They are the torsion formulas, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShaftTorsion } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { T_lbin: 12000, d_in: 1.5, di_in: 0, L_in: 24, G_psi: 11.5e6 };

test("Polar moment J = pi*(d^4 - di^4)/32", () => {
  assert.ok(near(computeShaftTorsion(base).J_in4, Math.PI * Math.pow(1.5, 4) / 32), "solid J");
  // Hollow: the bore removes pi*di^4/32.
  const hollow = computeShaftTorsion({ ...base, di_in: 1.0 });
  assert.ok(near(hollow.J_in4, Math.PI * (Math.pow(1.5, 4) - Math.pow(1.0, 4)) / 32), "hollow J");
  assert.ok(hollow.J_in4 < computeShaftTorsion(base).J_in4, "bore reduces J");
});

test("Max shear tau = T*(d/2)/J, equal to 16T/(pi*d^3) for a solid shaft", () => {
  const r = computeShaftTorsion(base);
  assert.ok(near(r.tau_psi, 12000 * (1.5 / 2) / r.J_in4), "tau = T r / J");
  assert.ok(near(r.tau_psi, 16 * 12000 / (Math.PI * Math.pow(1.5, 3))), "= 16T/(pi d^3) solid");
  assert.ok(Math.abs(r.tau_psi - 18108) < 2, `~18,108 psi, got ${r.tau_psi}`);
});

test("Angle of twist theta = T*L/(J*G), reported in rad and deg; null without L and G", () => {
  const r = computeShaftTorsion(base);
  assert.ok(near(r.theta_rad, 12000 * 24 / (r.J_in4 * 11.5e6)), "theta = T L/(J G)");
  assert.ok(near(r.theta_deg, r.theta_rad * 180 / Math.PI), "rad -> deg");
  assert.ok(Math.abs(r.theta_deg - 2.887) < 0.005, `~2.89 deg, got ${r.theta_deg}`);
  assert.equal(computeShaftTorsion({ ...base, L_in: 0 }).theta_rad, null, "no length -> no twist");
});

test("Solid-shaft shear falls with d^3 and twist with d^4", () => {
  const b = computeShaftTorsion(base);
  const big = computeShaftTorsion({ ...base, d_in: 3.0 });
  assert.ok(near(big.tau_psi, b.tau_psi / 8), "double d -> tau/8 (d^3)");
  assert.ok(near(big.theta_rad, b.theta_rad / 16), "double d -> twist/16 (d^4)");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeShaftTorsion({ ...base, T_lbin: 0 }).error, "T <= 0");
  assert.ok(computeShaftTorsion({ ...base, d_in: 0 }).error, "d <= 0");
  assert.ok(computeShaftTorsion({ ...base, di_in: 1.5 }).error, "di not < d");
  assert.ok(computeShaftTorsion({ ...base, L_in: 24, G_psi: 0 }).error, "G <= 0 when provided");
});

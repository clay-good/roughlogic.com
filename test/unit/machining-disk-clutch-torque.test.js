// Disk-clutch / plate-brake friction torque: value-pin (calc-machining.js).
//
// computeDiskClutchTorque is the Shigley Ch.16 clutch: uniform-wear torque
// T = F*mu*N*(ro+ri)/2 (the conservative design value, peak pressure at the
// inner radius p_max = F/(2*pi*ri*(ro-ri))) and uniform-pressure torque
// T = (2/3)*F*mu*N*(ro^3-ri^3)/(ro^2-ri^2) for a fresh facing. Only the generic
// bounds sweeps drove it; no test pinned the values. They are the Shigley
// formulas, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDiskClutchTorque } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { clamp_force_lbf: 1000, friction_coefficient: 0.3, outer_radius_in: 3, inner_radius_in: 2, friction_surfaces: 1 };

test("Uniform-wear torque T = F*mu*N*(ro+ri)/2", () => {
  const r = computeDiskClutchTorque(base);
  assert.ok(near(r.uniform_wear_torque_in_lbf, 1000 * 0.3 * 1 * (3 + 2) / 2), "F mu N (ro+ri)/2");
  assert.equal(r.uniform_wear_torque_in_lbf, 750, "example -> 750 in-lbf");
});

test("Uniform-pressure torque T = (2/3)*F*mu*N*(ro^3-ri^3)/(ro^2-ri^2), and runs above the wear value", () => {
  const r = computeDiskClutchTorque(base);
  const expected = (2 / 3) * 1000 * 0.3 * 1 * (27 - 8) / (9 - 4);
  assert.ok(near(r.uniform_pressure_torque_in_lbf, expected), "(2/3) F mu N (ro^3-ri^3)/(ro^2-ri^2)");
  assert.ok(Math.abs(r.uniform_pressure_torque_in_lbf - 760) < 1e-6, "example -> 760 in-lbf");
  assert.ok(r.uniform_pressure_torque_in_lbf > r.uniform_wear_torque_in_lbf, "fresh facing runs higher");
});

test("Max contact pressure p_max = F/(2*pi*ri*(ro-ri)), at the inner radius", () => {
  const r = computeDiskClutchTorque(base);
  assert.ok(near(r.max_pressure_psi, 1000 / (2 * Math.PI * 2 * (3 - 2))), "F/(2 pi ri (ro-ri))");
  assert.ok(Math.abs(r.max_pressure_psi - 79.58) < 0.01, `~79.6 psi, got ${r.max_pressure_psi}`);
});

test("Torque scales linearly with the number of friction surfaces (single plate N=2 doubles it)", () => {
  const one = computeDiskClutchTorque(base);
  const two = computeDiskClutchTorque({ ...base, friction_surfaces: 2 });
  assert.ok(near(two.uniform_wear_torque_in_lbf, 2 * one.uniform_wear_torque_in_lbf), "wear torque doubles");
  assert.ok(near(two.uniform_pressure_torque_in_lbf, 2 * one.uniform_pressure_torque_in_lbf), "pressure torque doubles");
  // p_max does not depend on N (it is the clamp pressure distribution).
  assert.ok(near(two.max_pressure_psi, one.max_pressure_psi), "p_max independent of N");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeDiskClutchTorque({ ...base, clamp_force_lbf: 0 }).error, "F <= 0");
  assert.ok(computeDiskClutchTorque({ ...base, friction_coefficient: 0 }).error, "mu <= 0");
  assert.ok(computeDiskClutchTorque({ ...base, friction_coefficient: 30 }).error, "mu as percent");
  assert.ok(computeDiskClutchTorque({ ...base, inner_radius_in: 3 }).error, "ri not < ro");
  assert.ok(computeDiskClutchTorque({ ...base, friction_surfaces: 1.5 }).error, "N not whole");
  assert.ok(computeDiskClutchTorque({ ...base, outer_radius_in: 0 }).error, "ro <= 0");
});

// Gear-tooth bending stress (Lewis equation): value-pin (calc-mechanic.js).
//
// computeGearToothBendingStress is the 1892 Lewis beam-strength equation:
// sigma = Wt/(F*pc*y) with circular pitch pc = pi/Pd and the Lewis form factor
// y = a - b/T for the tooth system; the diametral form sigma = Wt*Pd/(F*Y) with
// Y = pi*y gives the same stress. Only the generic bounds sweeps drove it; no
// test pinned the values. They are the Lewis formulas and the published form
// factors (Shigley Table 14-2), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearToothBendingStress } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const base = { transmitted_load_lb: 500, diametral_pitch_1_in: 8, face_width_in: 1.5, number_of_teeth: 20, tooth_system: "20-full-depth" };

test("Lewis form factor y = a - b/T, per tooth system (a,b from Shigley)", () => {
  // 20-deg full depth a,b = 0.154, 0.912.
  assert.ok(near(computeGearToothBendingStress(base).lewis_form_factor_y, 0.154 - 0.912 / 20), "20 FD y");
  // 14.5-deg full depth a,b = 0.124, 0.684.
  assert.ok(near(computeGearToothBendingStress({ ...base, tooth_system: "14.5-full-depth" }).lewis_form_factor_y, 0.124 - 0.684 / 20), "14.5 FD y");
  // 20-deg stub a,b = 0.175, 0.841.
  assert.ok(near(computeGearToothBendingStress({ ...base, tooth_system: "20-stub" }).lewis_form_factor_y, 0.175 - 0.841 / 20), "20 stub y");
});

test("Circular pitch pc = pi/Pd and the diametral Lewis factor Y = pi*y", () => {
  const r = computeGearToothBendingStress(base);
  assert.ok(near(r.circular_pitch_in, Math.PI / 8), "pc = pi/Pd");
  assert.ok(near(r.lewis_Y_diametral, Math.PI * r.lewis_form_factor_y), "Y = pi y");
});

test("Bending stress sigma = Wt/(F*pc*y), equal to Wt*Pd/(F*Y)", () => {
  const r = computeGearToothBendingStress(base);
  const y = 0.154 - 0.912 / 20, pc = Math.PI / 8;
  assert.ok(near(r.bending_stress_psi, 500 / (1.5 * pc * y)), "Wt/(F pc y)");
  // The diametral form is the same stress.
  assert.ok(near(r.bending_stress_psi, 500 * 8 / (1.5 * Math.PI * y)), "= Wt Pd/(F Y)");
  // Works out to ~7,830 psi for this example.
  assert.ok(Math.abs(r.bending_stress_psi - 7830) < 5, `~7,830 psi, got ${r.bending_stress_psi}`);
});

test("Stress scales with the load and inversely with face width", () => {
  const r = computeGearToothBendingStress(base);
  assert.ok(near(computeGearToothBendingStress({ ...base, transmitted_load_lb: 1000 }).bending_stress_psi, 2 * r.bending_stress_psi), "double Wt -> double stress");
  assert.ok(near(computeGearToothBendingStress({ ...base, face_width_in: 3 }).bending_stress_psi, r.bending_stress_psi / 2), "double F -> half stress");
});

test("Undercut threshold: 18 (20 FD), 32 (14.5 FD), 14 (20 stub)", () => {
  assert.equal(computeGearToothBendingStress({ ...base, number_of_teeth: 17 }).undercut_flag !== null, true, "17 < 18 flags for 20 FD");
  assert.equal(computeGearToothBendingStress({ ...base, number_of_teeth: 18 }).undercut_flag, null, "18 is clear for 20 FD");
  assert.equal(computeGearToothBendingStress({ ...base, tooth_system: "14.5-full-depth", number_of_teeth: 31 }).undercut_flag !== null, true, "31 < 32 flags for 14.5 FD");
  assert.equal(computeGearToothBendingStress({ ...base, tooth_system: "20-stub", number_of_teeth: 14 }).undercut_flag, null, "14 is clear for 20 stub");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeGearToothBendingStress({ ...base, transmitted_load_lb: 0 }).error, "Wt <= 0");
  assert.ok(computeGearToothBendingStress({ ...base, diametral_pitch_1_in: 0 }).error, "Pd <= 0");
  assert.ok(computeGearToothBendingStress({ ...base, face_width_in: 0 }).error, "F <= 0");
  assert.ok(computeGearToothBendingStress({ ...base, number_of_teeth: 5 }).error, "T < 6");
  assert.ok(computeGearToothBendingStress({ ...base, number_of_teeth: 20.5 }).error, "T not whole");
  assert.ok(computeGearToothBendingStress({ ...base, tooth_system: "25-full-depth" }).error, "bad tooth system");
});

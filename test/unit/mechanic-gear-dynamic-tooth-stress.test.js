// Gear tooth dynamic (Barth) bending stress: value-pin (calc-mechanic.js).
//
// computeGearDynamicToothStress adds the Barth velocity factor to the Lewis stress:
//   D = T/Pd ; torque = 63025 HP/rpm ; Wt = 2 torque / D ; V = pi D N / 12
//   Kv = (1200 + V)/1200 cut, (600 + V)/600 cast ; Ki = 1.42 for an idler
//   sigma_static = Wt Pd / (F Y) (Y entered here) ; sigma_dynamic = sigma_static x Kv x Ki
//   allowable = Sut/3 ; SF = allowable / dynamic
// Only the generic sweeps drove it. The Barth Kv, the 1.42 idler factor, and the kinematics
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearDynamicToothStress } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 hp, 1000 rpm, 43 teeth Pd 8, 0.5 face, Y 0.4, cut, Sut 90k -> 8152 psi dynamic, SF 3.68", () => {
  const r = computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 43, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4, tooth_cut: "cut", is_idler: "no", sut_psi: 90000 });
  const D = 43 / 8, torque = 63025 * 4 / 1000, Wt = 2 * torque / D, V = Math.PI * D * 1000 / 12;
  assert.ok(near(r.pitch_diameter_in, D), "D = T/Pd");
  assert.ok(near(r.torque_inlb, torque), "torque = 63025 HP/rpm");
  assert.ok(near(r.wt_lb, Wt), "Wt = 2 torque / D");
  assert.ok(near(r.velocity_fpm, V), "V = pi D N / 12");
  assert.ok(near(r.kv, (1200 + V) / 1200), "cut teeth Kv base 1200");
  assert.ok(near(r.kv, 2.17264309118369));
  assert.ok(near(r.static_stress_psi, Wt * 8 / (0.5 * 0.4)), "Lewis static = Wt Pd / (F Y)");
  assert.equal(r.ki, 1, "not an idler");
  assert.ok(near(r.dynamic_stress_psi, r.static_stress_psi * r.kv * 1), "dynamic = static x Kv x Ki");
  assert.ok(near(r.dynamic_stress_psi, 8152.16109078933));
  assert.ok(near(r.allowable_psi, 90000 / 3), "allowable = Sut/3");
  assert.ok(near(r.safety_factor, r.allowable_psi / r.dynamic_stress_psi));
  assert.ok(near(r.safety_factor, 3.6800057881455897));
});

test("Cast teeth take the harsher 600 base, and an idler adds the 1.42 reversed-bending factor", () => {
  const r = computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 43, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4, tooth_cut: "cast", is_idler: "yes" });
  assert.equal(r.kv_base, 600, "cast base is 600, not 1200");
  assert.equal(r.ki, 1.42, "idler reversed-bending factor");
  const V = Math.PI * (43 / 8) * 1000 / 12;
  assert.ok(near(r.kv, (600 + V) / 600));
  assert.ok(near(r.dynamic_stress_psi, r.static_stress_psi * r.kv * 1.42));
});

test("Without an Sut no allowable/safety factor is produced (null, not a bogus number)", () => {
  const r = computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 43, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4 });
  assert.equal(r.allowable_psi, null);
  assert.equal(r.safety_factor, null);
});

test("Guards: fractional teeth, teeth under 6, bad cut/idler flags, non-positive hp", () => {
  assert.ok(computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 43.5, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4 }).error, "fractional teeth refused");
  assert.ok(computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 5, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4 }).error, "teeth < 6 refused");
  assert.ok(computeGearDynamicToothStress({ horsepower: 4, rpm: 1000, number_of_teeth: 43, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4, tooth_cut: "forged" }).error, "bad tooth_cut refused");
  assert.ok(computeGearDynamicToothStress({ horsepower: 0, rpm: 1000, number_of_teeth: 43, diametral_pitch_1_in: 8, face_width_in: 0.5, y_diametral_override: 0.4 }).error, "zero hp refused");
});

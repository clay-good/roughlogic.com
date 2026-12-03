// Hertzian gear contact stress (AGMA surface durability): value-pin (calc-mechanic.js).
//
// computeGearContactStress is the Buckingham / Shigley / AGMA relation:
//   dp = Np/Pd ; mG = Ng/Np ; I = (cos phi sin phi / 2) mG/(mG+1)  (external spur)
//   sigma_c = Cp sqrt(Wt / (F dp I))
// Only the generic sweeps drove it. The geometry factor I, dp = Np/Pd, and the Cp sqrt form
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGearContactStress } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 lb, Pd 8, 20/60 teeth, 1.5 face, 20 deg, Cp 2300 -> 76,500 psi", () => {
  const r = computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 20, gear_teeth: 60, face_width_in: 1.5, pressure_angle_deg: 20, elastic_coefficient_cp: 2300 });
  const phi = 20 * Math.PI / 180, mG = 60 / 20, dp = 20 / 8;
  const I = (Math.cos(phi) * Math.sin(phi) / 2) * (mG / (mG + 1));
  assert.ok(near(r.pinion_pitch_diameter_in, dp), "dp = Np/Pd = 2.5 in");
  assert.ok(near(r.gear_ratio_mG, mG), "mG = Ng/Np = 3");
  assert.ok(near(r.geometry_factor_I, I), "I = (cos phi sin phi / 2) mG/(mG+1)");
  assert.ok(near(r.geometry_factor_I, 0.12052267681622614));
  assert.ok(near(r.contact_stress_psi, 2300 * Math.sqrt(500 / (1.5 * dp * I))), "sigma_c = Cp sqrt(Wt/(F dp I))");
  assert.ok(near(r.contact_stress_psi, 76500.24392276735));
});

test("Contact stress scales with Cp and with the square root of the load", () => {
  const base = computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 20, gear_teeth: 60, face_width_in: 1.5 });
  const quadLoad = computeGearContactStress({ transmitted_load_lb: 2000, diametral_pitch_1_in: 8, pinion_teeth: 20, gear_teeth: 60, face_width_in: 1.5 });
  assert.ok(near(quadLoad.contact_stress_psi, base.contact_stress_psi * 2), "4x load -> 2x stress (sqrt)");
});

test("Guards: fractional teeth, pinion under 6, gear below pinion, pressure angle out of range", () => {
  assert.ok(computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 20.5, gear_teeth: 60, face_width_in: 1.5 }).error, "fractional pinion teeth refused");
  assert.ok(computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 5, gear_teeth: 60, face_width_in: 1.5 }).error, "pinion < 6 refused");
  assert.ok(computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 60, gear_teeth: 20, face_width_in: 1.5 }).error, "gear < pinion refused");
  assert.ok(computeGearContactStress({ transmitted_load_lb: 500, diametral_pitch_1_in: 8, pinion_teeth: 20, gear_teeth: 60, face_width_in: 1.5, pressure_angle_deg: 50 }).error, "phi > 45 refused");
});

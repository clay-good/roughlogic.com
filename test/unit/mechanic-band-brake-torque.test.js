// Band-brake / capstan torque: value-pin (calc-mechanic.js).
//
// computeBandBrakeTorque applies the Eytelwein belt-friction relation
// T1 = T2 * e^(mu*theta) (theta in radians): the tight-side tension grows
// exponentially with friction and wrap, and the braking torque is (T1 - T2)*r.
// With the band width it also gives the peak lining pressure T1/(b*r) and, with
// the thickness, the band stress T1/(b*t). Only the generic bounds sweeps drove
// it; no test pinned the mechanics. Values are derived here from the capstan
// equation, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBandBrakeTorque } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ratio = (mu, wrapDeg) => Math.exp(mu * ((wrapDeg * Math.PI) / 180));

test("Capstan: the tension ratio is e^(mu*theta) with theta in radians", () => {
  const r = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6 });
  assert.ok(near(r.tension_ratio, ratio(0.3, 270)), "e^(mu*theta)");
  // A 270-deg wrap at mu 0.3 multiplies the pull by ~4.1 (the documented value).
  assert.ok(Math.abs(r.tension_ratio - 4.11) < 0.01, `~4.1x, got ${r.tension_ratio}`);
  assert.ok(near(r.tight_tension_lbf, 50 * ratio(0.3, 270)), "T1 = T2 * ratio");
});

test("Capstan: the ratio climbs exponentially with wrap (a full turn is ~6.6x)", () => {
  const full = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 360, friction_coefficient: 0.3, drum_radius_in: 6 });
  assert.ok(Math.abs(full.tension_ratio - 6.586) < 0.01, "360 deg at mu 0.3 ~ 6.6x");
  // Doubling the wrap squares the ratio (e^(mu*2theta) = (e^(mu*theta))^2).
  const one = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 180, friction_coefficient: 0.3, drum_radius_in: 6 });
  const two = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 360, friction_coefficient: 0.3, drum_radius_in: 6 });
  assert.ok(near(two.tension_ratio, one.tension_ratio * one.tension_ratio), "double wrap -> ratio squared");
});

test("Brake torque is (T1 - T2) * r, and converts in-lbf -> ft-lbf by 12", () => {
  const r = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6 });
  assert.ok(near(r.brake_torque_in_lbf, (r.tight_tension_lbf - 50) * 6), "(T1 - T2) * r");
  assert.ok(near(r.brake_torque_ft_lbf, r.brake_torque_in_lbf / 12), "in-lbf / 12");
});

test("With the band width: peak lining pressure p = T1/(b*r); with thickness: stress T1/(b*t)", () => {
  const r = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6, band_width_in: 2, band_thickness_in: 0.05 });
  assert.ok(near(r.max_lining_pressure_psi, r.tight_tension_lbf / (2 * 6)), "p_max = T1/(b r)");
  assert.ok(near(r.band_stress_psi, r.tight_tension_lbf / (2 * 0.05)), "stress = T1/(b t)");
  // Without the geometry those outputs are zero (not computed).
  const bare = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6 });
  assert.equal(bare.max_lining_pressure_psi, 0, "no width -> no pressure");
  assert.equal(bare.band_stress_psi, 0, "no thickness -> no stress");
});

test("Frictionless band grips nothing: ratio 1, zero torque", () => {
  const r = computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0, drum_radius_in: 6 });
  assert.ok(near(r.tension_ratio, 1), "mu 0 -> ratio 1");
  assert.equal(r.brake_torque_in_lbf, 0, "no friction -> no torque");
});

test("Invalid inputs are refused", () => {
  assert.ok(computeBandBrakeTorque({ slack_tension_lbf: 0, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6 }).error, "T2");
  assert.ok(computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 0, friction_coefficient: 0.3, drum_radius_in: 6 }).error, "wrap");
  assert.ok(computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: -0.1, drum_radius_in: 6 }).error, "mu");
  assert.ok(computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 0 }).error, "radius");
  assert.ok(computeBandBrakeTorque({ slack_tension_lbf: 50, wrap_angle_deg: 270, friction_coefficient: 0.3, drum_radius_in: 6, band_thickness_in: 0.05 }).error, "thickness without width");
});

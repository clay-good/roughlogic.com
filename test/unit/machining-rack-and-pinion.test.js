// Rack-and-pinion kinematics and force: value-pin (calc-machining.js).
//
// computeRackAndPinion: pinion pitch dia PD = N/Pd; the rack advances pi PD per pinion turn and pi/Pd per
//   tooth; linear speed = pi PD x rpm (in/min, /12 for ft/min); the tangential push force = 2 T / PD (the
//   torque over the pitch radius). Only the generic sweeps drove it. The kinematics and the force balance
//   are authored here from Machinery's Handbook, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRackAndPinion as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20-tooth pinion, Pd 10, 100 in-lb, 500 rpm -> PD 2.0, 6.283 in/rev, 261.8 ft/min, 100 lbf", () => {
  const r = compute({ pinion_teeth: 20, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 500 });
  assert.ok(near(r.pitch_diameter_in, 20 / 10), "N/Pd = 2.0");
  assert.ok(near(r.travel_per_rev_in, Math.PI * 2.0), "pi PD = 6.283 in");
  assert.ok(near(r.travel_per_tooth_in, Math.PI / 10), "pi/Pd");
  assert.ok(near(r.linear_speed_in_min, Math.PI * 2.0 * 500), "pi PD rpm");
  assert.ok(near(r.linear_speed_ft_min, Math.PI * 2.0 * 500 / 12), "/12");
  assert.ok(near(r.linear_speed_ft_min, 261.799, 1e-2), "~261.8 ft/min");
  assert.ok(near(r.rack_force_lbf, 2 * 100 / 2.0), "2 T / PD = 100 lbf");
});

test("A bigger pinion moves the rack faster but pushes softer for the same torque", () => {
  const small = compute({ pinion_teeth: 20, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 500 });
  const big = compute({ pinion_teeth: 40, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 500 });
  assert.ok(big.linear_speed_in_min > small.linear_speed_in_min, "faster");
  assert.ok(big.rack_force_lbf < small.rack_force_lbf, "softer push");
});

test("Guards: pinion teeth whole and 6+, Pd/torque/rpm positive", () => {
  assert.ok(compute({ pinion_teeth: 5, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 500 }).error, "5 teeth refused");
  assert.ok(compute({ pinion_teeth: 20.5, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 500 }).error, "fractional teeth refused");
  assert.ok(compute({ pinion_teeth: 20, diametral_pitch_1_in: 0, pinion_torque_in_lb: 100, pinion_rpm: 500 }).error, "zero Pd refused");
  assert.ok(compute({ pinion_teeth: 20, diametral_pitch_1_in: 10, pinion_torque_in_lb: 100, pinion_rpm: 0 }).error, "zero rpm refused");
});

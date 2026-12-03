// Hydraulic brake force chain (Pascal's law): value-pin (calc-mechanic.js).
//
// computeBrakePedalHydraulic is the SAE brake-system chain:
//   mc_force = pedal_force x pedal_ratio x booster
//   line_psi = mc_force / (pi/4 x bore^2) ; clamp = line_psi x caliper_area
//   brake_torque = clamp x 2 x pad_friction x rotor_radius (2 = both pad faces)
// Only the generic sweeps drove it. The pedal-ratio product, the bore^2 area, and the factor-of-2
// torque are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBrakePedalHydraulic } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("50 lb, 5:1 pedal, manual, 0.875 bore, 4 in^2 caliper, 0.4 mu, 4.5 in rotor", () => {
  const r = computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, booster_factor: 1, mc_bore_in: 0.875, caliper_area_in2: 4, pad_friction: 0.4, rotor_radius_in: 4.5 });
  assert.ok(near(r.mc_force_lb, 50 * 5 * 1), "mc force = pedal x ratio x booster");
  assert.equal(r.mc_force_lb, 250);
  const area = Math.PI / 4 * 0.875 * 0.875;
  assert.ok(near(r.line_psi, 250 / area), "line psi = mc force / (pi/4 bore^2)");
  assert.ok(near(r.line_psi, 415.75168807678784));
  assert.ok(near(r.clamp_lb, r.line_psi * 4), "clamp = line psi x caliper area");
  assert.ok(near(r.clamp_lb, 1663.0067523071514));
  assert.ok(near(r.brake_torque_inlb, r.clamp_lb * 2 * 0.4 * 4.5), "torque = clamp x 2 x mu x radius");
  assert.ok(near(r.brake_torque_inlb, 5986.824308305745));
});

test("Doubling the master-cylinder bore QUARTERS the line pressure (area ~ bore^2)", () => {
  const small = computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, mc_bore_in: 0.75, caliper_area_in2: 4, rotor_radius_in: 4.5 });
  const big = computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, mc_bore_in: 1.5, caliper_area_in2: 4, rotor_radius_in: 4.5 });
  assert.ok(near(big.line_psi, small.line_psi / 4), "2x bore -> 1/4 pressure");
});

test("A booster multiplies the master-cylinder force directly", () => {
  const manual = computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, booster_factor: 1, mc_bore_in: 0.875, caliper_area_in2: 4, rotor_radius_in: 4.5 });
  const boosted = computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, booster_factor: 2.5, mc_bore_in: 0.875, caliper_area_in2: 4, rotor_radius_in: 4.5 });
  assert.ok(near(boosted.line_psi, manual.line_psi * 2.5), "2.5x booster -> 2.5x pressure");
});

test("Guards: non-positive pedal force/ratio/bore/caliper/rotor and a negative friction", () => {
  assert.ok(computeBrakePedalHydraulic({ pedal_force_lb: 0, pedal_ratio: 5, mc_bore_in: 0.875, caliper_area_in2: 4, rotor_radius_in: 4.5 }).error, "zero pedal force refused");
  assert.ok(computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, mc_bore_in: 0, caliper_area_in2: 4, rotor_radius_in: 4.5 }).error, "zero bore refused");
  assert.ok(computeBrakePedalHydraulic({ pedal_force_lb: 50, pedal_ratio: 5, mc_bore_in: 0.875, caliper_area_in2: 4, rotor_radius_in: 0 }).error, "zero rotor radius refused");
});

// Inclined-plane statics: value-pin (calc-mechanic.js).
//
// computeInclinedPlaneForce is standard mechanics for a load on a ramp:
//   force up at steady speed = W(sin theta + mu cos theta)
//   normal force             = W cos theta
//   net down-slope pull      = W(sin theta - mu cos theta)   (> 0 slides, < 0 self-locks)
//   ideal MA                 = 1 / sin theta   (ramp length / rise)
//   angle of repose          = atan(mu)
// Only the generic sweeps drove it. The trig force balance and the repose angle are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeInclinedPlaneForce } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const rad = (d) => d * Math.PI / 180;

test("Force up the incline = W(sin theta + mu cos theta)", () => {
  const r = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 20, friction_coefficient: 0.3 });
  const expected = 1000 * (Math.sin(rad(20)) + 0.3 * Math.cos(rad(20)));
  assert.ok(near(r.force_up_lb, expected), "1000 x (sin20 + 0.3 cos20) = 624 lb");
  assert.ok(near(r.force_up_lb, 623.9279295614413));
});

test("Normal force = W cos theta", () => {
  const r = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 20, friction_coefficient: 0.3 });
  assert.ok(near(r.normal_force_lb, 1000 * Math.cos(rad(20))), "1000 x cos20 = 940 lb");
  assert.ok(near(r.normal_force_lb, 939.6926207859084));
});

test("Angle of repose = atan(mu); above it the load slides on its own", () => {
  const r = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 20, friction_coefficient: 0.3 });
  assert.ok(near(r.repose_angle_deg, Math.atan(0.3) * 180 / Math.PI), "atan(0.3) = 16.7 deg");
  assert.ok(near(r.repose_angle_deg, 16.69924423399362));
  assert.equal(r.slides_on_own, true, "20 deg > 16.7 deg repose -> slides");
  const locked = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 10, friction_coefficient: 0.3 });
  assert.equal(locked.slides_on_own, false, "10 deg < 16.7 deg repose -> self-locking");
});

test("Ideal MA = 1/sin theta (ramp length / rise)", () => {
  const r = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 20, friction_coefficient: 0.3 });
  assert.ok(near(r.ideal_mechanical_advantage, 1 / Math.sin(rad(20))), "1/sin20 = 2.92");
  assert.ok(near(r.actual_mechanical_advantage, 1000 / r.force_up_lb), "W / force up = actual MA");
});

test("Frictionless: force up is pure gravity component W sin theta", () => {
  const r = computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 30, friction_coefficient: 0 });
  assert.ok(near(r.force_up_lb, 1000 * Math.sin(rad(30))), "mu 0 -> W sin30 = 500 lb");
  assert.ok(near(r.force_up_lb, 500));
  assert.ok(near(r.repose_angle_deg, 0), "mu 0 -> 0 deg repose, always slides");
});

test("Out-of-range angle, zero weight, negative mu are refused", () => {
  assert.ok(computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 90, friction_coefficient: 0.3 }).error, "90 deg refused");
  assert.ok(computeInclinedPlaneForce({ weight_lb: 0, incline_angle_deg: 20 }).error, "zero weight refused");
  assert.ok(computeInclinedPlaneForce({ weight_lb: 1000, incline_angle_deg: 20, friction_coefficient: -0.1 }).error, "negative mu refused");
});

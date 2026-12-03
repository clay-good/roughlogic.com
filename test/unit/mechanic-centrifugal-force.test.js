// Centrifugal (centripetal) force: value-pin (calc-mechanic.js).
//
// computeCentrifugalForce is the dynamics identity F = (W/g) x omega^2 x r, with
//   omega = 2 pi N / 60 (rad/s), g = 32.174 ft/s^2, r the radius in feet (input in inches).
//   acceleration in g = omega^2 r / g ; rim speed = omega x r.
// The force climbs with the SQUARE of rpm. Only the generic sweeps drove it. The
// omega conversion, g, the in->ft radius, and the square law are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCentrifugalForce } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.174;

test("F = (W/g) x omega^2 x r with omega = 2 pi N/60 and r in feet", () => {
  const r = computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 1800 });
  const omega = 2 * Math.PI * 1800 / 60;
  const rft = 6 / 12;
  assert.ok(near(r.angular_velocity_rad_s, omega), "omega = 2 pi 1800 / 60 = 188.5 rad/s");
  assert.ok(near(r.centrifugal_force_lbf, (2 / G) * omega * omega * rft), "(2/32.174) x 188.5^2 x 0.5 = 1,104 lbf");
  assert.ok(near(r.centrifugal_force_lbf, 1104.3257239983118));
});

test("Acceleration in g = omega^2 r / g; rim speed = omega x r", () => {
  const r = computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 1800 });
  const omega = 2 * Math.PI * 1800 / 60;
  const rft = 6 / 12;
  assert.ok(near(r.acceleration_g, omega * omega * rft / G), "omega^2 r / g = 552 g");
  assert.ok(near(r.rim_speed_fps, omega * rft), "omega x r = 94.2 ft/s");
  assert.ok(near(r.rim_speed_fpm, omega * rft * 60), "rim ft/min = rim ft/s x 60");
});

test("Force grows with the SQUARE of rpm: double the rpm, quadruple the force", () => {
  const base = computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 1800 });
  const dbl = computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 3600 });
  assert.ok(near(dbl.centrifugal_force_lbf, 4 * base.centrifugal_force_lbf), "2x rpm -> 4x force");
});

test("Force is linear in weight and in radius", () => {
  const base = computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 1800 });
  const dblW = computeCentrifugalForce({ weight_lb: 4, radius_in: 6, speed_rpm: 1800 });
  assert.ok(near(dblW.centrifugal_force_lbf, 2 * base.centrifugal_force_lbf), "2x weight -> 2x force");
  const dblR = computeCentrifugalForce({ weight_lb: 2, radius_in: 12, speed_rpm: 1800 });
  assert.ok(near(dblR.centrifugal_force_lbf, 2 * base.centrifugal_force_lbf), "2x radius -> 2x force");
});

test("Non-positive weight, radius, and rpm are refused", () => {
  assert.ok(computeCentrifugalForce({ weight_lb: 0, radius_in: 6, speed_rpm: 1800 }).error, "zero weight refused");
  assert.ok(computeCentrifugalForce({ weight_lb: 2, radius_in: 0, speed_rpm: 1800 }).error, "zero radius refused");
  assert.ok(computeCentrifugalForce({ weight_lb: 2, radius_in: 6, speed_rpm: 0 }).error, "zero rpm refused");
});

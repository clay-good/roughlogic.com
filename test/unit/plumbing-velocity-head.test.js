// Velocity head and dynamic pressure: value-pin (calc-plumbing.js).
//
// computeVelocityHead: velocity head h = V^2 / (2 g) ft (g = 32.2); dynamic pressure q = 0.5 rho V^2
//   psf (rho = 1.94 slug/ft^3 for water), q_psi = q_psf / 144. Only the generic sweeps drove it. The
//   V^2/2g head and the 0.5 rho V^2 dynamic pressure are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVelocityHead } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft/s in water -> 1.55 ft head, 97 psf, 0.674 psi", () => {
  const r = computeVelocityHead({ V_fps: 10, rho: 1.94 });
  assert.ok(near(r.h_v_ft, 100 / (2 * 32.2)), "h = V^2 / (2 g)");
  assert.ok(near(r.q_psf, 0.5 * 1.94 * 100), "q = 0.5 rho V^2");
  assert.ok(near(r.q_psi, (0.5 * 1.94 * 100) / 144), "psf -> psi");
  assert.ok(r.h_v_ft > 1.55 && r.h_v_ft < 1.56, "~1.55 ft");
});

test("Head rises with the square of velocity", () => {
  const a = computeVelocityHead({ V_fps: 10 });
  const b = computeVelocityHead({ V_fps: 20 });
  assert.ok(near(b.h_v_ft, a.h_v_ft * 4), "double velocity, quadruple head");
});

test("Guards: non-positive velocity, negative density", () => {
  assert.ok(computeVelocityHead({ V_fps: 0 }).error, "zero velocity refused");
  assert.ok(computeVelocityHead({ V_fps: 10, rho: -1 }).error, "negative density refused");
});

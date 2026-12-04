// Spiral (clothoid) transition curve (AASHTO): value-pin (calc-civil.js).
//
// computeSpiralCurve: spiral angle theta_s = Ls/(2R); throw p = Ls^2/(24R); k = Ls/2 - Ls^3/(240 R^2);
//   Ts = (R+p) tan(delta/2) + k; Es = (R+p)/cos(delta/2) - R; circular central = delta - 2 theta_s;
//   total length = 2 Ls + R (delta - 2 theta_s). Only the generic sweeps drove it. The series forms are
//   authored here from AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSpiralCurve as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R 1000, Ls 250, delta 20 deg -> theta_s 7.16, p 2.60, Ts 301.7, Es 18.07, 5.68 deg arc, 599 ft", () => {
  const r = compute({ radius_ft: 1000, spiral_length_ft: 250, delta_deg: 20 });
  const ts = 250 / (2 * 1000), dRad = 20 * Math.PI / 180, p = 250 * 250 / (24 * 1000), k = 250 / 2 - 250 ** 3 / (240 * 1000 ** 2), half = dRad / 2;
  assert.ok(near(r.theta_s_deg, ts * 180 / Math.PI), "theta_s = Ls/(2R) = 7.16 deg");
  assert.ok(near(r.throw_p_ft, p), "p = Ls^2/(24R) = 2.60 ft");
  assert.ok(near(r.k_ft, k), "k = Ls/2 - Ls^3/(240 R^2)");
  assert.ok(near(r.total_tangent_ft, (1000 + p) * Math.tan(half) + k), "Ts = 301.7 ft");
  assert.ok(near(r.external_ft, (1000 + p) / Math.cos(half) - 1000), "Es = 18.07 ft");
  assert.ok(near(r.circular_central_deg, (dRad - 2 * ts) * 180 / Math.PI), "delta - 2 theta_s = 5.68 deg");
  assert.ok(near(r.sc_deflection_deg, (ts * 180 / Math.PI) / 3), "SC deflection ~ theta_s/3");
  assert.ok(near(r.total_length_ft, 2 * 250 + 1000 * (dRad - 2 * ts)), "599 ft total");
});

test("Guards: two spirals consuming more than the total deflection, non-positive inputs", () => {
  assert.ok(compute({ radius_ft: 500, spiral_length_ft: 400, delta_deg: 20 }).error, "2 theta_s > delta refused");
  assert.ok(compute({ radius_ft: 0, spiral_length_ft: 250, delta_deg: 20 }).error, "zero R refused");
  assert.ok(compute({ radius_ft: 1000, spiral_length_ft: 250, delta_deg: 200 }).error, "delta >= 180 refused");
});

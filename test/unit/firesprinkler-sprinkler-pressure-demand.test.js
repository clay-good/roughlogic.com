// Sprinkler pressure demand (Hazen-Williams): value-pin (calc-firesprinkler.js).
//
// computeSprinklerPressureDemand: start pressure = (q_head/K)^2; friction per ft = 4.52 q^1.85 /
//   (C^1.85 d^4.87); elevation = 0.433 x ft; demand = start + friction + elevation. Authored from the
//   K-factor and Hazen-Williams relations, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprinklerPressureDemand as compute } from "../../calc-firesprinkler.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("K-5.6 head at 25 gpm, 100 gpm total through 1.049 in / C120 / 50 ft, 10 ft up", () => {
  const r = compute({ q_head_gpm: 25, k_factor: 5.6, q_total_gpm: 100, pipe_id_in: 1.049, c_factor: 120, equiv_length_ft: 50, elevation_ft: 10 });
  assert.ok(near(r.start_pressure_psi, Math.pow(25 / 5.6, 2)), "(Q/K)^2 = 19.93 psi");
  const fpf = 4.52 * Math.pow(100, 1.85) / (Math.pow(120, 1.85) * Math.pow(1.049, 4.87));
  assert.ok(near(r.friction_per_ft_psi, fpf), "Hazen-Williams per ft");
  assert.ok(near(r.friction_psi, fpf * 50), "x 50 ft");
  assert.ok(near(r.elevation_psi, 0.433 * 10), "4.33 psi head");
  assert.ok(near(r.demand_psi, Math.pow(25 / 5.6, 2) + fpf * 50 + 0.433 * 10), "sum = 152.0 psi");
});

test("Guards: nonpositive head flow, nonpositive K", () => {
  assert.ok(compute({ q_head_gpm: 0, k_factor: 5.6, q_total_gpm: 100, pipe_id_in: 1.049, c_factor: 120 }).error, "head flow > 0");
  assert.ok(compute({ q_head_gpm: 25, k_factor: 0, q_total_gpm: 100, pipe_id_in: 1.049, c_factor: 120 }).error, "K > 0");
});

// Soil permeability from a permeameter test: value-pin (calc-soilproperties.js).
//
// computeSoilPermeability: Darcy's law solved for k. Constant-head (ASTM D2434)
//   k = Q L / (A h t); falling-head (ASTM D5084) k = (a L)/(A t) ln(h1/h2).
//   1 cm/s = 2834.6456 ft/day. Authored from the two standard test equations, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSoilPermeability as compute } from "../../calc-soilproperties.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("constant-head: Q 100 cm3, L 10 cm, A 30 cm2, h 50 cm, t 60 s", () => {
  const r = compute({ method: "constant-head", q_cm3: 100, l_cm: 10, a_sample_cm2: 30, head_cm: 50, t_s: 60 });
  const k = (100 * 10) / (30 * 50 * 60);
  assert.ok(near(r.k_cm_s, k), "k = Q L/(A h t) ~ 0.01111 cm/s");
  assert.ok(near(r.k_ft_day, k * 2834.6456), "~ 31.5 ft/day");
});

test("falling-head: a 1, L 10, A 30, t 120 s, h1 100 -> h2 50", () => {
  const r = compute({ method: "falling-head", a_pipe_cm2: 1, l_cm: 10, a_sample_cm2: 30, t_s: 120, h1_cm: 100, h2_cm: 50 });
  const k = (1 * 10) / (30 * 120) * Math.log(100 / 50);
  assert.ok(near(r.k_cm_s, k), "k = (a L/(A t)) ln(h1/h2) ~ 0.001925 cm/s");
});

test("a head that does not fall is rejected in the falling-head test", () => {
  const r = compute({ method: "falling-head", a_pipe_cm2: 1, l_cm: 10, a_sample_cm2: 30, t_s: 120, h1_cm: 50, h2_cm: 50 });
  assert.ok(r.error, "h1 must exceed h2");
});

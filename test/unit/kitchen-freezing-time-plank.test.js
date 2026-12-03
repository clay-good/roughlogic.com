// Plank freezing time: value-pin (calc-kitchen.js).
//
// computeFreezingTimePlank: Plank's equation t = (rho L / (Tf - Ta)) x (P a / h + R a^2 / k), with the
//   shape constants slab P=1/2 R=1/8, cylinder P=1/4 R=1/16, sphere P=1/6 R=1/24; the surface term vs
//   the internal term says which resistance controls. Only the generic sweeps drove it. The driving
//   term and both resistance terms are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFreezingTimePlank } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Slab a=0.5 ft, rho 60, L 120, 28 F -> -10 F, h 2, k 0.8", () => {
  const r = computeFreezingTimePlank({ a_ft: 0.5, shape: "slab", density_pcf: 60, latent_heat_btu_lb: 120, freezing_point_f: 28, medium_temp_f: -10, h_coeff: 2, k_frozen: 0.8 });
  const driving = 60 * 120 / (28 - (-10));
  const surface = (1 / 2) * 0.5 / 2;
  const internal = (1 / 8) * 0.5 * 0.5 / 0.8;
  assert.ok(near(r.driving_term, driving), "rho L / (Tf - Ta)");
  assert.ok(near(r.surface_term, surface), "P a / h");
  assert.ok(near(r.internal_term, internal), "R a^2 / k");
  assert.ok(near(r.freezing_time_hr, driving * (surface + internal)), "Plank's equation");
  assert.equal(r.controlling, "surface (airflow-limited)", "surface term is larger here");
});

test("A thicker slab makes the internal term dominate", () => {
  const r = computeFreezingTimePlank({ a_ft: 2, shape: "slab", density_pcf: 60, latent_heat_btu_lb: 120, freezing_point_f: 28, medium_temp_f: -10, h_coeff: 2, k_frozen: 0.8 });
  assert.ok(r.internal_term > r.surface_term, "thickness-limited");
  assert.equal(r.controlling, "internal (thickness-limited)");
});

test("Guards: medium warmer than freezing point, unknown shape, non-positive inputs", () => {
  assert.ok(computeFreezingTimePlank({ a_ft: 0.5, shape: "slab", density_pcf: 60, latent_heat_btu_lb: 120, freezing_point_f: 28, medium_temp_f: 30, h_coeff: 2, k_frozen: 0.8 }).error, "warm medium refused");
  assert.ok(computeFreezingTimePlank({ a_ft: 0.5, shape: "pyramid", density_pcf: 60, latent_heat_btu_lb: 120, freezing_point_f: 28, medium_temp_f: -10, h_coeff: 2, k_frozen: 0.8 }).error, "unknown shape refused");
  assert.ok(computeFreezingTimePlank({ a_ft: 0, shape: "slab", density_pcf: 60, latent_heat_btu_lb: 120, freezing_point_f: 28, medium_temp_f: -10, h_coeff: 2, k_frozen: 0.8 }).error, "zero dimension refused");
});

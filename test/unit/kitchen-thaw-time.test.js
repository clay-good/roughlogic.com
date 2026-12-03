// Thawing time (Plank's equation, reversed): value-pin (calc-kitchen.js).
//
// computeThawTime: t = (rho L / (Ta - Tf)) x (P a / h + R a^2 / k_unfrozen), with the same shape
//   constants as freezing (sphere P=1/6 R=1/24); thaw days = hr / 24; internal vs surface term says
//   which controls. Only the generic sweeps drove it. The driving term and both resistance terms are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThawTime } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Sphere a=0.5 ft, rho 60, L 120, 28 F thaw in a 38 F cooler, h 2, k 0.3", () => {
  const r = computeThawTime({ a_ft: 0.5, shape: "sphere", density_pcf: 60, latent_heat_btu_lb: 120, thaw_point_f: 28, cooler_temp_f: 38, h_coeff: 2, k_unfrozen: 0.3 });
  const driving = 60 * 120 / (38 - 28);
  const surface = (1 / 6) * 0.5 / 2;
  const internal = (1 / 24) * 0.5 * 0.5 / 0.3;
  assert.ok(near(r.driving_term, driving), "rho L / (Ta - Tf)");
  assert.ok(near(r.surface_term, surface), "P a / h");
  assert.ok(near(r.internal_term, internal), "R a^2 / k");
  assert.ok(near(r.thaw_time_hr, driving * (surface + internal)), "Plank reversed");
  assert.ok(near(r.thaw_time_days, driving * (surface + internal) / 24), "hr / 24");
});

test("A big block makes the internal term control", () => {
  const r = computeThawTime({ a_ft: 3, shape: "sphere", density_pcf: 60, latent_heat_btu_lb: 120, thaw_point_f: 28, cooler_temp_f: 38, h_coeff: 2, k_unfrozen: 0.3 });
  assert.ok(r.internal_term > r.surface_term, "thickness-limited");
  assert.equal(r.controlling, "internal (thickness-limited)");
});

test("Guards: cooler not warmer than thaw point, unknown shape, non-positive inputs", () => {
  assert.ok(computeThawTime({ a_ft: 0.5, shape: "sphere", density_pcf: 60, latent_heat_btu_lb: 120, thaw_point_f: 28, cooler_temp_f: 20, h_coeff: 2, k_unfrozen: 0.3 }).error, "cold cooler refused");
  assert.ok(computeThawTime({ a_ft: 0.5, shape: "cone", density_pcf: 60, latent_heat_btu_lb: 120, thaw_point_f: 28, cooler_temp_f: 38, h_coeff: 2, k_unfrozen: 0.3 }).error, "unknown shape refused");
  assert.ok(computeThawTime({ a_ft: 0, shape: "sphere", density_pcf: 60, latent_heat_btu_lb: 120, thaw_point_f: 28, cooler_temp_f: 38, h_coeff: 2, k_unfrozen: 0.3 }).error, "zero dimension refused");
});

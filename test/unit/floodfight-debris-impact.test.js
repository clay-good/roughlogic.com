// Flood debris impact: value-pin (calc-floodfight.js).
//
// computeFloodDebrisImpact: FEMA P-55 Eq 8.9 F = W x V x Cd x Cb x Cstr. Eq 8.9 velocity =
//   0.5 sqrt(g ds); depth coefficient (Zone A) = clamp(0.25(ds - 1), 0, 1); blockage none = 1.0;
//   structure rc_wall = 0.8. Authored from FEMA P-55, not the code (g = 32.2 ft/s^2). Only the
//   generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloodDebrisImpact as compute } from "../../calc-floodfight.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const G = 32.2;

test("1000 lb debris, Zone A, 4 ft depth, Eq 8.9 velocity, no screening, RC wall", () => {
  const r = compute({ debris_weight_lb: 1000, zone: "a", depth_ft: 4, velocity_basis: "eq89", screening: "none", structure: "rc_wall" });
  assert.ok(near(r.velocity_eq89_fps, 0.5 * Math.sqrt(G * 4)), "0.5 sqrt(g ds) ~ 5.675 fps");
  assert.ok(near(r.depth_coefficient, 0.25 * (4 - 1)), "0.25(ds-1) = 0.75");
  assert.equal(r.blockage_coefficient, 1.0, "no upstream screening");
  assert.equal(r.structure_coefficient_s_per_ft, 0.8, "RC wall stops debris fastest");
  assert.ok(near(r.impact_force_lb, 1000 * (0.5 * Math.sqrt(G * 4)) * 0.75 * 1.0 * 0.8), "~3405 lb");
});

test("a stiff RC wall takes 4x the force of a flexible timber pile", () => {
  const wall = compute({ debris_weight_lb: 1000, zone: "a", depth_ft: 4, velocity_basis: "eq89", screening: "none", structure: "rc_wall" });
  const timber = compute({ debris_weight_lb: 1000, zone: "a", depth_ft: 4, velocity_basis: "eq89", screening: "none", structure: "timber_masonry" });
  assert.ok(near(wall.impact_force_lb / timber.impact_force_lb, 0.8 / 0.2), "Cstr ratio 0.8/0.2 = 4");
});

// Flood lateral load: value-pin (calc-floodfight.js).
//
// computeFloodLateralLoad: hydrostatic per ft = 0.5 gamma ds^2, acting ds/3 up; velocity bounds
//   (FEMA P-55 Eq 8.2) lower = ds/1 s, upper = sqrt(g ds); hydrodynamic drag = 0.5 Cd rho V^2 A
//   (square pile Cd 2.0). Authored from FEMA P-55, not the code (g = 32.2 ft/s^2, rho_fresh =
//   1.94 slug/ft3). Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloodLateralLoad as compute } from "../../calc-floodfight.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const G = 32.2, RHO = 1.94;

test("4 ft fresh water on a 1 ft square pile, lower-bound velocity", () => {
  const r = compute({ depth_ft: 4, width_ft: 1, water: "fresh", velocity_basis: "lower", obstruction: "square_pile" });
  assert.ok(near(r.hydrostatic_lb_per_ft, 0.5 * 62.4 * 4 * 4), "0.5 gamma ds^2 = 499.2 lb/ft");
  assert.ok(near(r.hydrostatic_height_ft, 4 / 3), "acts a third of the way up");
  assert.ok(near(r.velocity_lower_fps, 4 / 1), "ds/1 s = 4 fps");
  assert.ok(near(r.velocity_upper_fps, Math.sqrt(G * 4)), "sqrt(g ds) ~ 11.35 fps");
  assert.equal(r.drag_coefficient, 2.0, "square pile Cd");
  assert.ok(near(r.hydrodynamic_lb, 0.5 * 2.0 * RHO * 4 * 4 * (1 * 4)), "0.5 Cd rho V^2 A = 124.16 lb");
});

test("the upper velocity bound drives far more drag than the lower", () => {
  const r = compute({ depth_ft: 4, width_ft: 1, water: "fresh", velocity_basis: "upper", obstruction: "square_pile" });
  assert.ok(r.hydrodynamic_lb > r.hydrodynamic_lower_lb, "drag grows with V^2");
});

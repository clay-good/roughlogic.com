// Aerodynamic drag force: value-pin (calc-mechanic.js).
//
// computeAerodynamicDragForce applies the drag equation F = 1/2 * rho * V^2 * Cd
// * A for a bluff body, with the mass density rho = (weight density)/g
// (g = 32.174 ft/s^2), V converted from mph to ft/s, and the drag power P = F*V.
// Only the generic bounds sweeps drove it; no test pinned the physics. Values are
// re-derived here from the drag equation and the unit conversions, not read from
// the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAerodynamicDragForce } from "../../calc-mechanic.js";

const G = 32.174; // ft/s^2
const MPH_TO_FPS = 22 / 15; // 5280/3600
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Independent re-derivation from first principles.
const derive = (mph, A, Cd, rhoW) => {
  const V = mph * MPH_TO_FPS;
  const q = 0.5 * (rhoW / G) * V * V;
  const F = q * Cd * A;
  const P_hp = (F * V) / 550;
  return { V, q, F, P_hp, P_kw: P_hp * 0.745699872 };
};

test("Drag: speed converts mph -> ft/s by 22/15, and q = 1/2 * (rho/g) * V^2", () => {
  const r = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30 });
  const d = derive(70, 24, 0.30, 0.0765);
  assert.ok(near(r.speed_fps, d.V), "70 mph -> 102.667 ft/s");
  assert.ok(near(r.dynamic_pressure_psf, d.q), "dynamic pressure");
});

test("Drag: F = 1/2 * rho * V^2 * Cd * A", () => {
  const r = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30, air_density_lb_ft3: 0.0765 });
  assert.ok(near(r.drag_force_lbf, derive(70, 24, 0.30, 0.0765).F), "drag force");
  // Linear in both Cd and A: doubling either doubles the force.
  const r2 = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 48, drag_coefficient: 0.30 });
  assert.ok(near(r2.drag_force_lbf, 2 * r.drag_force_lbf), "force linear in area");
});

test("Drag: power P = F*V, with hp = /550 and kW = hp*0.7457", () => {
  const r = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30 });
  const d = derive(70, 24, 0.30, 0.0765);
  assert.ok(near(r.drag_power_hp, d.P_hp), "hp");
  assert.ok(near(r.drag_power_kw, d.P_kw), "kW");
  assert.ok(near(r.drag_power_hp, (r.drag_force_lbf * r.speed_fps) / 550), "P = F*V / 550");
});

test("Drag: force grows with V^2 and power with V^3", () => {
  const a = computeAerodynamicDragForce({ speed_mph: 35, frontal_area_ft2: 24, drag_coefficient: 0.30 });
  const b = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30 });
  assert.ok(near(b.drag_force_lbf, 4 * a.drag_force_lbf), "double speed -> 4x force");
  assert.ok(near(b.drag_power_hp, 8 * a.drag_power_hp), "double speed -> 8x power");
});

test("Drag: denser air (higher weight density) gives proportionally more force", () => {
  const sea = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30, air_density_lb_ft3: 0.0765 });
  const alt = computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.30, air_density_lb_ft3: 0.0600 });
  assert.ok(near(alt.drag_force_lbf, sea.drag_force_lbf * (0.0600 / 0.0765)), "force linear in rho");
});

test("Drag: invalid inputs are refused", () => {
  assert.ok(computeAerodynamicDragForce({ speed_mph: 0, frontal_area_ft2: 24, drag_coefficient: 0.3 }).error, "speed");
  assert.ok(computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 0, drag_coefficient: 0.3 }).error, "area");
  assert.ok(computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0 }).error, "Cd");
  assert.ok(computeAerodynamicDragForce({ speed_mph: 70, frontal_area_ft2: 24, drag_coefficient: 0.3, air_density_lb_ft3: 0 }).error, "rho");
});

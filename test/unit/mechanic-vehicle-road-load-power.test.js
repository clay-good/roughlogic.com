// Steady-speed vehicle road load (SAE J2263/J1263): value-pin (calc-mechanic.js).
//
// computeVehicleRoadLoadPower sums three tractive forces and the power to hold speed:
//   F_aero = 1/2 (rho/g) V_fps^2 Cd A  (authored here from the standard, not the sibling tile)
//   F_roll = Crr x W ; F_grade = W x sin(atan(grade%/100)) ; F_total = aero + roll + grade
//   V_fps = V_mph x 22/15 ; P_hp = F_total x V_fps / 550 ; P_kw = P_hp x 0.745699872
// Only the generic sweeps drove it. The 22/15 mph->fps, the /550 ft.lbf/s per HP, the Crr x W
// rolling term, and the grade sine are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVehicleRoadLoadPower } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const G = 32.174;

test("70 mph, 3500 lb, 24 ft^2, Cd 0.30, Crr 0.012, level", () => {
  const r = computeVehicleRoadLoadPower({ speed_mph: 70, vehicle_weight_lb: 3500, frontal_area_ft2: 24, drag_coefficient: 0.30, rolling_coefficient: 0.012, grade_pct: 0, air_density_lb_ft3: 0.0765 });
  const vfps = 70 * 22 / 15;
  const aero = 0.5 * (0.0765 / G) * vfps * vfps * 0.30 * 24; // standard aero drag, authored not borrowed
  assert.ok(near(r.speed_fps, vfps), "V_fps = mph x 22/15");
  assert.ok(near(r.rolling_force_lbf, 0.012 * 3500), "rolling = Crr x W");
  assert.equal(r.rolling_force_lbf, 42);
  assert.equal(r.grade_force_lbf, 0, "no grade, no grade force");
  assert.ok(near(r.aero_force_lbf, aero), "aero = 1/2 (rho/g) V^2 Cd A");
  assert.ok(near(r.aero_force_lbf, 90.22311182942747));
  assert.ok(near(r.total_force_lbf, aero + 42), "total = aero + rolling + grade");
  assert.ok(near(r.road_load_power_hp, r.total_force_lbf * vfps / 550), "P_hp = F x V / 550");
  assert.ok(near(r.road_load_power_hp, 24.681647541493124));
  assert.ok(near(r.road_load_power_kw, r.road_load_power_hp * 0.745699872), "kW = hp x 0.745699872");
});

test("The grade force is the weight times the sine of the slope angle", () => {
  const r = computeVehicleRoadLoadPower({ speed_mph: 60, vehicle_weight_lb: 3000, frontal_area_ft2: 20, drag_coefficient: 0.30, rolling_coefficient: 0.012, grade_pct: 5 });
  assert.ok(near(r.grade_force_lbf, 3000 * Math.sin(Math.atan(5 / 100))), "grade = W sin(atan(grade%/100))");
  assert.ok(r.grade_force_lbf > 0, "a climb adds a positive pull");
});

test("Aero power grows with the CUBE of speed; rolling force is speed-independent", () => {
  const a = computeVehicleRoadLoadPower({ speed_mph: 40, vehicle_weight_lb: 3500, frontal_area_ft2: 24, drag_coefficient: 0.30, rolling_coefficient: 0.012 });
  const b = computeVehicleRoadLoadPower({ speed_mph: 80, vehicle_weight_lb: 3500, frontal_area_ft2: 24, drag_coefficient: 0.30, rolling_coefficient: 0.012 });
  assert.ok(near(b.aero_force_lbf / a.aero_force_lbf, 4), "2x speed -> 4x aero force");
  assert.equal(a.rolling_force_lbf, b.rolling_force_lbf, "rolling force does not change with speed");
});

test("Guards: non-positive speed or weight are refused", () => {
  assert.ok(computeVehicleRoadLoadPower({ speed_mph: 0, vehicle_weight_lb: 3500, frontal_area_ft2: 24, drag_coefficient: 0.30 }).error, "zero speed refused");
  assert.ok(computeVehicleRoadLoadPower({ speed_mph: 70, vehicle_weight_lb: 0, frontal_area_ft2: 24, drag_coefficient: 0.30 }).error, "zero weight refused");
});

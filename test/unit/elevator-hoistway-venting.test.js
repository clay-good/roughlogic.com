// Hoistway venting / pressurization: value-pin (calc-elevator.js).
//
// computeHoistwayVenting: legacy IBC vent area = max(plan x vent% , 3 ft2 per car); door area =
//   W x H / 144; knob factor = W / (2(W - offset)); added door force = area x dP x 5.2
//   psf/inwc x knob factor (NFPA 92 / Klote); orifice supply = 2610 x leakage x sqrt(dP).
//   Authored from IBC 3004.3 and NFPA 92, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHoistwayVenting as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("120 ft2 hoistway, 3.5% vent, 36x84 door, 0.1 inwc, 2 ft2 leakage", () => {
  const r = compute({ hoistway_plan_area_sqft: 120, vent_fraction_pct: 3.5, door_width_in: 36, door_height_in: 84, pressure_diff_inwc: 0.1, door_force_limit_lbf: 30, leakage_area_sqft: 2, closer_force_lbf: 5, knob_offset_in: 3, car_count: 1 });
  assert.ok(near(r.vent_area_sqft, 120 * 3.5 / 100), "3.5% of 120 = 4.2 ft2 (over the 3 ft2 floor)");
  assert.ok(near(r.door_area_sqft, 36 * 84 / 144), "21 ft2");
  assert.ok(near(r.knob_factor, 36 / (2 * (36 - 3))), "W/(2(W-offset)) = 0.5455");
  assert.ok(near(r.door_force_added_lbf, 21 * 0.1 * 5.2 * (36 / (2 * (36 - 3)))), "area x dP x 5.2 x knob ~ 5.96 lbf");
  assert.ok(near(r.supply_airflow_cfm, 2610 * 2 * Math.sqrt(0.1)), "2610 x A x sqrt(dP) ~ 1651 cfm");
});

test("the 3 ft2-per-car floor governs a small hoistway", () => {
  const r = compute({ hoistway_plan_area_sqft: 40, vent_fraction_pct: 3.5, door_width_in: 36, door_height_in: 84, pressure_diff_inwc: 0.1, door_force_limit_lbf: 30, leakage_area_sqft: 2, closer_force_lbf: 5, knob_offset_in: 3, car_count: 1 });
  assert.ok(near(r.vent_area_sqft, 3), "max(1.4, 3) = 3 ft2");
});

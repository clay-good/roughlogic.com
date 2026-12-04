// Hydraulic jack pressure: value-pin (calc-elevator.js).
//
// computeHydraulicJackPressure: jack area = pi/4 bore^2; working pressure = load / area; flow
//   for a car speed = area x speed_fpm x 12 / 231 cu-in/gal; speed from a pump = pump_gpm x 231
//   / (area x 12). A larger bore lowers pressure and raises the flow needed. Authored from the
//   piston relations, not the code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHydraulicJackPressure as compute } from "../../calc-elevator.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 in bore, 12000 lb, 100 fpm, 30 gpm pump, alt 12 in bore", () => {
  const r = compute({ bore_in: 10, total_load_lb: 12000, car_speed_fpm: 100, pump_flow_gpm: 30, relief_setting_psi: 600, alternative_bore_in: 12 });
  const area = Math.PI * 10 * 10 / 4;
  assert.ok(near(r.jack_area_sqin, area), "pi/4 d^2 = 78.54 in2");
  assert.ok(near(r.working_pressure_psi, 12000 / area), "load/area ~ 152.8 psi");
  assert.ok(near(r.flow_required_gpm, area * 100 * 12 / 231), "area x speed x 12 / 231 ~ 408 gpm");
  assert.ok(near(r.speed_from_pump_fpm, 30 * 231 / (area * 12)), "pump x 231 / (area x 12) ~ 7.35 fpm");
  const altArea = Math.PI * 12 * 12 / 4;
  assert.ok(near(r.alt_working_pressure_psi, 12000 / altArea), "bigger bore -> lower pressure ~ 106 psi");
});

test("a plunger bore entered in millimeters is rejected", () => {
  const r = compute({ bore_in: 250, total_load_lb: 12000, car_speed_fpm: 100, pump_flow_gpm: 30, relief_setting_psi: 600, alternative_bore_in: 300 });
  assert.ok(r.error, "enter the bore in inches, not mm");
});

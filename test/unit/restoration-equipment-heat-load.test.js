// Drying-chamber equipment heat load (ANSI/IICRC S500): value-pin (calc-restoration.js).
//
// computeEquipmentHeatLoad: every watt becomes sensible heat at 3.412 BTU/hr per watt;
//   required_cfm = sensible / (1.08 x temp_rise); 1.08 = 60 min/hr x 0.075 lb/ft^3 x 0.24 BTU/lb-F.
//   temp_rise_at_exhaust = sensible / (1.08 x exhaust_cfm), or null when sealed.
// Only the generic sweeps drove it. The 3.412 BTU/hr/W and the 1.08 standard-air sensible factor
// are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEquipmentHeatLoad } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4000 W, 10 F rise, 600 cfm exhaust", () => {
  const r = computeEquipmentHeatLoad({ total_equipment_watts: 4000, target_temp_rise_f: 10, exhaust_cfm: 600 });
  assert.ok(near(r.sensible_btu_hr, 4000 * 3.412), "sensible = watts x 3.412 BTU/hr/W");
  assert.equal(r.sensible_btu_hr, 13648);
  assert.ok(near(r.required_cfm, 13648 / (1.08 * 10)), "cfm = sensible / (1.08 x rise)");
  assert.ok(near(r.required_cfm, 1263.7037037037037));
  assert.ok(near(r.temp_rise_at_exhaust, 13648 / (1.08 * 600)), "rise = sensible / (1.08 x exhaust cfm)");
  assert.ok(near(r.temp_rise_at_exhaust, 21.061728395061728));
});

test("A sealed chamber (no exhaust) reports a null rise", () => {
  const r = computeEquipmentHeatLoad({ total_equipment_watts: 4000, target_temp_rise_f: 10, exhaust_cfm: 0 });
  assert.equal(r.temp_rise_at_exhaust, null);
  assert.ok(r.required_cfm > 0, "still reports the airflow that would hold the rise");
});

test("Required airflow is inverse in the allowed rise, linear in the load", () => {
  const base = computeEquipmentHeatLoad({ total_equipment_watts: 4000, target_temp_rise_f: 10 });
  const tighter = computeEquipmentHeatLoad({ total_equipment_watts: 4000, target_temp_rise_f: 5 });
  const bigger = computeEquipmentHeatLoad({ total_equipment_watts: 8000, target_temp_rise_f: 10 });
  assert.ok(near(tighter.required_cfm, base.required_cfm * 2), "half the allowed rise doubles the airflow");
  assert.ok(near(bigger.required_cfm, base.required_cfm * 2), "twice the load doubles the airflow");
});

test("Guards: non-positive wattage or temperature rise", () => {
  assert.ok(computeEquipmentHeatLoad({ total_equipment_watts: 0, target_temp_rise_f: 10 }).error, "zero watts refused");
  assert.ok(computeEquipmentHeatLoad({ total_equipment_watts: 4000, target_temp_rise_f: 0 }).error, "zero rise refused");
});

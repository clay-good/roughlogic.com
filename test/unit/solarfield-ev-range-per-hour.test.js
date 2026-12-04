// EV charging range-per-hour: value-pin (calc-solarfield.js).
//
// computeEvRangePerHour: miles of range per hour = EVSE power x charge efficiency x vehicle efficiency
//   (mi/kWh); hours to add target = target / range per hour. Authored from the energy balance, not the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeEvRangePerHour as compute } from "../../calc-solarfield.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("7.7 kW L2 at 88% on a 3.5 mi/kWh car adds ~23.7 mi/hr", () => {
  const r = compute({ evse_power_kw: 7.7, charge_efficiency: 0.88, vehicle_efficiency_mi_per_kwh: 3.5, target_range_mi: 100 });
  assert.ok(near(r.range_added_mi_per_hr, 7.7 * 0.88 * 3.5), "23.716 mi/hr");
  assert.ok(near(r.hours_to_add_target, 100 / (7.7 * 0.88 * 3.5)), "~4.22 h for 100 mi");
});

test("doubling the circuit to 9.6 kW adds range proportionally faster", () => {
  const r = compute({ evse_power_kw: 9.6, charge_efficiency: 0.88, vehicle_efficiency_mi_per_kwh: 3.5, target_range_mi: 100 });
  assert.ok(near(r.range_added_mi_per_hr, 9.6 * 0.88 * 3.5), "29.568 mi/hr");
});

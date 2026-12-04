// Vacuum chamber evacuation time: value-pin (calc-millwright.js).
//
// computeVacuumEvacuationTime: isothermal pump-down -- effective speed = pump * conductance, time per
//   decade = (V/S)*ln10, decades = log10(p0/pt), leak-limited ultimate = leak/S, time with a leak =
//   (V/S)*ln((p0-pu)/(pt-pu)) (Leybold). Only the generic sweeps drove it. Values authored from the
//   isothermal volume relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeVacuumEvacuationTime as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("15 cu ft chamber, 25 cfm pump, 760 -> 1 torr, 5 torr-cfm leak", () => {
  const r = compute({ chamber_volume_ft3: 15, pump_speed_cfm: 25, start_pressure_torr: 760, target_pressure_torr: 1, leak_rate_torr_cfm: 5, conductance_efficiency: 1 });
  assert.ok(near(r.effective_speed_cfm, 25), "full speed at unity conductance");
  assert.ok(near(r.minutes_per_decade, (15 / 25) * Math.LN10), "1.38 min per decade");
  assert.ok(near(r.decades, Math.log10(760 / 1)), "2.88 decades");
  assert.ok(near(r.ultimate_pressure_torr, 5 / 25), "leak-limited ultimate 0.2 torr");
  assert.equal(r.reaches_target, true, "0.2 torr is below the 1 torr target");
  assert.ok(near(r.evacuation_minutes, (15 / 25) * Math.log((760 - 0.2) / (1 - 0.2))), "4.11 min with the leak");
});

test("Conductance efficiency reduces the effective speed and lengthens the time", () => {
  const r = compute({ chamber_volume_ft3: 15, pump_speed_cfm: 25, start_pressure_torr: 760, target_pressure_torr: 1, leak_rate_torr_cfm: 0, conductance_efficiency: 0.5 });
  assert.ok(near(r.effective_speed_cfm, 12.5), "half the rated speed at the chamber");
  assert.ok(near(r.minutes_per_decade, (15 / 12.5) * Math.LN10));
});

test("A leak above the target makes it unreachable", () => {
  const r = compute({ chamber_volume_ft3: 15, pump_speed_cfm: 25, start_pressure_torr: 760, target_pressure_torr: 0.1, leak_rate_torr_cfm: 5, conductance_efficiency: 1 });
  assert.equal(r.reaches_target, false, "ultimate 0.2 torr sits above the 0.1 torr target");
  assert.equal(r.evacuation_minutes, null);
});

test("Guards: target at or above start, non-positive pump speed", () => {
  assert.ok(compute({ chamber_volume_ft3: 15, pump_speed_cfm: 25, start_pressure_torr: 760, target_pressure_torr: 760 }).error, "target below start");
  assert.ok(compute({ chamber_volume_ft3: 15, pump_speed_cfm: 0, target_pressure_torr: 1 }).error, "zero pump speed");
});

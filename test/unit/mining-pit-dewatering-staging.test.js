// Pit dewatering head and staging: value-pin (calc-mining.js).
//
// computePitDewateringStaging: total head = static lift + friction + discharge pressure; stages =
//   ceil(total head / head one pump develops); water hp = gpm x head / 3,960; brake hp = water hp /
//   efficiency. The suction-side rule of thumb (~20-25 ft practical lift) is a hard limit no
//   horsepower beats. Only the generic sweeps drove it. Values authored from the relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePitDewateringStaging as compute } from "../../calc-mining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("180 ft static + 42 ft friction, 120 ft per pump, 500 gpm at 65%", () => {
  const r = compute({ static_lift_ft: 180, friction_head_ft: 42, discharge_pressure_ft: 0, head_per_pump_ft: 120, suction_lift_ft: 28, practical_suction_limit_ft: 25, flow_gpm: 500, pump_efficiency_pct: 65 });
  assert.ok(near(r.total_head_ft, 180 + 42 + 0), "222 ft TDH");
  assert.equal(r.stages, 2, "ceil(222/120)");
  assert.ok(near(r.head_per_stage_ft, 222 / 2), "111 ft per stage");
  assert.ok(near(r.water_hp, 500 * 222 / 3960), "28.0 water hp");
  assert.ok(near(r.brake_hp, (500 * 222 / 3960) / 0.65), "43.1 brake hp");
  assert.ok(near(r.static_share_pct, 180 / 222 * 100), "81% static");
});

test("Suction lift beyond the practical limit is flagged", () => {
  const r = compute({ static_lift_ft: 180, friction_head_ft: 42, discharge_pressure_ft: 0, head_per_pump_ft: 120, suction_lift_ft: 28, practical_suction_limit_ft: 25, flow_gpm: 500, pump_efficiency_pct: 65 });
  assert.equal(r.suction_ok, false, "28 ft exceeds the 25 ft limit");
  assert.ok(near(r.suction_excess_ft, 3), "over by 3 ft");
});

test("Guards: non-positive static lift, out-of-range efficiency", () => {
  assert.ok(compute({ static_lift_ft: 0, head_per_pump_ft: 120, flow_gpm: 500 }).error, "static lift positive");
  assert.ok(compute({ static_lift_ft: 180, head_per_pump_ft: 120, flow_gpm: 500, pump_efficiency_pct: 150 }).error, "efficiency <= 100");
});

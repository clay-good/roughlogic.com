// Sprayer field capacity, spray time, and tank count: value-pin (calc-agriculture.js).
//
// computeSprayerFieldCapacity: theoretical ac/hr = boom(ft) x speed(mph) / 8.25, effective =
//   theoretical x field efficiency, spray time = acres / effective, acres per tank = tank(gal)/gpa,
//   tanks = ceil(acres / acres-per-tank). The 8.25 folds ac/hr from ft x mph. Only the generic sweeps
//   drove it. The relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprayerFieldCapacity as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 ft boom, 5 mph, 70% eff, 80 ac, 400 gal tank, 15 gpa", () => {
  const r = compute({ boom_width_ft: 40, speed_mph: 5, field_efficiency_pct: 70, field_acres: 80, tank_gal: 400, gpa: 15 });
  assert.ok(near(r.theoretical_ac_hr, 40 * 5 / 8.25), "boom x speed / 8.25 = 24.24 ac/hr");
  assert.ok(near(r.effective_ac_hr, (40 * 5 / 8.25) * 0.70), "x 70% = 16.97 ac/hr");
  assert.ok(near(r.spray_time_hr, 80 / r.effective_ac_hr), "acres / effective = 4.71 hr");
  assert.ok(near(r.acres_per_tank, 400 / 15), "tank / gpa = 26.67 ac");
  assert.equal(r.tanks_needed, 3, "ceil(80 / 26.67) = 3 tanks");
});

test("Field efficiency scales the effective capacity linearly", () => {
  const full = compute({ boom_width_ft: 40, speed_mph: 5, field_efficiency_pct: 100, field_acres: 80, tank_gal: 400, gpa: 15 });
  assert.ok(near(full.effective_ac_hr, full.theoretical_ac_hr), "100% eff -> effective = theoretical");
});

test("Guards: a fraction in the percent field, out-of-range efficiency, non-positive inputs", () => {
  assert.ok(compute({ boom_width_ft: 40, speed_mph: 5, field_efficiency_pct: 0.7, field_acres: 80, tank_gal: 400, gpa: 15 }).error, "0.7 fraction refused");
  assert.ok(compute({ boom_width_ft: 40, speed_mph: 5, field_efficiency_pct: 150, field_acres: 80, tank_gal: 400, gpa: 15 }).error, "eff > 100 refused");
  assert.ok(compute({ boom_width_ft: 0, speed_mph: 5, field_efficiency_pct: 70, field_acres: 80, tank_gal: 400, gpa: 15 }).error, "zero boom refused");
  assert.ok(compute({ boom_width_ft: 40, speed_mph: 5, field_efficiency_pct: 70, field_acres: 80, tank_gal: 400, gpa: 0 }).error, "zero gpa refused");
});

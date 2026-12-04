// Gate operator force and duty cycle: value-pin (calc-doorhardware.js).
//
// computeGateOperatorDuty: rolling force = gate weight x rolling coefficient; grade force = weight x sin(arctan
//   (grade%/100)); total = rolling + grade. Duty: travel = length / speed, cycle = 2 x travel, run hours =
//   cycles x cycle / 3600, duty % = run / operating window; over the intermittent limit means a continuous-duty
//   operator is required. Expected values authored from the published relations, not read from the code. Only
//   the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGateOperatorDuty as compute } from "../../calc-doorhardware.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1,000 lb gate on a 5% grade, 100 cycles in a 10 h window", () => {
  const r = compute({ gate_weight_lb: 1000, rolling_coefficient: 0.1, grade_pct: 5, gate_length_ft: 30, operator_speed_fps: 1, cycles_per_day: 100, operating_hours: 10, operator_rated_force_lb: 300, intermittent_duty_limit_pct: 10 });
  assert.ok(near(r.rolling_force_lb, 1000 * 0.1), "weight x coefficient = 100 lb");
  assert.ok(near(r.grade_force_lb, 1000 * Math.sin(Math.atan(5 / 100))), "weight x sin(grade) = 49.94 lb");
  assert.ok(near(r.total_force_lb, 100 + 1000 * Math.sin(Math.atan(0.05))), "~149.9 lb total");
  assert.equal(r.force_ok, true, "300 lb rating covers it");
  assert.ok(near(r.travel_time_s, 30 / 1), "30 s travel");
  assert.ok(near(r.cycle_time_s, 60), "open + close = 60 s");
  assert.ok(near(r.run_time_hr, 100 * 60 / 3600), "1.667 h of running");
  assert.ok(near(r.duty_cycle_pct, (100 * 60 / 3600) / 10 * 100), "16.67% duty");
  assert.equal(r.continuous_required, true, "over the 10% intermittent limit");
});

test("grade adds the slope component of the weight", () => {
  const r = compute({ gate_weight_lb: 1000, rolling_coefficient: 0.1, grade_pct: 0, gate_length_ft: 30, operator_speed_fps: 1, cycles_per_day: 100, operating_hours: 10, operator_rated_force_lb: 300 });
  assert.ok(near(r.grade_force_lb, 0), "no grade, no grade force");
  assert.ok(near(r.total_force_lb, 100), "rolling only");
});

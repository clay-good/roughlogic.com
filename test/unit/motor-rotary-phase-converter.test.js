// Rotary phase converter idler sizing: value-pin (calc-motor.js).
//
// computeRotaryPhaseConverter: idler = max(start factor x largest motor, total running HP). Only the
//   generic sweeps drove it. Values authored from the sizing rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRotaryPhaseConverter as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 HP largest, 15 HP total, 2x start factor", () => {
  const r = compute({ largest_motor_hp: 10, total_running_hp: 15, start_factor: 2 });
  assert.ok(near(r.start_demand_hp, 2 * 10), "20 HP to start the largest");
  assert.ok(near(r.idler_hp_min, Math.max(20, 15)), "20 HP idler");
  assert.equal(r.governed_by, "starting the largest motor", "starting governs here");
});

test("When the running load dominates, it governs", () => {
  const r = compute({ largest_motor_hp: 5, total_running_hp: 30, start_factor: 2 });
  assert.ok(near(r.idler_hp_min, 30), "total running load governs");
  assert.equal(r.governed_by, "the total running load");
});

test("Guards: total below largest, start factor below 1", () => {
  assert.ok(compute({ largest_motor_hp: 10, total_running_hp: 5, start_factor: 2 }).error, "total >= largest");
  assert.ok(compute({ largest_motor_hp: 10, total_running_hp: 15, start_factor: 0.5 }).error, "start factor >= 1");
});

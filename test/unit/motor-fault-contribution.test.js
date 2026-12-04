// Motor short-circuit contribution (first cycle, IEEE C37.13): value-pin (calc-motor.js).
//
// computeMotorFaultContribution: contribution = FLA / X"d; total = utility + contribution; multiple =
//   contribution/FLA. Only the generic sweeps drove it. Values authored from the IEEE relation, not the
//   code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorFaultContribution as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("500 A FLA, X\"d 0.167 pu, 22 kA utility", () => {
  const r = compute({ motor_fla_a: 500, x_subtransient_pu: 0.167, utility_fault_a: 22000 });
  assert.ok(near(r.contribution_a, 500 / 0.167), "~2994 A contribution");
  assert.ok(near(r.total_a, 22000 + 500 / 0.167), "~24,994 A total first cycle");
  assert.ok(near(r.multiple, (500 / 0.167) / 500), "~6x FLA");
});

test("Guards: reactance out of range, non-positive FLA", () => {
  assert.ok(compute({ motor_fla_a: 500, x_subtransient_pu: 1.5, utility_fault_a: 22000 }).error, "X\"d in (0,1]");
  assert.ok(compute({ motor_fla_a: 0, x_subtransient_pu: 0.167 }).error, "FLA positive");
});

// Max motor HP for a starting-current budget (NEC Table 430.7(B)): value-pin (calc-motor.js).
//
// computeMotorMaxHpForStartingCurrent: LRA is linear in HP, so max HP = budget / LRA(hp=1), with
//   LRA(hp=1) = kVA/hp x 1000 / (sqrt(3) V) three-phase. Only the generic sweeps drove it. Values authored
//   from Table 430.7(B), not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMotorMaxHpForStartingCurrent as compute } from "../../calc-motor.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("300 A budget, code G (6.29 kVA/hp), 460 V, 3-phase", () => {
  const r = compute({ max_starting_current_a: 300, code_letter: "G", voltage_v: 460, phase: 3 });
  const lraPerHp = 6.29 * 1000 / (Math.sqrt(3) * 460);
  assert.ok(near(r.lra_per_hp_a, lraPerHp), "7.89 A LRA per hp");
  assert.ok(near(r.max_horsepower, 300 / lraPerHp), "38.0 hp fits the budget");
  assert.ok(near(r.kva_per_hp, 6.29), "code G upper band");
});

test("Guards: open-ended code V, non-positive current", () => {
  assert.ok(compute({ max_starting_current_a: 300, code_letter: "V", voltage_v: 460, phase: 3 }).error, "V is open-ended");
  assert.ok(compute({ max_starting_current_a: 0, code_letter: "G", voltage_v: 460, phase: 3 }).error, "current positive");
});

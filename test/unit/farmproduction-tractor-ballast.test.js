// Tractor ballast to a target weight-to-power ratio: value-pin (calc-farmproduction.js).
//
// computeTractorBallast: target weight = weight-to-power ratio x power; ballast change = target -
//   current (positive = add, negative = remove) (ASABE / operator's-manual guidance). Only the generic
//   sweeps drove it. The relation is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTractorBallast as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("180 hp at 125 lb/hp, currently 18000 lb -> target 22500, add 4500 lb", () => {
  const r = compute({ power_hp: 180, weight_to_power_ratio: 125, current_weight_lb: 18000 });
  assert.ok(near(r.target_weight_lb, 125 * 180), "ratio x power = 22500 lb");
  assert.ok(near(r.ballast_change_lb, 22500 - 18000), "target - current = +4500 (add)");
});

test("An over-weight tractor returns a negative change (remove ballast)", () => {
  const r = compute({ power_hp: 180, weight_to_power_ratio: 100, current_weight_lb: 20000 });
  assert.ok(near(r.target_weight_lb, 18000), "100 x 180");
  assert.ok(r.ballast_change_lb < 0, "18000 - 20000 = -2000 (remove)");
});

test("Guards: non-positive power/ratio, missing or negative current weight", () => {
  assert.ok(compute({ power_hp: 0, weight_to_power_ratio: 125, current_weight_lb: 18000 }).error, "zero power refused");
  assert.ok(compute({ power_hp: 180, weight_to_power_ratio: 0, current_weight_lb: 18000 }).error, "zero ratio refused");
  assert.ok(compute({ power_hp: 180, weight_to_power_ratio: 125, current_weight_lb: "" }).error, "blank current weight refused");
  assert.ok(compute({ power_hp: 180, weight_to_power_ratio: 125, current_weight_lb: -1 }).error, "negative current weight refused");
});

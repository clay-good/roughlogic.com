// Outdoor-reset curve: value-pin (calc-hvacsystems.js).
//
// computeOutdoorResetRatio: ratio = (supply design - supply min)/(no-heat OA - design OA); target = supply
//   min + ratio(no-heat OA - current OA), clamped to [supply min, supply design]. Only the generic sweeps
//   drove it. Values authored from the reset-curve definition, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeOutdoorResetRatio as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("180/80 supply over 0..65 OA, current 30 F -> ratio 1.538, target 133.85 F", () => {
  const r = compute({ supply_design_f: 180, supply_min_f: 80, oa_design_f: 0, oa_noheat_f: 65, oa_current_f: 30 });
  const ratio = (180 - 80) / (65 - 0);
  assert.ok(near(r.reset_ratio, ratio), "rise per degree over the span");
  assert.ok(near(r.supply_target_f, 80 + ratio * (65 - 30)), "min + ratio(no-heat - current)");
  assert.equal(r.clamped, false, "inside the band");
});

test("Below the design OA the curve clamps to the design supply", () => {
  const r = compute({ supply_design_f: 180, supply_min_f: 80, oa_design_f: 0, oa_noheat_f: 65, oa_current_f: -20 });
  assert.ok(near(r.supply_target_f, 180), "flat at design supply");
  assert.equal(r.clamped, true);
});

test("Guards: supply design not above min, no-heat OA not above design OA", () => {
  assert.ok(compute({ supply_design_f: 80, supply_min_f: 80, oa_design_f: 0, oa_noheat_f: 65, oa_current_f: 30 }).error, "no supply span");
  assert.ok(compute({ supply_design_f: 180, supply_min_f: 80, oa_design_f: 65, oa_noheat_f: 0, oa_current_f: 30 }).error, "inverted OA span");
});

// Machine thermal-growth offset: value-pin (calc-millwright.js).
//
// computeAlignmentThermalGrowth: support growth = alpha * support height * temperature rise; what matters
//   is the DIFFERENCE between the two machines, and the cold target is its negative. Only the generic
//   sweeps drove it. Values authored from the thermal-expansion relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeAlignmentThermalGrowth as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("14 in motor at +5 F, 18 in pump at +90 F, both steel at 6.5e-6/F", () => {
  const r = compute({ stationary_support_height_in: 14, stationary_alpha_per_f: 6.5e-6, stationary_operating_temp_f: 75, movable_support_height_in: 18, movable_alpha_per_f: 6.5e-6, movable_operating_temp_f: 160, ambient_temp_f: 70, tolerance_offset_mils: 1.5 });
  const sg = 6.5e-6 * 14 * 5;    // 0.455 mils
  const mg = 6.5e-6 * 18 * 90;   // 10.53 mils
  assert.ok(near(r.stationary_growth_in, sg), "stationary 0.455 mils");
  assert.ok(near(r.movable_growth_in, mg), "movable 10.53 mils");
  assert.ok(near(r.relative_growth_in, mg - sg), "relative 10.075 mils is what matters");
  assert.ok(near(r.cold_target_offset_in, -(mg - sg)), "cold target is the NEGATIVE of relative growth");
});

test("Equal growth leaves no cold target", () => {
  const r = compute({ stationary_support_height_in: 10, stationary_alpha_per_f: 6.5e-6, stationary_operating_temp_f: 150, movable_support_height_in: 10, movable_alpha_per_f: 6.5e-6, movable_operating_temp_f: 150, ambient_temp_f: 70, tolerance_offset_mils: 2 });
  assert.ok(near(r.relative_growth_in, 0), "machines that grow together stay aligned");
  assert.ok(near(r.cold_target_offset_in, 0));
});

test("Guards: micro-inch coefficient, non-positive heights", () => {
  assert.ok(compute({ stationary_support_height_in: 14, stationary_alpha_per_f: 6.5, movable_support_height_in: 18, stationary_operating_temp_f: 75, movable_operating_temp_f: 160, ambient_temp_f: 70 }).error, "alpha entered as 6.5 not 6.5e-6");
  assert.ok(compute({ stationary_support_height_in: 0, movable_support_height_in: 18, stationary_operating_temp_f: 75, movable_operating_temp_f: 160, ambient_temp_f: 70 }).error, "zero height");
});

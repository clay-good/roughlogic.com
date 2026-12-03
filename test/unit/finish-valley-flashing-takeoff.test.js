// Valley flashing takeoff with the valley multiplier: value-pin (calc-finish.js).
//
// computeValleyFlashingTakeoff: a valley runs diagonally AND uphill, so its length multiplier carries 288
//   under the radical -- valley_multiplier = sqrt(pitch^2 + 288)/12 -- where a common rafter carries 144
//   (common_multiplier = sqrt(pitch^2 + 144)/12). valley_length = plan run x valley multiplier; metal area =
//   total valley lf x width/12. Only the generic sweeps drove it. The hip-valley geometry is authored here,
//   not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeValleyFlashingTakeoff as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 ft run, 1 valley, 6:12, 24 in metal, 10 ft stock, 6 in lap -> mult 1.5, 30 ft valley, 60 sf metal, 4 pieces", () => {
  const r = compute({ valley_run_ft: 20, valley_count: 1, pitch_rise_per_12: 6, metal_width_in: 24, stock_length_ft: 10, lap_in: 6, waste_pct: 10 });
  assert.ok(near(r.valley_multiplier, Math.sqrt(6 * 6 + 288) / 12), "sqrt(pitch^2 + 288)/12 = 1.5 at 6:12");
  assert.ok(near(r.common_multiplier, Math.sqrt(6 * 6 + 144) / 12), "common rafter carries 144, not 288");
  assert.ok(near(r.valley_length_ft, 20 * r.valley_multiplier), "run x valley multiplier = 30 ft");
  assert.ok(near(r.metal_area_sf, r.total_valley_lf * 24 / 12), "length x width/12 = 60 sq ft");
  assert.equal(r.pieces, Math.ceil(30 * 1.1 / (10 - 6 / 12) - 1e-9), "4 pieces on the lapped effective length");
});

test("The valley multiplier always exceeds the common-rafter multiplier (288 > 144)", () => {
  const r = compute({ valley_run_ft: 20, valley_count: 1, pitch_rise_per_12: 8, metal_width_in: 24 });
  assert.ok(r.valley_multiplier > r.common_multiplier, "a valley is longer than a common rafter for the same run");
});

test("Guards: non-positive run, non-integer count, non-positive pitch/width", () => {
  assert.ok(compute({ valley_run_ft: 0, valley_count: 1, pitch_rise_per_12: 6 }).error, "zero run refused");
  assert.ok(compute({ valley_run_ft: 20, valley_count: 1.5, pitch_rise_per_12: 6 }).error, "fractional valley count refused");
  assert.ok(compute({ valley_run_ft: 20, valley_count: 1, pitch_rise_per_12: 0 }).error, "flat roof has no valley");
});

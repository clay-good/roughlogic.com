// Contour-map slope, four ways: value-pin (calc-field.js).
//
// computeContourSlope: rise = contour interval x intervals crossed; run = map distance x representative fraction
//   / 12 (in -> ft); grade % = rise/run x 100; angle = arctan(rise/run); ratio = run/rise; slope distance =
//   hypot(run, rise). Expected values authored from the geometry, not read from the code. Only the generic
//   sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeContourSlope as compute } from "../../calc-field.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("five 40 ft intervals over a 0.65 in map distance at 1:24,000", () => {
  const r = compute({ contour_interval_ft: 40, intervals_crossed: 5, map_distance_in: 0.65, representative_fraction: 24000 });
  assert.ok(near(r.rise_ft, 40 * 5), "rise = interval x count = 200 ft");
  assert.ok(near(r.run_ft, 0.65 * 24000 / 12), "run scaled to 1,300 ft");
  assert.ok(near(r.grade_pct, 200 / 1300 * 100), "15.38% grade");
  assert.ok(near(r.slope_angle_deg, Math.atan(200 / 1300) * 180 / Math.PI), "8.75 deg");
  assert.ok(near(r.slope_ratio, 1300 / 200), "6.5 to 1");
  assert.ok(near(r.slope_distance_ft, Math.hypot(1300, 200)), "slope distance 1,315.3 ft");
  assert.ok(near(r.slope_distance_excess_pct, (Math.hypot(1300, 200) / 1300 - 1) * 100), "only ~1.18% longer than the map");
});

test("100% grade is 45 degrees, not 90", () => {
  const r = compute({ contour_interval_ft: 100, intervals_crossed: 1, map_distance_in: 100 / (24000 / 12), representative_fraction: 24000 });
  assert.ok(near(r.grade_pct, 100), "rise equals run");
  assert.ok(near(r.slope_angle_deg, 45), "45 degrees");
});

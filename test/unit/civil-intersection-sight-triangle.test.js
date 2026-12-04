// Intersection sight triangle (AASHTO time gap): value-pin (calc-civil.js).
//
// computeIntersectionSightTriangle: required distance = 1.47 x major speed x total time gap, total gap =
//   base gap + extra lanes x added gap; triangle area = 0.5 x required x setback. Only the generic sweeps
//   drove it. The relation is authored here from AASHTO, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeIntersectionSightTriangle as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("45 mph, 7.5 s gap, 15 ft setback, 600 ft each way -> 496.1 ft required, 3721 ft^2, adequate", () => {
  const r = compute({ major_speed_mph: 45, time_gap_s: 7.5, setback_ft: 15, available_left_ft: 600, available_right_ft: 600 });
  assert.ok(near(r.total_time_gap_s, 7.5), "no extra lanes");
  assert.ok(near(r.required_distance_ft, 1.47 * 45 * 7.5), "1.47 V gap = 496.1 ft");
  assert.ok(near(r.triangle_area_ft2, 0.5 * (1.47 * 45 * 7.5) * 15), "0.5 b h = 3721 ft^2");
  assert.equal(r.adequate, true, "600 >= 496.1");
  assert.ok(near(r.adequate_speed_mph, 600 / (1.47 * 7.5)), "what 600 ft suits");
});

test("Extra lanes crossed lengthen the required distance", () => {
  const base = compute({ major_speed_mph: 45, time_gap_s: 7.5, extra_lanes: 0 }).required_distance_ft;
  const wide = compute({ major_speed_mph: 45, time_gap_s: 7.5, extra_lanes: 2, added_gap_per_lane_s: 0.5 }).required_distance_ft;
  assert.ok(near(wide, 1.47 * 45 * (7.5 + 2 * 0.5)), "gap grows by 1 s");
  assert.ok(wide > base);
});

test("A short measured leg is flagged deficient", () => {
  const r = compute({ major_speed_mph: 45, time_gap_s: 7.5, available_left_ft: 300, available_right_ft: 600 });
  assert.equal(r.adequate, false, "300 < 496.1");
  assert.ok(near(r.worst_available_ft, 300), "shorter direction governs");
});

test("Guards: non-positive speed/gap, negative lanes", () => {
  assert.ok(compute({ major_speed_mph: 0, time_gap_s: 7.5 }).error, "zero speed refused");
  assert.ok(compute({ major_speed_mph: 45, time_gap_s: 0 }).error, "zero gap refused");
  assert.ok(compute({ major_speed_mph: 45, time_gap_s: 7.5, extra_lanes: -1 }).error, "negative lanes refused");
});

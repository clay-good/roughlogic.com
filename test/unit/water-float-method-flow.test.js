// Float (velocity-area) open-channel flow: value-pin (calc-water.js).
//
// computeFloatMethodFlow: Q = C x surface velocity x cross-sectional area; surface velocity =
//   distance / time, area = width x mean depth, and the float coefficient C converts surface to the
//   lower mean velocity. gpm = cfs x 60 x 7.48052. Only the generic sweeps drove it. The velocity, the
//   area, the coefficient product, and the cfs->gpm factor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFloatMethodFlow } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 ft in 10 s, 4 ft x 1.5 ft, C 0.85 -> 2.0 ft/s, 6 ft^2, 10.2 cfs, ~4,578 gpm", () => {
  const r = computeFloatMethodFlow({ float_distance_ft: 20, travel_time_s: 10, channel_width_ft: 4, mean_depth_ft: 1.5, float_coefficient: 0.85 });
  assert.ok(near(r.surface_velocity_fps, 2.0), "20 / 10");
  assert.ok(near(r.cross_area_ft2, 6), "4 x 1.5");
  assert.ok(near(r.flow_cfs, 10.2), "0.85 x 2.0 x 6");
  assert.ok(near(r.flow_gpm, 10.2 * (60 * 1728 / 231)), "cfs x 60 x 7.48052");
});

test("The coefficient scales the flow directly", () => {
  const full = computeFloatMethodFlow({ float_distance_ft: 20, travel_time_s: 10, channel_width_ft: 4, mean_depth_ft: 1.5, float_coefficient: 1 });
  assert.ok(near(full.flow_cfs, 12), "C=1 removes the surface-to-mean correction");
});

test("Guards: non-positive distance/time/width/depth, coefficient out of 0-1", () => {
  assert.ok(computeFloatMethodFlow({ float_distance_ft: 0, travel_time_s: 10, channel_width_ft: 4, mean_depth_ft: 1.5 }).error, "zero distance refused");
  assert.ok(computeFloatMethodFlow({ float_distance_ft: 20, travel_time_s: 0, channel_width_ft: 4, mean_depth_ft: 1.5 }).error, "zero time refused");
  assert.ok(computeFloatMethodFlow({ float_distance_ft: 20, travel_time_s: 10, channel_width_ft: 4, mean_depth_ft: 1.5, float_coefficient: 1.5 }).error, "coefficient over 1 refused");
});

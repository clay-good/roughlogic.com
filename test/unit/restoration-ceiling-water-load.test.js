// Trapped ceiling water load (hydrostatic, IICRC S500 safety): value-pin (calc-restoration.js).
//
// computeCeilingWaterLoad: depth_ft = depth_in/12;
//   water_volume_gal = area x depth_ft x (1728/231)  (7.48052 gal/ft^3)
//   water_weight_lb  = area x depth_ft x 62.4         (water ~62.4 lb/ft^3)
//   load_psf = depth_ft x 62.4 (depth-only distributed load); drain_first when load_psf > threshold.
// Only the generic sweeps drove it. The 62.4 lb/ft^3, the 1728/231 gal conversion, and the
// depth-only distributed load are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCeilingWaterLoad } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("20 ft^2 pooled, 2 in deep, 5 psf screen -> 10.4 psf, 208 lb, 24.9 gal, drain first", () => {
  const r = computeCeilingWaterLoad({ pooled_area_ft2: 20, avg_depth_in: 2, threshold_psf: 5 });
  assert.ok(near(r.load_psf, (2 / 12) * 62.4), "load = (depth/12) x 62.4, depth only");
  assert.ok(near(r.load_psf, 10.4));
  assert.ok(near(r.water_weight_lb, 20 * (2 / 12) * 62.4), "weight = area x depth_ft x 62.4");
  assert.ok(near(r.water_weight_lb, 208));
  assert.ok(near(r.water_volume_gal, 20 * (2 / 12) * (1728 / 231)), "volume = area x depth_ft x 7.48052 gal/ft^3");
  assert.ok(near(r.water_volume_gal, 24.935064935064933));
  assert.equal(r.drain_first, true, "10.4 psf is over the 5 psf screen");
});

test("The distributed load depends on depth only, not pooled area", () => {
  const small = computeCeilingWaterLoad({ pooled_area_ft2: 20, avg_depth_in: 2 });
  const wide = computeCeilingWaterLoad({ pooled_area_ft2: 200, avg_depth_in: 2 });
  assert.ok(near(small.load_psf, wide.load_psf), "same depth, same psf regardless of area");
  assert.ok(near(wide.water_weight_lb / small.water_weight_lb, 10), "but ten times the area is ten times the weight");
});

test("A shallow pool below the screen does not call for draining first", () => {
  const r = computeCeilingWaterLoad({ pooled_area_ft2: 20, avg_depth_in: 0.5, threshold_psf: 5 });
  assert.ok(near(r.load_psf, (0.5 / 12) * 62.4), "2.6 psf");
  assert.equal(r.drain_first, false);
});

test("Guards: non-positive area or depth", () => {
  assert.ok(computeCeilingWaterLoad({ pooled_area_ft2: 0, avg_depth_in: 2 }).error, "zero area refused");
  assert.ok(computeCeilingWaterLoad({ pooled_area_ft2: 20, avg_depth_in: 0 }).error, "zero depth refused");
});

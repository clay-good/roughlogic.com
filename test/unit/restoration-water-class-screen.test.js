// Water class of loss by wet share (IICRC S500): value-pin (calc-restoration.js).
//
// computeWaterClassScreen: wet_share_pct = (floor*F + wall*W + ceil*C)/(F+W+C) x 100, with the
//   default 12x12x8 room giving F=144, W=384, C=144. Class: low-evaporation materials -> 4;
//   > 40% -> 3; 5-40% -> 2; < 5% -> 1. Each class carries a published evap load (gal/ft^2).
// Only the generic sweeps drove it. The area-weighted wet share, the default room proportions,
// and the 5%/40% class thresholds are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterClassScreen } from "../../calc-restoration.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Floor fully wet, walls 30% wet (default room) -> 38.6% share, Class 2", () => {
  const r = computeWaterClassScreen({ floor_wet_fraction: 1.0, wall_wet_fraction: 0.30, wick_height_ft: 1.5, low_evap_materials: 0 });
  assert.ok(near(r.wet_share_pct, (1.0 * 144 + 0.30 * 384 + 0 * 144) / (144 + 384 + 144) * 100), "area-weighted wet share");
  assert.ok(near(r.wet_share_pct, 38.57142857142857));
  assert.equal(r.water_class, 2, "5-40% is Class 2");
  assert.equal(r.evap_factor_gal_ft2, 0.04);
});

test("Over 40% wet is Class 3; under 5% is Class 1", () => {
  const three = computeWaterClassScreen({ floor_wet_fraction: 1, wall_wet_fraction: 1, ceiling_wet_fraction: 0 });
  assert.ok(near(three.wet_share_pct, 78.57142857142857), "floor + walls fully wet");
  assert.equal(three.water_class, 3);
  assert.equal(three.evap_factor_gal_ft2, 0.08);
  const one = computeWaterClassScreen({ floor_wet_fraction: 0.1, wall_wet_fraction: 0 });
  assert.ok(near(one.wet_share_pct, 2.142857142857143));
  assert.equal(one.water_class, 1);
  assert.equal(one.evap_factor_gal_ft2, 0.02);
});

test("Low-evaporation materials force Class 4 regardless of the wet share", () => {
  const r = computeWaterClassScreen({ floor_wet_fraction: 0.1, wall_wet_fraction: 0, low_evap_materials: 1 });
  assert.equal(r.water_class, 4, "Class 4 overrides the small wet share");
  assert.equal(r.evap_factor_gal_ft2, 0.1);
  assert.ok(r.wet_share_pct < 5, "the share itself would be Class 1");
});

test("Guards: wet fractions outside [0,1] and a negative wick height", () => {
  assert.ok(computeWaterClassScreen({ floor_wet_fraction: 1.5, wall_wet_fraction: 0 }).error, "floor fraction over 1 refused");
  assert.ok(computeWaterClassScreen({ floor_wet_fraction: 0.5, wall_wet_fraction: 0, wick_height_ft: -1 }).error, "negative wick refused");
});

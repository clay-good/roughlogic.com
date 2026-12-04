import { test } from "node:test";
import assert from "node:assert/strict";
import { computeWellShockChlorination } from "../../calc-disinfect.js";

// Well shock chlorination. The expected figures are authored from the published
// relations, NOT read from the code:
//   water volume = 0.0408 * d(in)^2 * column(ft) gallons
//   chlorine lb  = volume(MG) * target(ppm) * 8.34
//   bleach gal   = volume(gal) * target(ppm) / (1e6 * bleach-fraction)
//   then x4 = quarts, x128 = fluid ounces
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("casing water volume = 0.0408 d^2 column (6 in, 100 ft -> 146.88 gal)", () => {
  const r = computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 100, target_ppm: 100, bleach_pct: 6 });
  assert.ok(near(r.well_volume_gal, 0.0408 * 6 * 6 * 100));
  assert.ok(near(r.well_volume_gal, 146.88));
});

test("chlorine weight = volume(MG) x target ppm x 8.34", () => {
  const r = computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 100, target_ppm: 100, bleach_pct: 6 });
  assert.ok(near(r.available_cl_lb, (146.88 / 1e6) * 100 * 8.34));
  assert.ok(near(r.available_cl_lb, 0.12249792));
});

test("bleach volume = gallons x ppm / (1e6 x bleach fraction), with qt and fl oz", () => {
  const r = computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 100, target_ppm: 100, bleach_pct: 6 });
  assert.ok(near(r.bleach_gal, 146.88 * 100 / (1e6 * 0.06)));
  assert.ok(near(r.bleach_gal, 0.2448));
  assert.ok(near(r.bleach_qt, 0.2448 * 4));
  assert.ok(near(r.bleach_floz, 0.2448 * 128));
  assert.ok(near(r.bleach_floz, 31.3344));
});

test("guards: positive casing, column, target, and a valid bleach percent", () => {
  assert.ok(computeWellShockChlorination({ casing_diameter_in: 0 }).error);
  assert.ok(computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 0 }).error);
  assert.ok(computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 100, target_ppm: 0 }).error);
  assert.ok(computeWellShockChlorination({ casing_diameter_in: 6, water_column_ft: 100, bleach_pct: 0 }).error);
});

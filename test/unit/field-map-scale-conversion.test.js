// Map-scale conversion: value-pin (calc-field.js).
//
// computeMapScaleConversion: a representative fraction is unitless, so feet per inch = RF / 12 (1:24,000 -> 2,000
//   ft/in). Area enters the scale SQUARED: sq ft per sq inch = (RF/12)^2, acres per sq inch = that / 43,560. The
//   trap is treating area as linear in scale. Expected values authored from the geometry, not read from the
//   code. Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMapScaleConversion as compute } from "../../calc-field.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1:24,000 quadrangle: 3.5 in of distance, 2.4 sq in of area", () => {
  const r = compute({ representative_fraction: 24000, map_distance_in: 3.5, map_area_sqin: 2.4 });
  assert.ok(near(r.ft_per_inch, 24000 / 12), "2,000 ft per inch");
  assert.ok(near(r.ground_distance_ft, 3.5 * 2000), "7,000 ft");
  assert.ok(near(r.ground_distance_mi, 3.5 * 2000 / 5280), "1.326 mi");
  assert.ok(near(r.acres_per_sq_inch, (2000 * 2000) / 43560), "91.83 acres per sq inch");
  assert.ok(near(r.ground_area_acres, 2.4 * (2000 * 2000) / 43560), "220.4 acres");
});

test("area is squared in scale: the same 2.4 sq in on a 1:100,000 sheet is ~17x more", () => {
  const r = compute({ representative_fraction: 100000, map_distance_in: 0, map_area_sqin: 2.4 });
  const fpi = 100000 / 12;
  assert.ok(near(r.acres_per_sq_inch, fpi * fpi / 43560), "1,594 acres per sq inch");
  assert.ok(near(r.ground_area_acres, 2.4 * fpi * fpi / 43560), "~3,826 acres from the same pencil marks");
});

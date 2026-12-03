// Rectangular duct sheet-metal weight (SMACNA takeoff): value-pin (calc-construction.js).
//
// computeDuctMetalWeight develops the sheet area of a rectangular duct run --
// girth 2 x (width + height) / 12 ft times the run length -- and multiplies by the
// per-gauge sheet weight (lb/ft^2) and a seam/reinforcement factor (~1.15 per
// SMACNA). Only the generic sweeps drove it. The girth-times-length developed-area
// formula and the 24-gauge 1.156 lb/ft^2 and 1.15 seam defaults are authored here
// from the takeoff identity and the galvanized-sheet table, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDuctMetalWeight } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Girth = 2 (width + height) / 12 ft", () => {
  const r = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.156, seam_factor: 1.15 });
  assert.ok(near(r.perimeter_ft, 2 * (24 + 12) / 12), "2 x 36 in / 12 = 6 ft girth");
  assert.ok(near(r.perimeter_ft, 6), "6 ft");
});

test("Developed area = girth x run length", () => {
  const r = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.156, seam_factor: 1.15 });
  assert.ok(near(r.area_sf, 6 * 100), "6 ft x 100 ft = 600 sf");
  assert.ok(near(r.area_sf, 600), "600 sf");
});

test("Weight = area x sheet weight x seam factor", () => {
  const r = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.156, seam_factor: 1.15 });
  assert.ok(near(r.weight_lb, 600 * 1.156 * 1.15), "600 x 1.156 x 1.15");
  assert.ok(near(r.weight_lb, 797.6399999999999), "~798 lb");
});

test("The defaults are 24-gauge 1.156 lb/ft^2 and a 1.15 seam factor", () => {
  const def = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100 });
  const explicit = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.156, seam_factor: 1.15 });
  assert.ok(near(def.weight_lb, explicit.weight_lb), "omitting the gauge and seam uses the defaults");
  assert.ok(near(def.weight_lb, 600 * 1.156 * 1.15), "exactly 1.156 and 1.15");
});

test("Weight is linear in length and in the sheet weight", () => {
  const base = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.156, seam_factor: 1.15 });
  const dblLen = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 200, lb_per_sf: 1.156, seam_factor: 1.15 });
  assert.ok(near(dblLen.weight_lb, 2 * base.weight_lb), "double the run doubles the weight");
  // 20-gauge (1.656) is heavier than 24-gauge (1.156) in exact proportion.
  const heavy = computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 1.656, seam_factor: 1.15 });
  assert.ok(near(heavy.weight_lb / base.weight_lb, 1.656 / 1.156), "weight ratio = sheet-weight ratio");
});

test("A seam factor below 1 and non-positive inputs are refused", () => {
  assert.ok(computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, seam_factor: 0.9 }).error, "seam factor below 1 refused");
  assert.ok(computeDuctMetalWeight({ width_in: 0, height_in: 12, length_ft: 100 }).error, "zero width refused");
  assert.ok(computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 0 }).error, "zero length refused");
  assert.ok(computeDuctMetalWeight({ width_in: 24, height_in: 12, length_ft: 100, lb_per_sf: 0 }).error, "zero sheet weight refused");
});

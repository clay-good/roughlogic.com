// Masonry control-joint layout (NCMA empirical): value-pin (calc-construction.js).
//
// computeMasonryControlJointLayout applies the NCMA empirical guideline: the
// control-joint spacing is the lesser of 1.5 times the wall height and a project
// cap (commonly 25 ft); the wall divides into ceil(length / spacing) panels with
// panels - 1 joints, each panel length / panels long. Only the generic sweeps
// drove it. The 1.5 x height rule and the panel arithmetic are the NCMA values,
// authored here from the guideline, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryControlJointLayout } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Spacing = min(1.5 x height, cap); here 1.5 x 16 = 24 ft governs under the 25 ft cap", () => {
  const r = computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 16, max_spacing_cap_ft: 25 });
  assert.ok(near(r.max_spacing_ft, Math.min(1.5 * 16, 25)), "min(24, 25) = 24 ft");
  assert.ok(near(r.max_spacing_ft, 24), "24 ft");
});

test("The project cap governs for a tall wall", () => {
  const r = computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 20, max_spacing_cap_ft: 25 });
  assert.ok(near(r.max_spacing_ft, Math.min(1.5 * 20, 25)), "min(30, 25) = 25 ft");
  assert.ok(near(r.max_spacing_ft, 25), "25 ft cap, not the 30 ft the height alone allows");
});

test("Panels = ceil(length / spacing); joints = panels - 1", () => {
  const r = computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 16, max_spacing_cap_ft: 25 });
  assert.equal(r.panels, Math.ceil(80 / 24), "ceil(80/24) = ceil(3.33) = 4 panels");
  assert.equal(r.panels, 4, "4 panels");
  assert.equal(r.joints, 4 - 1, "one fewer joint than panels");
  assert.equal(r.joints, 3, "3 joints");
});

test("Panels are evenly distributed and each stays at or under the max spacing", () => {
  const r = computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 16, max_spacing_cap_ft: 25 });
  assert.ok(near(r.panel_length_ft, 80 / 4), "80 / 4 = 20 ft panels");
  assert.ok(near(r.panel_length_ft, 20), "20 ft");
  assert.ok(r.panel_length_ft <= r.max_spacing_ft + 1e-9, "even panel length is within the max spacing");
});

test("A short wall takes a single panel and no joints", () => {
  const r = computeMasonryControlJointLayout({ wall_length_ft: 20, wall_height_ft: 16, max_spacing_cap_ft: 25 });
  assert.equal(r.panels, 1, "20 ft < 24 ft spacing -> one panel");
  assert.equal(r.joints, 0, "no interior joints");
});

test("Spacing scales with 1.5 x the wall height when the height governs", () => {
  const low = computeMasonryControlJointLayout({ wall_length_ft: 200, wall_height_ft: 8, max_spacing_cap_ft: 100 });
  assert.ok(near(low.max_spacing_ft, 1.5 * 8), "8 ft wall -> 12 ft spacing");
  const high = computeMasonryControlJointLayout({ wall_length_ft: 200, wall_height_ft: 16, max_spacing_cap_ft: 100 });
  assert.ok(near(high.max_spacing_ft, 1.5 * 16), "16 ft wall -> 24 ft spacing (double)");
});

test("Non-positive inputs are refused", () => {
  assert.ok(computeMasonryControlJointLayout({ wall_length_ft: 0, wall_height_ft: 16, max_spacing_cap_ft: 25 }).error, "zero length refused");
  assert.ok(computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 0, max_spacing_cap_ft: 25 }).error, "zero height refused");
  assert.ok(computeMasonryControlJointLayout({ wall_length_ft: 80, wall_height_ft: 16, max_spacing_cap_ft: 0 }).error, "zero cap refused");
});

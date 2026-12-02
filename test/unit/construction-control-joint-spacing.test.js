// ACI 302.1R / 360R slab control-joint spacing: value-pin (calc-construction.js).
//
// computeControlJointSpacing applies the slab-on-ground joint rule of thumb: joint
// spacing = min(spacing factor * slab thickness in inches, the cap) in feet, saw-cut
// depth = 1/4 of the slab thickness, the panel grid = ceil(dimension / spacing) each
// way, and the panel aspect ratio (kept under ~1.5:1). Only the generic bounds sweeps
// drove it; no test pinned the values. These are the ACI 302 joint relations, not
// read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeControlJointSpacing } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const EX = { slab_thickness_in: 4, spacing_factor: 2.5, max_spacing_ft: 18, slab_length_ft: 40, slab_width_ft: 24 };

test("Example 4 in slab: 10 ft joints, 1 in cut, a 4x3 near-square grid", () => {
  const r = computeControlJointSpacing(EX);
  assert.ok(near(r.spacing_ft, 10), "spacing = 2.5 * 4 = 10 ft");
  assert.ok(near(r.depth_in, 1.0), "cut depth = 1/4 * 4 = 1.0 in");
  assert.equal(r.panels_long, 4, "ceil(40/10) = 4 panels long");
  assert.equal(r.panels_wide, 3, "ceil(24/10) = 3 panels wide");
  assert.equal(r.panels, 12, "12 panels");
  assert.ok(near(r.aspect, (40 / 4) / (24 / 3)), "aspect = 10/8 = 1.25");
  assert.equal(r.aspect_over, false, "1.25 < 1.5 is fine");
});

test("Spacing is capped: a thick slab hits the maximum", () => {
  // 2.5 * 8 = 20 ft, capped at 18
  const r = computeControlJointSpacing({ ...EX, slab_thickness_in: 8, max_spacing_ft: 18, slab_length_ft: 0, slab_width_ft: 0 });
  assert.ok(near(r.spacing_ft, 18), "min(20, 18) = 18 ft");
  assert.ok(near(r.depth_in, 2.0), "cut depth = 8/4 = 2 in");
});

test("Saw-cut depth is a quarter of the slab thickness", () => {
  assert.ok(near(computeControlJointSpacing({ ...EX, slab_thickness_in: 6 }).depth_in, 1.5), "6 in slab -> 1.5 in cut");
  assert.ok(near(computeControlJointSpacing({ ...EX, slab_thickness_in: 5 }).depth_in, 1.25), "5 in slab -> 1.25 in cut");
});

test("The panel grid rounds up to cover the slab each way", () => {
  const r = computeControlJointSpacing({ ...EX, slab_length_ft: 35, slab_width_ft: 22 });
  assert.equal(r.panels_long, Math.ceil(35 / 10), "ceil(35/10) = 4");
  assert.equal(r.panels_wide, Math.ceil(22 / 10), "ceil(22/10) = 3");
  assert.equal(r.panels, 12, "4 x 3 = 12 panels");
});

test("A long, narrow bay trips the 1.5:1 aspect flag", () => {
  // 40 x 12 at 10 ft spacing: 4 x 2 panels, a = 10, b = 6, aspect = 1.667
  const r = computeControlJointSpacing({ ...EX, slab_length_ft: 40, slab_width_ft: 12 });
  assert.ok(near(r.aspect, (40 / 4) / (12 / 2)), "aspect = 10/6 = 1.667");
  assert.equal(r.aspect_over, true, "over 1.5 -> re-grid");
});

test("Non-positive thickness, factor, and cap are refused", () => {
  assert.ok(computeControlJointSpacing({ ...EX, slab_thickness_in: 0 }).error, "zero thickness refused");
  assert.ok(computeControlJointSpacing({ ...EX, spacing_factor: 0 }).error, "zero spacing factor refused");
  assert.ok(computeControlJointSpacing({ ...EX, max_spacing_ft: 0 }).error, "zero cap refused");
  assert.ok(computeControlJointSpacing({ ...EX, slab_length_ft: -1 }).error, "negative slab dimension refused");
});

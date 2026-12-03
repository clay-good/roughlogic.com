// Door clear width: value-pin (calc-accessibility.js).
//
// computeDoorClearWidth: 2010 ADA 404.2.3 requires a 32 in clear opening, measured between the face
//   of the door open 90 degrees and the stop (so the leaf loses its thickness plus the stop), rising
//   to 36 in where the opening is more than 24 in deep; the 5/8 in latch-side stop projection is an
//   alterations-only exception. 404.2.5 caps the threshold at 1/2 in (3/4 in for an existing/altered
//   beveled threshold). 404.2.6 sets doors-in-series spacing at 48 in plus the swinging door width.
//   Only the generic sweeps drove it. The 32/36 in widths, the estimate (leaf - thickness - 1/2 in
//   stop), and the series rule are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDoorClearWidth } from "../../calc-accessibility.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("36 in leaf, 1.75 in thick -> 33.75 in estimated clear, meets 32 in", () => {
  const r = computeDoorClearWidth({ leaf_width_in: 36, door_thickness_in: 1.75, opening_depth_in: 5, threshold_height_in: 0.5 });
  assert.ok(near(r.estimated_clear_width_in, 33.75), "36 - 1.75 - 0.5");
  assert.equal(r.required_clear_width_in, 32, "ordinary minimum, opening not deep");
  assert.ok(r.clear_width_ok, "33.75 >= 32");
  assert.ok(near(r.leaf_needed_in, 34.25), "32 + 1.75 + 0.5");
});

test("A 32 in leaf nets ~29.75 in and fails; a deep opening demands 36 in", () => {
  const narrow = computeDoorClearWidth({ leaf_width_in: 32, door_thickness_in: 1.75, opening_depth_in: 5, threshold_height_in: 0 });
  assert.ok(near(narrow.estimated_clear_width_in, 29.75), "32 - 1.75 - 0.5");
  assert.ok(!narrow.clear_width_ok, "29.75 < 32");
  const deep = computeDoorClearWidth({ leaf_width_in: 36, door_thickness_in: 1.75, opening_depth_in: 30, threshold_height_in: 0 });
  assert.ok(deep.is_deep && deep.required_clear_width_in === 36, "more than 24 in deep owes 36 in");
});

test("Latch projection is new-construction forbidden; doors in series add the swing width", () => {
  const newc = computeDoorClearWidth({ leaf_width_in: 36, door_thickness_in: 1.75, opening_depth_in: 5, is_alteration: "no", latch_stop_projection_in: 0.5, threshold_height_in: 0 });
  assert.equal(newc.latch_allowance_in, 0, "no latch allowance in new construction");
  assert.ok(near(newc.effective_clear_in, 33.75 - 0.5), "full projection comes off");
  const series = computeDoorClearWidth({ leaf_width_in: 36, opening_depth_in: 5, threshold_height_in: 0, series_spacing_in: 50, series_door_width_in: 36 });
  assert.equal(series.required_series_spacing_in, 84, "48 + 36");
  assert.ok(!series.series_ok, "50 < 84");
});

test("Guards: non-positive leaf/thickness/depth, missing alteration flag", () => {
  assert.ok(computeDoorClearWidth({ leaf_width_in: 0 }).error, "zero leaf refused");
  assert.ok(computeDoorClearWidth({ leaf_width_in: 36, door_thickness_in: 0 }).error, "zero thickness refused");
  assert.ok(computeDoorClearWidth({ leaf_width_in: 36, is_alteration: "x" }).error, "alteration flag must be yes/no");
});

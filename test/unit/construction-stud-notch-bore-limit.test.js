// Wall-stud notch/bore limits (IRC R602.6): value-pin (calc-construction.js).
//
// computeStudNotchBoreLimit returns the IRC R602.6 prescriptive limits on the
// actual stud width: a notch may not exceed 25% of the width in a bearing/exterior
// wall or 40% in a nonbearing wall; a bored hole may not exceed 40% in a single
// exterior/bearing stud or 60% in any (nonbearing, or a doubled bearing) stud; and
// the hole edge must stay at least 5/8 in from the stud edge. Only the generic
// sweeps drove it. Every percentage and the 5/8 in edge are the IRC R602.6 values,
// authored here from the code text, not read from the module.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeStudNotchBoreLimit } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2x6 (5.5 in): 25% notch, 40% nonbearing notch, 40%/60% bore", () => {
  const r = computeStudNotchBoreLimit({ stud_width_in: 5.5 });
  assert.ok(near(r.notch_max_bearing_in, 0.25 * 5.5), "bearing notch = 25% = 1.375 in");
  assert.ok(near(r.notch_max_bearing_in, 1.375), "1.375 in");
  assert.ok(near(r.notch_max_nonbearing_in, 0.40 * 5.5), "nonbearing notch = 40% = 2.2 in");
  assert.ok(near(r.notch_max_nonbearing_in, 2.2), "2.2 in");
  assert.ok(near(r.bore_single_max_in, 0.40 * 5.5), "single-stud bore = 40% = 2.2 in");
  assert.ok(near(r.bore_doubled_max_in, 0.60 * 5.5), "doubled/nonbearing bore = 60% = 3.3 in");
  assert.ok(near(r.bore_doubled_max_in, 3.3), "3.3 in");
});

test("2x4 (3.5 in): same percentages on the narrower stud", () => {
  const r = computeStudNotchBoreLimit({ stud_width_in: 3.5 });
  assert.ok(near(r.notch_max_bearing_in, 0.25 * 3.5), "25% = 0.875 in");
  assert.ok(near(r.notch_max_bearing_in, 0.875), "0.875 in");
  assert.ok(near(r.notch_max_nonbearing_in, 0.40 * 3.5), "40% = 1.4 in");
  assert.ok(near(r.bore_single_max_in, 0.40 * 3.5), "40% single bore = 1.4 in");
  assert.ok(near(r.bore_doubled_max_in, 0.60 * 3.5), "60% = 2.1 in");
});

test("The hole edge must stay at least 5/8 in (0.625 in) from the stud edge", () => {
  const r = computeStudNotchBoreLimit({ stud_width_in: 5.5 });
  assert.ok(near(r.edge_min_in, 0.625), "5/8 in minimum edge");
  // The edge minimum is a fixed clearance, not a percentage of width.
  const narrow = computeStudNotchBoreLimit({ stud_width_in: 3.5 });
  assert.ok(near(narrow.edge_min_in, 0.625), "same 5/8 in on a 2x4");
});

test("Bearing notch is stricter than nonbearing; single bore is stricter than doubled", () => {
  const r = computeStudNotchBoreLimit({ stud_width_in: 5.5 });
  assert.ok(r.notch_max_bearing_in < r.notch_max_nonbearing_in, "25% < 40% notch");
  assert.ok(r.bore_single_max_in < r.bore_doubled_max_in, "40% < 60% bore");
  // Nonbearing notch and single-stud bore share the 40% limit.
  assert.ok(near(r.notch_max_nonbearing_in, r.bore_single_max_in), "both 40% of the width");
});

test("All limits scale linearly with the stud width", () => {
  const six = computeStudNotchBoreLimit({ stud_width_in: 5.5 });
  const twelve = computeStudNotchBoreLimit({ stud_width_in: 11.0 });
  assert.ok(near(twelve.notch_max_bearing_in, 2 * six.notch_max_bearing_in), "double width doubles the notch limit");
  assert.ok(near(twelve.bore_doubled_max_in, 2 * six.bore_doubled_max_in), "and the bore limit");
});

test("A non-positive stud width is refused", () => {
  assert.ok(computeStudNotchBoreLimit({ stud_width_in: 0 }).error, "zero width refused");
  assert.ok(computeStudNotchBoreLimit({ stud_width_in: -5.5 }).error, "negative width refused");
});

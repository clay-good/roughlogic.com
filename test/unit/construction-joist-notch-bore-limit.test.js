// IRC R502.8.1 sawn-lumber joist notch/bore limits: value-pin (calc-construction.js).
//
// computeJoistNotchBoreLimit returns the prescriptive limits on the ACTUAL joist
// depth D: end notch <= D/4, a top/bottom notch <= D/6 deep and <= D/3 long, a bored
// hole <= D/3 in diameter, and the hole edge >= 2 in from an edge (a fixed minimum).
// Only the generic bounds sweeps drove it; no test pinned the values. These are the
// IRC R502.8.1 fractions, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeJoistNotchBoreLimit } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2x10 joist (D = 9.25 in): D/4 end notch, D/6 notch, D/3 length and bore", () => {
  const r = computeJoistNotchBoreLimit({ joist_depth_in: 9.25 });
  assert.ok(near(r.end_notch_max_in, 9.25 / 4), "end notch <= D/4 = 2.3125 in");
  assert.ok(near(r.notch_depth_max_in, 9.25 / 6), "notch depth <= D/6 = 1.5417 in");
  assert.ok(near(r.notch_length_max_in, 9.25 / 3), "notch length <= D/3 = 3.0833 in");
  assert.ok(near(r.bore_dia_max_in, 9.25 / 3), "bore diameter <= D/3 = 3.0833 in");
  assert.equal(r.bore_edge_min_in, 2, "hole edge >= 2 in");
});

test("2x12 joist (D = 11.25 in) scales every limit linearly", () => {
  const r = computeJoistNotchBoreLimit({ joist_depth_in: 11.25 });
  assert.ok(near(r.end_notch_max_in, 11.25 / 4), "end notch 2.8125 in");
  assert.ok(near(r.notch_depth_max_in, 11.25 / 6), "notch depth 1.875 in");
  assert.ok(near(r.notch_length_max_in, 11.25 / 3), "notch length 3.75 in");
  assert.ok(near(r.bore_dia_max_in, 11.25 / 3), "bore 3.75 in");
});

test("The notch length and the bore diameter share the D/3 limit", () => {
  const r = computeJoistNotchBoreLimit({ joist_depth_in: 9.25 });
  assert.ok(near(r.notch_length_max_in, r.bore_dia_max_in), "both are D/3");
  // and the end notch (D/4) is shallower than the bore limit (D/3)
  assert.ok(r.end_notch_max_in < r.bore_dia_max_in, "D/4 < D/3");
  assert.ok(r.notch_depth_max_in < r.end_notch_max_in, "D/6 < D/4");
});

test("The hole-edge minimum is a fixed 2 in, independent of depth", () => {
  assert.equal(computeJoistNotchBoreLimit({ joist_depth_in: 7.25 }).bore_edge_min_in, 2, "2x8 -> 2 in edge");
  assert.equal(computeJoistNotchBoreLimit({ joist_depth_in: 11.25 }).bore_edge_min_in, 2, "2x12 -> 2 in edge");
});

test("Every limit is linear in the joist depth", () => {
  const small = computeJoistNotchBoreLimit({ joist_depth_in: 5 });
  const big = computeJoistNotchBoreLimit({ joist_depth_in: 10 });
  assert.ok(near(big.end_notch_max_in, 2 * small.end_notch_max_in), "double depth -> double end notch");
  assert.ok(near(big.bore_dia_max_in, 2 * small.bore_dia_max_in), "double depth -> double bore");
});

test("A non-positive joist depth is refused", () => {
  assert.ok(computeJoistNotchBoreLimit({ joist_depth_in: 0 }).error, "zero depth refused");
  assert.ok(computeJoistNotchBoreLimit({ joist_depth_in: -9.25 }).error, "negative depth refused");
});

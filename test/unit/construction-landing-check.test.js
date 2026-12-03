// IRC R311 stair / door landing check: value-pin (calc-construction.js).
//
// computeLandingCheck screens a landing: depth in the direction of travel >= the
// minimum (36 in default), width >= the served flight or door width, and, at a
// door only, the floor no more than the maximum below the threshold (1.5 in
// default). It reports the smallest compliant area (minD*flight/144) and the
// provided area. Only the generic bounds sweeps drove it; no test pinned the
// values. These figures are the IRC landing minimums, not read from the
// calculator.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeLandingCheck } from "../../calc-construction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Door landing: 36 in depth, width >= door, threshold drop <= 1.5 in", () => {
  const r = computeLandingCheck({ landing_depth_in: 36, landing_width_in: 36, flight_width_in: 36, threshold_drop_in: 1.5, kind: "door" });
  assert.equal(r.depth_ok, true, "36 in meets the 36 in depth");
  assert.equal(r.width_ok, true, "36 in meets the 36 in door width");
  assert.equal(r.drop_ok, true, "1.5 in is at the threshold limit");
  assert.equal(r.passes, true);
  const deepDrop = computeLandingCheck({ landing_depth_in: 36, landing_width_in: 36, flight_width_in: 36, threshold_drop_in: 2, kind: "door" });
  assert.equal(deepDrop.drop_ok, false, "2 in exceeds the 1.5 in threshold drop");
  assert.ok(near(deepDrop.drop_excess_in, 0.5), "over by 0.5 in");
});

test("Stair landing has no threshold-drop test (drop_ok null)", () => {
  const r = computeLandingCheck({ landing_depth_in: 36, landing_width_in: 40, flight_width_in: 36, kind: "stair" });
  assert.equal(r.drop_ok, null, "the drop rule applies only at a door");
  assert.equal(r.passes, true, "depth and width alone govern a stair landing");
});

test("Width must be at least the served flight/door width", () => {
  const narrow = computeLandingCheck({ landing_depth_in: 36, landing_width_in: 34, flight_width_in: 40, kind: "stair" });
  assert.equal(narrow.width_ok, false, "34 in landing < 40 in flight");
  assert.ok(near(narrow.width_deficit_in, 6), "short by 6 in");
});

test("Area alone does not settle it: enough area can still fail on depth", () => {
  // 30 in deep x 50 in wide = 10.4 sq ft > the 9 sq ft minimum, but 30 < 36 depth.
  const r = computeLandingCheck({ landing_depth_in: 30, landing_width_in: 50, flight_width_in: 36, kind: "stair" });
  assert.ok(near(r.provided_area_sf, 30 * 50 / 144), "provided = 10.42 sq ft");
  assert.ok(near(r.min_landing_area_sf, 36 * 36 / 144), "minimum = 9 sq ft");
  assert.ok(r.provided_area_sf > r.min_landing_area_sf, "more area than the minimum");
  assert.equal(r.depth_ok, false, "but 30 in < 36 in depth");
  assert.ok(near(r.depth_deficit_in, 6), "short by 6 in on depth");
  assert.equal(r.passes, false, "fails despite the larger area");
});

test("Minimum landing area = minD * flight / 144", () => {
  const r = computeLandingCheck({ landing_depth_in: 48, landing_width_in: 48, flight_width_in: 44, kind: "stair", min_depth_in: 36 });
  assert.ok(near(r.min_landing_area_sf, 36 * 44 / 144), "min area tracks the flight width");
  assert.ok(near(r.provided_area_sf, 48 * 48 / 144), "provided = 16 sq ft");
});

test("Bad kind, non-positive dimensions, and a negative drop are refused", () => {
  assert.ok(computeLandingCheck({ landing_depth_in: 36, landing_width_in: 36, flight_width_in: 36, kind: "ramp" }).error, "bad kind refused");
  assert.ok(computeLandingCheck({ landing_depth_in: 0, landing_width_in: 36, flight_width_in: 36, kind: "stair" }).error, "zero depth refused");
  assert.ok(computeLandingCheck({ landing_depth_in: 36, landing_width_in: 36, flight_width_in: 36, threshold_drop_in: -1, kind: "door" }).error, "negative drop refused");
});

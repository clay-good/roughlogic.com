// Handrail geometry: value-pin (calc-accessibility.js).
//
// computeHandrailGeometry: 2010 ADA 505 sets the gripping-surface top at 34 in to 38 in (505.4), a
//   1-1/2 in minimum clearance (505.5), a circular diameter of 1-1/4 in to 2 in (505.7.1) or a
//   non-circular 4 in-6-1/4 in perimeter with a 2-1/4 in max cross-section (505.7.2). Extensions are
//   asymmetric: 12 in at the top of a stair, but at the bottom the slope-extension equals ONE tread
//   depth (505.10), while a ramp takes a flat 12 in at both ends. Only the generic sweeps drove it.
//   The height window, the grip window, and the asymmetric extensions are authored here from the
//   standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeHandrailGeometry } from "../../calc-accessibility.js";

test("36 in height / 1.5 in clearance ok; a 2.5 in circular rail is too fat", () => {
  const r = computeHandrailGeometry({ rail_height_in: 36, clearance_in: 1.5, grip_shape: "circular", diameter_in: 2.5, flight_type: "stair", tread_depth_in: 11, top_extension_in: 12, bottom_extension_in: 11 });
  assert.ok(r.height_ok, "36 in is within 34-38");
  assert.ok(r.clearance_ok, "1.5 in meets the minimum");
  assert.ok(!r.diameter_ok && r.diameter_too_fat, "2.5 in > 2 in max");
  assert.ok(!r.passes, "fat grip fails the set");
});

test("A rail can be too high; the stair bottom extension equals one tread depth", () => {
  const high = computeHandrailGeometry({ rail_height_in: 39, clearance_in: 1.5, grip_shape: "circular", diameter_in: 1.5, flight_type: "stair", tread_depth_in: 11, top_extension_in: 12, bottom_extension_in: 11 });
  assert.ok(high.height_too_high && !high.height_ok, "39 in > 38 in max");
  const stair = computeHandrailGeometry({ rail_height_in: 36, clearance_in: 1.5, grip_shape: "circular", diameter_in: 1.5, flight_type: "stair", tread_depth_in: 13, top_extension_in: 12, bottom_extension_in: 12 });
  assert.equal(stair.required_bottom_extension_in, 13, "one tread depth, not a flat 12");
  assert.ok(!stair.bottom_ok, "12 in < 13 in required");
});

test("A ramp takes a flat 12 in at both ends", () => {
  const ramp = computeHandrailGeometry({ rail_height_in: 36, clearance_in: 1.5, grip_shape: "circular", diameter_in: 1.5, flight_type: "ramp", top_extension_in: 12, bottom_extension_in: 12 });
  assert.equal(ramp.required_top_extension_in, 12);
  assert.equal(ramp.required_bottom_extension_in, 12, "ramp bottom is a flat 12, not a tread depth");
  assert.ok(ramp.passes);
});

test("Guards: non-positive height, circular needs a diameter, stair needs a tread", () => {
  assert.ok(computeHandrailGeometry({ rail_height_in: 0 }).error, "zero height refused");
  assert.ok(computeHandrailGeometry({ rail_height_in: 36, grip_shape: "circular", diameter_in: 0 }).error, "circular needs a diameter");
  assert.ok(computeHandrailGeometry({ rail_height_in: 36, grip_shape: "circular", diameter_in: 1.5, flight_type: "stair", tread_depth_in: 0 }).error, "stair needs a tread depth");
});

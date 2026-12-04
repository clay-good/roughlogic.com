// Fixture clearance screen (IPC 405.3.1): value-pin (calc-plumbingcode.js).
//
// computeFixtureClearanceCheck: 405.3.1 sets 15 in from a fixture centerline to any side obstruction,
//   30 in center-to-center between adjacent fixtures, and 21 in of clearance in front; a floor-mounted
//   water-closet compartment is >= 30 in wide by >= 60 in deep. A row of n fixtures needs
//   2*side + (n-1)*center of wall-to-wall width. Thresholds authored from IPC 405.3.1, not the code.
//   Only the generic sweeps drove it.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFixtureClearanceCheck as compute } from "../../calc-plumbingcode.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("all four minimums met passes", () => {
  const r = compute({ center_to_left_in: 15, center_to_right_in: 18, front_clearance_in: 21, adjacent_center_in: 30, fixture_count: 1 });
  assert.equal(r.left_ok, true, "15 >= 15");
  assert.equal(r.right_ok, true, "18 >= 15");
  assert.equal(r.front_ok, true, "21 >= 21");
  assert.equal(r.center_ok, true, "30 >= 30");
  assert.equal(r.passes, true);
});

test("side clearance under 15 in fails", () => {
  const r = compute({ center_to_left_in: 13, center_to_right_in: 18, front_clearance_in: 21 });
  assert.equal(r.left_ok, false, "13 < 15");
  assert.ok(near(r.side_deficit_in, 2), "15 - 13");
  assert.equal(r.passes, false);
});

test("front clearance under 21 in fails", () => {
  const r = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 18 });
  assert.equal(r.front_ok, false, "18 < 21");
  assert.ok(near(r.front_deficit_in, 3), "21 - 18");
  assert.equal(r.passes, false);
});

test("adjacent fixtures under 30 in center-to-center fail", () => {
  const r = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 21, adjacent_center_in: 28 });
  assert.equal(r.has_adjacent, true);
  assert.equal(r.center_ok, false, "28 < 30");
  assert.ok(near(r.center_deficit_in, 2), "30 - 28");
  assert.equal(r.passes, false);
});

test("row width: two fixtures need 60 in, three need 90 in", () => {
  const two = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 21, fixture_count: 2 });
  assert.equal(two.min_row_width_in, 60, "2*15 + 1*30");
  const three = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 21, fixture_count: 3 });
  assert.equal(three.min_row_width_in, 90, "2*15 + 2*30");
  assert.equal(three.min_alcove_depth_in, 21, "front minimum");
});

test("a water-closet compartment is 30 in wide by 60 in deep", () => {
  const ok = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 21, compartment_width_in: 30, compartment_depth_in: 60 });
  assert.equal(ok.is_compartment, true);
  assert.equal(ok.compartment_width_ok, true, "30 >= 30");
  assert.equal(ok.compartment_depth_ok, true, "60 >= 60");
  assert.equal(ok.passes, true);
  const shallow = compute({ center_to_left_in: 15, center_to_right_in: 15, front_clearance_in: 21, compartment_width_in: 30, compartment_depth_in: 58 });
  assert.equal(shallow.compartment_depth_ok, false, "58 < 60");
  assert.equal(shallow.passes, false);
});

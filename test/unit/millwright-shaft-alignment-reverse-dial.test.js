// Reverse-dial shaft alignment: value-pin (calc-millwright.js).
//
// computeShaftAlignmentReverseDial: movable-shaft position +TIR_A/2 at plane A, -TIR_B/2 at plane B,
//   slope = (y_B - y_A)/spacing, move at a foot = -(y_A + slope * distance from A). Only the generic
//   sweeps drove it. Values authored from the reverse-dial relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShaftAlignmentReverseDial as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("TIR_A -0.014, TIR_B +0.022 over 10 in; feet at 6 and 24, coupling at 5", () => {
  const r = compute({ tir_a_in: -0.014, tir_b_in: 0.022, plane_spacing_in: 10, front_foot_distance_in: 6, rear_foot_distance_in: 24, coupling_center_distance_in: 5 });
  const ya = -0.014 / 2, yb = -0.022 / 2;      // each indicator reads the OTHER shaft
  const slope = (yb - ya) / 10;
  const at = (L) => ya + slope * L;
  assert.ok(near(r.offset_a_in, ya), "y_A = +TIR_A/2 = -0.007");
  assert.ok(near(r.offset_b_in, yb), "y_B = -TIR_B/2 = -0.011");
  assert.ok(near(r.slope_in_per_in, slope), "slope -0.0004 in/in");
  assert.ok(near(r.front_move_in, -at(6)), "raise front 9.4 mils");
  assert.ok(near(r.rear_move_in, -at(24)), "raise rear 16.6 mils");
  assert.ok(near(r.coupling_center_offset_in, at(5)), "centerline at coupling -0.009 in");
});

test("Guards: non-positive plane spacing, foot order", () => {
  assert.ok(compute({ tir_a_in: 0, tir_b_in: 0, plane_spacing_in: 0, front_foot_distance_in: 6, rear_foot_distance_in: 24 }).error, "zero spacing");
  assert.ok(compute({ tir_a_in: 0, tir_b_in: 0, plane_spacing_in: 10, front_foot_distance_in: 24, rear_foot_distance_in: 6 }).error, "rear must exceed front");
});

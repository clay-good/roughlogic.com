// Rim-and-face shaft alignment: value-pin (calc-millwright.js).
//
// computeShaftAlignmentRimFace: offset = rim TIR / 2 (the rim reads twice the offset), angularity =
//   face TIR / the swept diameter, and the move at a foot = offset + angularity * the foot distance.
//   Only the generic sweeps drove it. Values authored from the rim-and-face relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeShaftAlignmentRimFace as compute } from "../../calc-millwright.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("rim -0.020, face +0.006 on a 6 in sweep, feet at 8 and 20 in", () => {
  const r = compute({ rim_tir_in: -0.020, face_tir_in: 0.006, face_diameter_in: 6, front_foot_distance_in: 8, rear_foot_distance_in: 20 });
  const offset = -0.020 / 2;             // rim reads twice the offset
  const ang = 0.006 / 6;                 // face TIR / swept diameter
  assert.ok(near(r.offset_in, offset), "offset = rim/2 = -0.010 in");
  assert.ok(near(r.angularity_in_per_in, ang), "angularity = 0.001 in/in");
  assert.ok(near(r.front_move_in, offset + ang * 8), "front -0.002 in");
  assert.ok(near(r.rear_move_in, offset + ang * 20), "rear +0.010 in");
  assert.ok(near(r.foot_move_difference_in, (offset + ang * 20) - (offset + ang * 8)), "difference 0.012 in IS the angle");
});

test("A pure offset (zero face TIR) moves both feet equally", () => {
  const r = compute({ rim_tir_in: 0.010, face_tir_in: 0, face_diameter_in: 6, front_foot_distance_in: 8, rear_foot_distance_in: 20 });
  assert.ok(near(r.front_move_in, 0.005), "both at offset 0.005");
  assert.ok(near(r.rear_move_in, 0.005));
  assert.ok(near(r.foot_move_difference_in, 0), "no angle, no difference");
});

test("Guards: non-positive swept diameter or foot order", () => {
  assert.ok(compute({ rim_tir_in: 0, face_tir_in: 0, face_diameter_in: 0, front_foot_distance_in: 8, rear_foot_distance_in: 20 }).error, "zero diameter");
  assert.ok(compute({ rim_tir_in: 0, face_tir_in: 0, face_diameter_in: 6, front_foot_distance_in: 20, rear_foot_distance_in: 8 }).error, "rear must be further");
});

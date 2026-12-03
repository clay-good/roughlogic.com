// Turning and clear floor space: value-pin (calc-accessibility.js).
//
// computeTurningAndClearFloorSpace: 2010 ADA 305.3 sets clear floor space at 30 x 48 in, oriented by
//   approach (forward puts the 48 in toward the element). 305.7 alcoves: a forward nook deeper than
//   24 in must be 36 in wide, a parallel nook deeper than 15 in must be 60 in wide. 304.3 turning
//   space is a 60 in circle or a T in a 60 in square (36 in arms, 12 in arm clear, 24 in base clear).
//   Only the generic sweeps drove it. The 30x48, the alcove triggers/widths, and the turning
//   geometry are authored here from the standard, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTurningAndClearFloorSpace } from "../../calc-accessibility.js";

test("Forward CFS is 30 wide x 48 deep; the same space turned 90 degrees fails the orientation", () => {
  const ok = computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", turning_type: "none" });
  assert.ok(ok.cfs_depth_ok && ok.cfs_width_ok && ok.cfs_oriented_ok, "48 deep, 30 wide for a forward approach");
  const rotated = computeTurningAndClearFloorSpace({ cfs_width_in: 48, cfs_depth_in: 30, approach: "forward", turning_type: "none" });
  assert.ok(rotated.cfs_size_ok && !rotated.cfs_oriented_ok, "big enough but turned the wrong way");
});

test("Alcove width depends on approach: forward > 24 in -> 36 in; parallel > 15 in -> 60 in", () => {
  const fwd = computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", alcove_depth_in: 30, turning_type: "none" });
  assert.ok(fwd.is_alcove && fwd.required_alcove_width_in === 36, "forward alcove is 36 in wide");
  assert.ok(!fwd.alcove_width_ok, "30 in < 36 in");
  const par = computeTurningAndClearFloorSpace({ cfs_width_in: 48, cfs_depth_in: 30, approach: "parallel", alcove_depth_in: 20, turning_type: "none" });
  assert.ok(par.is_alcove && par.required_alcove_width_in === 60, "parallel alcove is 60 in wide");
});

test("Turning space: a 60 in circle, or a T in a 60 in square", () => {
  const circle = computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", turning_type: "circular", turning_diameter_in: 60 });
  assert.ok(circle.turning_ok, "60 in circle");
  const small = computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", turning_type: "circular", turning_diameter_in: 59 });
  assert.ok(!small.turning_ok && Math.abs(small.circle_deficit_in - 1) < 1e-9, "59 in is 1 short");
  const t = computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", turning_type: "t-shaped", t_square_in: 60, t_arm_width_in: 36, t_arm_clear_in: 12, t_base_clear_in: 24 });
  assert.ok(t.t_square_ok && t.t_arm_width_ok && t.t_arm_clear_ok && t.t_base_clear_ok && t.turning_ok, "T within a 60 in square");
});

test("Guards: bad approach/type, non-positive CFS, circular needs a diameter", () => {
  assert.ok(computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "diagonal", turning_type: "none" }).error, "approach must be forward/parallel");
  assert.ok(computeTurningAndClearFloorSpace({ cfs_width_in: 0, cfs_depth_in: 48, approach: "forward", turning_type: "none" }).error, "zero width refused");
  assert.ok(computeTurningAndClearFloorSpace({ cfs_width_in: 30, cfs_depth_in: 48, approach: "forward", turning_type: "circular", turning_diameter_in: 0 }).error, "circle needs a diameter");
});

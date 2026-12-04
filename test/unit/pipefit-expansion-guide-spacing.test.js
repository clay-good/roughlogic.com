// Expansion-joint guide placement (EJMA 4D/14D): value-pin (calc-pipefit.js).
//
// computeExpansionGuideSpacing: first guide within d1_mult * OD of the joint, second within d2_mult * OD
//   of the first; guide 2 from the joint = first + second. Only the generic sweeps drove it. Values
//   authored from the EJMA 4D/14D rule, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeExpansionGuideSpacing as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.5 in pipe, 4D / 14D", () => {
  const r = compute({ pipe_od_in: 4.5, d1_mult: 4, d2_mult: 14 });
  assert.ok(near(r.first_guide_in, 4 * 4.5), "first guide 18 in");
  assert.ok(near(r.second_guide_in, 14 * 4.5), "second guide 63 in");
  assert.ok(near(r.guide2_from_joint_in, 4 * 4.5 + 14 * 4.5), "81 in from the joint");
  assert.ok(near(r.first_guide_ft, 18 / 12), "feet conversion");
});

test("Guards: non-positive OD, multiplier", () => {
  assert.ok(compute({ pipe_od_in: 0, d1_mult: 4, d2_mult: 14 }).error, "zero OD");
  assert.ok(compute({ pipe_od_in: 4.5, d1_mult: 0, d2_mult: 14 }).error, "zero multiplier");
});

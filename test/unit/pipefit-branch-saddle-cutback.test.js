// Branch saddle cutback template: value-pin (calc-pipefit.js).
//
// computeBranchSaddleCutback: cylinder intersection cutback(theta) = R - sqrt(R^2 - (r sin theta)^2),
//   r = branch OD/2, R = run OD/2; the max is at 90 degrees. Only the generic sweeps drove it. Values
//   authored from the cylinder-intersection geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeBranchSaddleCutback as compute } from "../../calc-pipefit.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4.5 in branch on 8.625 in run, 6 stations", () => {
  const r = compute({ branch_od_in: 4.5, run_od_in: 8.625, stations: 6 });
  const rr = 4.5 / 2, R = 8.625 / 2;
  assert.ok(near(r.r_in, rr), "branch radius");
  assert.ok(near(r.R_in, R), "run radius");
  assert.ok(near(r.max_cutback_in, R - Math.sqrt(R * R - rr * rr)), "max cutback 0.633 in");
  assert.equal(r.ordinates.length, 7, "6 stations -> 7 ordinates");
  assert.ok(near(r.ordinates[0].cutback_in, 0), "zero cutback at 0 degrees");
  assert.ok(near(r.ordinates[6].cutback_in, r.max_cutback_in), "max at 90 degrees");
});

test("Guards: branch larger than run, non-positive OD", () => {
  assert.ok(compute({ branch_od_in: 10, run_od_in: 8.625 }).error, "branch must be <= run");
  assert.ok(compute({ branch_od_in: 0, run_od_in: 8.625 }).error, "zero branch OD");
});

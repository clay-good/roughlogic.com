import { test } from "node:test";
import assert from "node:assert/strict";
import { computeMultiBendFlatPattern } from "../../calc-construction.js";

// Sheet-metal developed length for a multi-bend part. Expected values authored
// from the published relation, NOT read from the code:
//   total deduction = n_bends * bend-deduction
//   flat blank      = mold-line length - total deduction
// (each bend pulls material out of the blank).
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("flat = mold line - n_bends x BD (10 in, 3 bends, 0.5 in BD -> 8.5 in)", () => {
  const r = computeMultiBendFlatPattern({ mold_line_in: 10, n_bends: 3, bd_in: 0.5 });
  assert.ok(near(r.total_deduction_in, 3 * 0.5));
  assert.ok(near(r.flat_in, 10 - 3 * 0.5));
  assert.ok(near(r.flat_in, 8.5));
});

test("guards: positive mold line, whole positive bend count, deduction within length", () => {
  assert.ok(computeMultiBendFlatPattern({ mold_line_in: 0, n_bends: 2, bd_in: 0.5 }).error);
  assert.ok(computeMultiBendFlatPattern({ mold_line_in: 10, n_bends: 2.5, bd_in: 0.5 }).error);
  assert.ok(computeMultiBendFlatPattern({ mold_line_in: 10, n_bends: 0, bd_in: 0.5 }).error);
  // total deduction exceeding the mold line is rejected.
  assert.ok(computeMultiBendFlatPattern({ mold_line_in: 1, n_bends: 3, bd_in: 0.5 }).error);
});

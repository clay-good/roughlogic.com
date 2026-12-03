// Segmental retaining-wall block takeoff: value-pin (calc-finish.js).
//
// computeRetainingWallBlock: buried depth = max(exposed_ft x 1 in/ft, one course); total height = exposed x
//   12 + buried; courses = ceil(total height / block height); blocks per row = ceil(wall x 12 / block
//   length); total = courses x blocks per row. Only the generic sweeps drove it. The takeoff is authored
//   here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRetainingWallBlock as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("30 ft wall, 3 ft exposed, 18x8 in blocks -> 8 in buried, 6 courses, 20/row, 120 blocks", () => {
  const r = compute({ wall_length_ft: 30, exposed_height_ft: 3, block_length_in: 18, block_height_in: 8 });
  // buried = max(3 x 1, 8) = 8 in (one course); total = 36 + 8 = 44 in
  assert.equal(r.courses, Math.ceil((3 * 12 + 8) / 8 - 1e-9), "6 courses incl. the buried base");
  assert.equal(r.blocks_per_row, Math.ceil(30 * 12 / 18 - 1e-9), "20 blocks per row");
  assert.equal(r.total_blocks, 6 * 20, "courses x per row = 120");
  assert.equal(r.cap_blocks, 20, "one cap row = blocks per row");
  assert.equal(r.over_4ft, false, "3 ft exposed is under the 4 ft engineering trigger");
});

test("A wall over 4 ft exposed flags the engineering trigger", () => {
  const r = compute({ wall_length_ft: 30, exposed_height_ft: 5, block_length_in: 18, block_height_in: 8 });
  assert.equal(r.over_4ft, true, "5 ft exposed needs an engineered design");
});

test("Guards: non-positive wall run, exposed height, or block dimensions", () => {
  assert.ok(compute({ wall_length_ft: 0, exposed_height_ft: 3 }).error, "zero run refused");
  assert.ok(compute({ wall_length_ft: 30, exposed_height_ft: 0 }).error, "zero exposed height refused");
  assert.ok(compute({ wall_length_ft: 30, exposed_height_ft: 3, block_length_in: 0 }).error, "zero block length refused");
});

// SRW geogrid vertical spacing limit: value-pin (calc-finish.js).
//
// computeSrwGeogridSpacing: the governing spacing limit is the most restrictive of twice the block depth,
//   32 in absolute, 2.7 ft (AASHTO), and the suggested maximum (NCMA); courses per layer = floor(limit /
//   block height). Only the generic sweeps drove it. The three-standard limit is authored here, not read.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSrwGeogridSpacing as compute } from "../../calc-finish.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 ft wall, 9 in deep block, 8 in high, 24 in suggested -> 18 in limit (twice depth), 2 courses/layer", () => {
  const r = compute({ wall_height_ft: 8, block_depth_in: 9, block_height_in: 8, base_course_buried_in: 0, ncma_suggested_max_in: 24, grid_length_basis: 0.6 });
  assert.ok(near(r.twice_depth_in, 2 * 9), "twice the block depth = 18 in");
  assert.ok(near(r.spacing_limit_in, Math.min(2 * 9, 32, 2.7 * 12, 24)), "most restrictive of the four = 18 in");
  assert.equal(r.courses_per_layer, Math.floor(18 / 8 + 1e-9), "floor(18/8) = 2 courses between layers");
  assert.ok(/twice the block depth/.test(r.governing_rule), "names the governing rule");
});

test("A deeper block lets the 2.7 ft (32.4 in) ceiling govern instead of twice-depth", () => {
  const r = compute({ wall_height_ft: 8, block_depth_in: 18, block_height_in: 8, ncma_suggested_max_in: 32 });
  assert.ok(near(r.spacing_limit_in, Math.min(2 * 18, 32, 2.7 * 12, 32)), "twice-depth 36 > 32.4 ceiling, so 32.4 governs");
  assert.ok(r.spacing_limit_in < 2 * 18, "the ceiling cuts below twice the depth");
});

test("Guards: non-positive height/depth/block height, suggested over 32, basis out of [0.4,1.2]", () => {
  assert.ok(compute({ wall_height_ft: 0, block_depth_in: 9, block_height_in: 8 }).error, "zero wall height refused");
  assert.ok(compute({ wall_height_ft: 8, block_depth_in: 9, block_height_in: 8, ncma_suggested_max_in: 40 }).error, "suggested > 32 refused");
  assert.ok(compute({ wall_height_ft: 8, block_depth_in: 9, block_height_in: 8, grid_length_basis: 0.3 }).error, "basis < 0.4 refused");
});

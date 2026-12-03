// Plant spacing count, square vs triangular grid: value-pin (calc-agriculture.js).
//
// computePlantSpacingCount: square grid plants = ceil(bed area / spacing^2); triangular (staggered
//   60-degree) grid = ceil(bed area / (0.866 x spacing^2)), where 0.866 = sqrt(3)/2 packs ~15% more.
//   Spacing is converted inches to feet. Only the generic sweeps drove it. The grid relations are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePlantSpacingCount as compute } from "../../calc-agriculture.js";

test("200 ft^2 bed at 12 in on-center -> 200 square, 231 triangular", () => {
  const r = compute({ bed_ft2: 200, spacing_in: 12 });
  // s = 1 ft, so square = ceil(200 / 1) = 200, triangular = ceil(200 / 0.866) = 231
  assert.equal(r.square_n, Math.ceil(200 / (1 * 1) - 1e-9), "area / spacing^2 = 200");
  assert.equal(r.triangular_n, Math.ceil(200 / (0.866 * 1 * 1) - 1e-9), "area / (0.866 spacing^2) = 231");
  assert.equal(r.square_n, 200, "200 plants square");
  assert.equal(r.triangular_n, 231, "231 plants triangular");
});

test("Triangular always packs more than square (the sqrt(3)/2 offset)", () => {
  const r = compute({ bed_ft2: 500, spacing_in: 18 });
  const s = 18 / 12;
  assert.equal(r.square_n, Math.ceil(500 / (s * s) - 1e-9), "square count");
  assert.equal(r.triangular_n, Math.ceil(500 / (0.866 * s * s) - 1e-9), "triangular count");
  assert.ok(r.triangular_n > r.square_n, "staggered rows fit more plants");
});

test("Guards: bed area and spacing must be positive", () => {
  assert.ok(compute({ bed_ft2: 0, spacing_in: 12 }).error, "zero bed refused");
  assert.ok(compute({ bed_ft2: 200, spacing_in: 0 }).error, "zero spacing refused");
});

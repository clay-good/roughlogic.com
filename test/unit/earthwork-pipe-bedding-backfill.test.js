// Pipe bedding / embedment / backfill take-off: value-pin (calc-earthwork.js).
//
// computePipeBeddingBackfill: bedding CY = width x (bedding/12) x length / 27; bedding tons = CY x
//   density; the pipe-zone embedment cross-section = width x OD_ft - (pi/4) OD_ft^2 (excludes the pipe
//   volume), embedment CY = area x length / 27; backfill CY = width x cover x length / 27. Only the
//   generic sweeps drove it. The trench cross-sections are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePipeBeddingBackfill } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3 ft trench, 24 in OD, 6 in bedding, 4 ft cover, 100 ft, 1.4 t/cy stone", () => {
  const r = computePipeBeddingBackfill({ trench_width_ft: 3, pipe_od_in: 24, bedding_depth_in: 6, cover_ft: 4, length_ft: 100, stone_density_tcy: 1.4 });
  assert.ok(near(r.bedding_cy, 3 * (6 / 12) * 100 / 27), "bedding CY = width x depth x length / 27");
  assert.ok(near(r.bedding_tons, r.bedding_cy * 1.4), "tons = CY x density");
  const od = 24 / 12;
  assert.ok(near(r.embedment_cy, (3 * od - Math.PI / 4 * od * od) * 100 / 27), "embedment excludes the pipe volume");
  assert.ok(near(r.backfill_cy, 3 * 4 * 100 / 27), "backfill CY = width x cover x length / 27");
});

test("The pipe-zone aggregate excludes the pipe's own circular area", () => {
  const r = computePipeBeddingBackfill({ trench_width_ft: 3, pipe_od_in: 24, bedding_depth_in: 6, cover_ft: 4, length_ft: 100 });
  const od = 2;
  const grossCy = 3 * od * 100 / 27;
  assert.ok(r.embedment_cy < grossCy, "less than the full width x OD prism");
  assert.ok(near(grossCy - r.embedment_cy, (Math.PI / 4 * od * od) * 100 / 27), "the deficit is exactly the pipe volume");
});

test("Guards: non-positive width/OD/length/density, OD not smaller than trench", () => {
  assert.ok(computePipeBeddingBackfill({ trench_width_ft: 0, pipe_od_in: 24, length_ft: 100 }).error, "zero width refused");
  assert.ok(computePipeBeddingBackfill({ trench_width_ft: 3, pipe_od_in: 0, length_ft: 100 }).error, "zero OD refused");
  assert.ok(computePipeBeddingBackfill({ trench_width_ft: 3, pipe_od_in: 24, length_ft: 0 }).error, "zero length refused");
  assert.ok(computePipeBeddingBackfill({ trench_width_ft: 1, pipe_od_in: 24, length_ft: 100 }).error, "OD >= trench width refused");
});

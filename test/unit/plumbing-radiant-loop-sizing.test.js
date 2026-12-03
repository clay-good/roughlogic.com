// Radiant floor loop sizing: value-pin (calc-plumbing.js).
//
// computeRadiantLoopSizing: tube length = floor area x 12 / spacing (in); loops = ceil(tube / max
//   loop); per-loop length = tube / loops; total flow gpm = load / (500 x delta-T); per-loop flow =
//   total / loops. Only the generic sweeps drove it. The 12-in-per-ft spacing math and the 500 x dT
//   flow relation are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRadiantLoopSizing } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("400 ft^2, 9 in spacing, 20,000 Btu/hr, 300 ft max loop, 20 F dT", () => {
  const r = computeRadiantLoopSizing({ floor_area_ft2: 400, spacing_in: 9, load_btuhr: 20000, max_loop_ft: 300, design_dt: 20 });
  assert.ok(near(r.tube_ft, (400 * 12) / 9), "tube = area x 12 / spacing");
  assert.equal(r.loops, 2, "ceil(533.3 / 300)");
  assert.ok(near(r.per_loop_ft, r.tube_ft / 2), "tube / loops");
  assert.ok(near(r.total_gpm, 20000 / (500 * 20)), "load / (500 dT)");
  assert.equal(r.total_gpm, 2);
  assert.equal(r.per_loop_gpm, 1, "total / loops");
});

test("Tighter spacing lays more tube and needs more loops", () => {
  const wide = computeRadiantLoopSizing({ floor_area_ft2: 400, spacing_in: 12, load_btuhr: 20000 });
  const tight = computeRadiantLoopSizing({ floor_area_ft2: 400, spacing_in: 6, load_btuhr: 20000 });
  assert.ok(tight.tube_ft > wide.tube_ft && tight.loops >= wide.loops, "tighter -> more tube & loops");
});

test("Guards: non-positive area/spacing/load/dT", () => {
  assert.ok(computeRadiantLoopSizing({ floor_area_ft2: 0, spacing_in: 9, load_btuhr: 20000 }).error, "zero area refused");
  assert.ok(computeRadiantLoopSizing({ floor_area_ft2: 400, spacing_in: 0, load_btuhr: 20000 }).error, "zero spacing refused");
  assert.ok(computeRadiantLoopSizing({ floor_area_ft2: 400, spacing_in: 9, load_btuhr: 20000, design_dt: 0 }).error, "zero dT refused");
});

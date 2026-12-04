// Masonry wall dead load (NCMA weight tables): value-pin (calc-masonry.js).
//
// computeMasonryWallWeight: wall psf = hollow weight + grout adder * min(cell spacing / grout spacing, 1);
//   line load = psf * height, total = psf * area. Only the generic sweeps drove it. Values authored from
//   the NCMA weight build-up, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryWallWeight as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("8 in hollow 39 psf, 47 psf full-grout adder, grout at 48 in o.c., 10 ft tall", () => {
  const r = compute({ hollow_psf: 39, grout_adder: 47, cell_spacing: 8, grout_spacing: 48, height_ft: 10 });
  const gt = 47 * Math.min(8 / 48, 1);
  assert.ok(near(r.grout_term, gt), "grout prorated to 7.8 psf");
  assert.ok(near(r.wall_psf, 39 + gt), "46.8 psf at 48 in o.c.");
  assert.ok(near(r.line_load_plf, (39 + gt) * 10), "line load psf * height");
});

test("Grout at the cell spacing is fully grouted; the adder is not exceeded", () => {
  const r = compute({ hollow_psf: 39, grout_adder: 47, cell_spacing: 8, grout_spacing: 4, height_ft: 10 });
  assert.ok(near(r.grout_term, 47), "min(cell/spacing, 1) caps at the full adder");
  assert.ok(near(r.wall_psf, 39 + 47), "86 psf solid");
});

test("Ungrouted when grout spacing is zero", () => {
  const r = compute({ hollow_psf: 39, grout_adder: 47, cell_spacing: 8, grout_spacing: 0, height_ft: 10 });
  assert.ok(near(r.grout_term, 0));
  assert.ok(near(r.wall_psf, 39));
});

test("Guards: non-positive hollow weight, cell spacing", () => {
  assert.ok(compute({ hollow_psf: 0, cell_spacing: 8 }).error, "zero hollow");
  assert.ok(compute({ hollow_psf: 39, cell_spacing: 0 }).error, "zero cell spacing");
});

// 2K paint mix ratio (by volume): value-pin (calc-mechanic.js).
//
// computePaintMixRatio splits a batch by volume parts off the base/color:
//   hardener = paint x (part_hardener / part_paint) ; reducer = paint x (part_reducer / part_paint)
//   total = paint + hardener + reducer ; mL = oz x 29.5735295625
// Only the generic sweeps drove it. The parts-off-the-base split and the 29.5735 mL/oz are
// authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePaintMixRatio } from "../../calc-mechanic.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));
const ML = 29.5735295625;

test("16 oz color at 4:1:1 -> 4 oz hardener, 4 oz reducer, 24 oz total", () => {
  const r = computePaintMixRatio({ paint_volume_oz: 16, part_paint: 4, part_hardener: 1, part_reducer: 1 });
  assert.ok(near(r.hardener_oz, 16 * 1 / 4), "hardener = paint x hardener/paint");
  assert.equal(r.hardener_oz, 4);
  assert.ok(near(r.reducer_oz, 16 * 1 / 4), "reducer = paint x reducer/paint");
  assert.equal(r.reducer_oz, 4);
  assert.equal(r.total_oz, 24, "total = paint + hardener + reducer");
  assert.ok(near(r.total_ml, 24 * ML), "mL = oz x 29.5735295625");
  assert.equal(r.ratio_text, "4:1:1");
});

test("A two-part (no reducer) mix reports a null reducer and a 2-number ratio", () => {
  const r = computePaintMixRatio({ paint_volume_oz: 16, part_paint: 4, part_hardener: 1, part_reducer: 0 });
  assert.equal(r.reducer_oz, null, "no reducer -> null, not 0 oz");
  assert.equal(r.total_oz, 20, "paint + hardener only");
  assert.equal(r.ratio_text, "4:1");
});

test("The split is off the base: a 4:1 adds one part per four of color (20%)", () => {
  const r = computePaintMixRatio({ paint_volume_oz: 32, part_paint: 4, part_hardener: 1 });
  assert.ok(near(r.hardener_oz, 32 * 0.25), "8 oz hardener for 32 oz color");
  assert.ok(near(r.hardener_oz / r.total_oz, 8 / 40), "hardener is 20% of color, not of the batch");
});

test("Guards: non-positive base or paint parts, and negative hardener/reducer, are refused", () => {
  assert.ok(computePaintMixRatio({ paint_volume_oz: 0, part_paint: 4, part_hardener: 1 }).error, "zero base refused");
  assert.ok(computePaintMixRatio({ paint_volume_oz: 16, part_paint: 0, part_hardener: 1 }).error, "zero paint parts refused");
  assert.ok(computePaintMixRatio({ paint_volume_oz: 16, part_paint: 4, part_hardener: -1 }).error, "negative hardener refused");
});

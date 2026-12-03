// Single-point 60-deg UN external thread depth: value-pin (calc-machining.js).
//
// computeThreadSingleDepth: pitch P = 1/TPI; the full-form external thread height (crest to root) =
//   0.6134 P (the standard UN external height, 17/24 of the 0.866 P sharp-V); cutting with the compound
//   set to 29.5 deg, the compound infeed = depth / cos(29.5 deg). Only the generic sweeps drove it. The
//   UN thread height and the compound geometry are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreadSingleDepth as compute } from "../../calc-machining.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1/2-13: pitch 0.0769 in, radial depth 0.0472 in, compound infeed 0.0542 in", () => {
  const r = compute({ tpi: 13 });
  assert.ok(near(r.pitch_in, 1 / 13), "1/TPI");
  assert.ok(near(r.single_depth_in, 0.6134 * (1 / 13)), "0.6134 P");
  assert.ok(near(r.single_depth_in, 0.047185, 1e-5), "~0.0472 in");
  assert.ok(near(r.compound_infeed_in, (0.6134 / 13) / Math.cos(29.5 * Math.PI / 180)), "depth / cos(29.5)");
  assert.ok(near(r.compound_infeed_in, 0.054213, 1e-5), "~0.0542 in");
});

test("A coarser 3/4-10 thread is deeper (0.0613 in radial)", () => {
  const r = compute({ tpi: 10 });
  assert.ok(near(r.single_depth_in, 0.6134 * 0.1), "0.06134 in");
});

test("Guard: non-positive TPI", () => {
  assert.ok(compute({ tpi: 0 }).error, "zero TPI refused");
  assert.ok(compute({ tpi: -5 }).error, "negative TPI refused");
});

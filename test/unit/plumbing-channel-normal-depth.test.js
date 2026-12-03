// Manning normal depth (rectangular channel): value-pin (calc-plumbing.js).
//
// computeChannelNormalDepth solves Manning Q = (1.486/n) A R^(2/3) sqrt(S) for the normal depth, with
//   A = b y and hydraulic radius R = A / (b + 2y). The pin re-derives Manning's discharge at the
//   returned depth and checks it equals the target Q. Only the generic sweeps drove it. The Manning
//   equation (1.486 factor, R^(2/3)) is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChannelNormalDepth } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

// Manning's discharge, authored from the standard.
function manningQ(b, y, n, s) {
  const A = b * y;
  const R = A / (b + 2 * y);
  return (1.486 / n) * A * Math.pow(R, 2 / 3) * Math.sqrt(s);
}

test("10 ft concrete channel, 100 cfs, n 0.013, slope 0.001 -> Manning holds at the normal depth", () => {
  const r = computeChannelNormalDepth({ b_ft: 10, q_cfs: 100, n: 0.013, s_slope: 0.001 });
  assert.ok(r.yn_ft > 0, "a positive depth converged");
  assert.ok(near(manningQ(10, r.yn_ft, 0.013, 0.001), 100, 1e-6), "Manning Q at yn equals target Q");
  assert.ok(near(r.a_ft2, 10 * r.yn_ft), "A = b y");
  assert.ok(near(r.v_fps, 100 / r.a_ft2), "V = Q / A");
  assert.ok(near(r.fr, r.v_fps / Math.sqrt(32.2 * r.yn_ft)), "Fr = V / sqrt(g yn)");
});

test("A rougher channel needs a deeper normal depth for the same flow", () => {
  const smooth = computeChannelNormalDepth({ b_ft: 10, q_cfs: 100, n: 0.013, s_slope: 0.001 });
  const rough = computeChannelNormalDepth({ b_ft: 10, q_cfs: 100, n: 0.030, s_slope: 0.001 });
  assert.ok(rough.yn_ft > smooth.yn_ft, "rougher -> deeper");
});

test("Guards: non-positive width/discharge/n/slope", () => {
  assert.ok(computeChannelNormalDepth({ b_ft: 0, q_cfs: 100, n: 0.013, s_slope: 0.001 }).error, "zero width refused");
  assert.ok(computeChannelNormalDepth({ b_ft: 10, q_cfs: 100, n: 0, s_slope: 0.001 }).error, "zero n refused");
  assert.ok(computeChannelNormalDepth({ b_ft: 10, q_cfs: 100, n: 0.013, s_slope: 0 }).error, "zero slope refused");
});

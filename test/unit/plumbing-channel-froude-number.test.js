// Open-channel Froude number: value-pin (calc-plumbing.js).
//
// computeChannelFroudeNumber: velocity = Q / (b y); Fr = V / sqrt(g y) with g = 32.2 ft/s^2;
//   Fr < 1 subcritical, > 1 supercritical; critical depth yc = cbrt(q_unit^2 / g), q_unit = Q/b.
//   Only the generic sweeps drove it. The Froude ratio and the critical depth are authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeChannelFroudeNumber } from "../../calc-plumbing.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10 ft wide, 100 cfs, 2 ft deep -> Fr ~0.62 subcritical", () => {
  const r = computeChannelFroudeNumber({ b_ft: 10, q_cfs: 100, y_ft: 2 });
  assert.ok(near(r.v_fps, 100 / (10 * 2)), "V = Q / (b y)");
  assert.ok(near(r.fr, 5 / Math.sqrt(32.2 * 2)), "Fr = V / sqrt(g y)");
  assert.ok(r.fr < 1 && /subcritical/.test(r.regime), "subcritical");
  assert.ok(near(r.q_unit, 100 / 10), "unit discharge");
  assert.ok(near(r.yc_ft, Math.cbrt((10 * 10) / 32.2)), "critical depth");
  assert.equal(r.yc_consistent, true, "deeper than critical & Fr<1");
});

test("A shallow fast section goes supercritical", () => {
  const r = computeChannelFroudeNumber({ b_ft: 10, q_cfs: 100, y_ft: 0.5 });
  assert.ok(r.fr > 1 && /supercritical/.test(r.regime), "Fr > 1");
});

test("Guards: non-positive width/discharge/depth", () => {
  assert.ok(computeChannelFroudeNumber({ b_ft: 0, q_cfs: 100, y_ft: 2 }).error, "zero width refused");
  assert.ok(computeChannelFroudeNumber({ b_ft: 10, q_cfs: 0, y_ft: 2 }).error, "zero discharge refused");
  assert.ok(computeChannelFroudeNumber({ b_ft: 10, q_cfs: 100, y_ft: 0 }).error, "zero depth refused");
});

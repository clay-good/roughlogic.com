// Feed for a target turned surface finish: value-pin (calc-shop.js).
//
// computeFeedForSurfaceFinish inverts the scallop relation Rt = f^2 / (8 r):
//   f = sqrt(8 x nose_radius x Rt), with Rt = 4 x Ra when the target is given as Ra.
// The finish improves as the SQUARE of the feed. Only the generic sweeps drove it. The
// inverse formula and the Ra = Rt/4 conversion are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeFeedForSurfaceFinish } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f = sqrt(8 r Rt) with Rt = 4 Ra for an Ra target", () => {
  const r = computeFeedForSurfaceFinish({ target_finish_uin: 25, finish_basis: "ra", nose_radius_in: 0.03125 });
  // Rt = 4 x 25 = 100 uin = 100e-6 in; f = sqrt(8 x 0.03125 x 100e-6) = 0.005 ipr.
  assert.ok(near(r.rt_in, 4 * 25 * 1e-6), "Rt = 4 x 25 uin = 100 uin");
  assert.ok(near(r.max_feed_ipr, Math.sqrt(8 * 0.03125 * 4 * 25 * 1e-6)), "sqrt(8 r Rt) = 0.005 ipr");
  assert.ok(near(r.max_feed_ipr, 0.005));
});

test("An Rt target is used directly (no x4)", () => {
  const r = computeFeedForSurfaceFinish({ target_finish_uin: 100, finish_basis: "rt", nose_radius_in: 0.03125 });
  assert.ok(near(r.rt_in, 100 * 1e-6), "Rt basis -> Rt = 100 uin directly");
  assert.ok(near(r.max_feed_ipr, Math.sqrt(8 * 0.03125 * 100e-6)), "same 0.005 ipr as the 25 uin Ra case");
  assert.ok(near(r.max_feed_ipr, 0.005));
});

test("A bigger nose radius allows a faster feed for the same finish (sqrt law)", () => {
  const small = computeFeedForSurfaceFinish({ target_finish_uin: 25, finish_basis: "ra", nose_radius_in: 0.03125 });
  const big = computeFeedForSurfaceFinish({ target_finish_uin: 25, finish_basis: "ra", nose_radius_in: 0.125 });
  // 4x the nose radius -> 2x the feed (f ~ sqrt(r)).
  assert.ok(near(big.max_feed_ipr, 2 * small.max_feed_ipr), "4x nose radius -> 2x feed");
});

test("Reported Ra = Rt/4", () => {
  const r = computeFeedForSurfaceFinish({ target_finish_uin: 25, finish_basis: "ra", nose_radius_in: 0.03125 });
  assert.ok(near(r.ra_uin, r.rt_uin / 4), "Ra = Rt / 4");
});

test("Guards: non-positive target / radius and a bad basis are refused", () => {
  assert.ok(computeFeedForSurfaceFinish({ target_finish_uin: 0, nose_radius_in: 0.03125 }).error, "zero target refused");
  assert.ok(computeFeedForSurfaceFinish({ target_finish_uin: 25, nose_radius_in: 0 }).error, "zero nose radius refused");
  assert.ok(computeFeedForSurfaceFinish({ target_finish_uin: 25, finish_basis: "rms", nose_radius_in: 0.03125 }).error, "bad basis refused");
});

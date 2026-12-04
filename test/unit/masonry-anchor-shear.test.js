// Masonry headed anchor bolt shear (TMS 402-13 ASD / NCMA TEK 12-03C): value-pin (calc-masonry.js).
//
// computeMasonryAnchorShear: allowable = least of masonry breakout Bvb = 1.25 Apv sqrt(f'm)
//   (Apv = pi lbe^2/2), crushing Bvc = 350 (f'm Ab)^0.25, pryout Bvpry = 2 Bab, steel Bvs = 0.36 Ab fy.
//   Only the generic sweeps drove it. Values authored from TEK 12-03C, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryAnchorShear as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'm 1500, lb 5, edge 4, Ab 0.334, fy 36000 -> breakout governs near the edge", () => {
  const r = compute({ fm_psi: 1500, lb_in: 5, lbe_in: 4, ab_in2: 0.334, fy_psi: 36000 });
  const apv = Math.PI * 4 * 4 / 2;
  const bvb = 1.25 * apv * Math.sqrt(1500);
  const bvc = 350 * Math.pow(1500 * 0.334, 0.25);
  const bvpry = 2 * 1.25 * (Math.PI * 25) * Math.sqrt(1500);
  const bvs = 0.36 * 0.334 * 36000;
  assert.ok(near(r.apv_in2, apv), "half-cone toward the edge");
  assert.ok(near(r.bvb_lb, bvb), "breakout 1217 lb");
  assert.ok(near(r.bvc_lb, bvc), "crushing 1656 lb");
  assert.ok(near(r.bvpry_lb, bvpry), "pryout 7605 lb");
  assert.ok(near(r.bvs_lb, bvs), "steel 4329 lb");
  assert.ok(near(r.bv_lb, Math.min(bvb, bvc, bvpry, bvs)), "allowable is the least");
  assert.equal(r.governing_mode, "masonry breakout");
});

test("TEK 12-03C example reproduces crushing 1437 lb (f'm 2000, Ab 0.142)", () => {
  const r = compute({ fm_psi: 2000, lb_in: 5, lbe_in: 10, ab_in2: 0.142, fy_psi: 60000 });
  assert.ok(near(r.bvc_lb, 350 * Math.pow(2000 * 0.142, 0.25)), "Bvc 1437 lb");
  assert.ok(near(r.bvs_lb, 0.36 * 0.142 * 60000), "Bvs 3067 lb");
});

test("Guards: non-positive edge distance, bolt area", () => {
  assert.ok(compute({ fm_psi: 1500, lb_in: 5, lbe_in: 0, ab_in2: 0.334 }).error, "zero edge distance");
  assert.ok(compute({ fm_psi: 1500, lb_in: 5, lbe_in: 4, ab_in2: 0 }).error, "zero area");
});

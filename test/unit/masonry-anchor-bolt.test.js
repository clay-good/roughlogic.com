// Masonry headed anchor bolt tension (TMS 402 ASD): value-pin (calc-masonry.js).
//
// computeMasonryAnchorBolt: allowable = lesser of masonry breakout Bab = 1.25 Apt sqrt(f'm) with
//   Apt = pi lbe^2, and steel Bas = 0.6 Ab fy. Only the generic sweeps drove it. Values authored from
//   the TMS 402 anchor relations, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryAnchorBolt as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("f'm 1500, lbe 4, 3/4 in bolt Ab 0.334, A307 fy 36000", () => {
  const r = compute({ fm_psi: 1500, lbe_in: 4, ab_in2: 0.334, fy_psi: 36000 });
  const apt = Math.PI * 4 * 4;
  const bab = 1.25 * apt * Math.sqrt(1500);
  const bas = 0.6 * 0.334 * 36000;
  assert.ok(near(r.apt_in2, apt), "projected cone area 50.3 in^2");
  assert.ok(near(r.bab_lb, bab), "masonry breakout 2433 lb");
  assert.ok(near(r.bas_lb, bas), "steel 7214 lb");
  assert.ok(near(r.ba_lb, Math.min(bab, bas)), "allowable is the lesser");
  assert.equal(r.masonry_governs, true, "shallow anchor pulls a cone");
});

test("Breakout area grows with the square of embedment", () => {
  const a = compute({ fm_psi: 1500, lbe_in: 4, ab_in2: 0.334, fy_psi: 36000 });
  const b = compute({ fm_psi: 1500, lbe_in: 8, ab_in2: 0.334, fy_psi: 36000 });
  assert.ok(near(b.apt_in2, 4 * a.apt_in2), "double embedment -> 4x cone area");
});

test("Guards: non-positive embedment, bolt area", () => {
  assert.ok(compute({ fm_psi: 1500, lbe_in: 0, ab_in2: 0.334 }).error, "zero embedment");
  assert.ok(compute({ fm_psi: 1500, lbe_in: 4, ab_in2: 0 }).error, "zero area");
});

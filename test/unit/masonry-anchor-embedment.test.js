// Masonry anchor embedment for a required tension (TMS 402 ASD inverse): value-pin (calc-masonry.js).
//
// computeMasonryAnchorEmbedment: lbe = sqrt(T / (1.25 pi sqrt(f'm))) from the masonry-breakout branch;
//   Bas = 0.6 Ab fy is a separate steel ceiling. Only the generic sweeps drove it. Values authored from
//   the TMS 402 relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeMasonryAnchorEmbedment as compute } from "../../calc-masonry.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5000 lb required, f'm 1500, Ab 0.334, fy 36000", () => {
  const r = compute({ required_tension_lb: 5000, fm_psi: 1500, ab_in2: 0.334, fy_psi: 36000 });
  const lbe = Math.sqrt(5000 / (1.25 * Math.PI * Math.sqrt(1500)));
  assert.ok(near(r.lbe_in, lbe), "embedment 5.73 in");
  assert.ok(near(r.apt_in2, Math.PI * lbe * lbe), "cone area at that embedment");
  assert.ok(near(r.bas_lb, 0.6 * 0.334 * 36000), "steel ceiling 7214 lb");
  assert.equal(r.steel_adequate, true, "7214 >= 5000");
  // The embedment is the inverse of the breakout: Bab at lbe reproduces the required tension.
  assert.ok(near(1.25 * r.apt_in2 * Math.sqrt(1500), 5000), "breakout at lbe == T");
});

test("A tension above the steel ceiling cannot be reached at any depth", () => {
  const r = compute({ required_tension_lb: 10000, fm_psi: 1500, ab_in2: 0.334, fy_psi: 36000 });
  assert.equal(r.steel_adequate, false, "10000 > 7214 lb steel ceiling");
});

test("Guards: non-positive tension, bolt area", () => {
  assert.ok(compute({ required_tension_lb: 0, fm_psi: 1500, ab_in2: 0.334 }).error, "zero tension");
  assert.ok(compute({ required_tension_lb: 5000, fm_psi: 1500, ab_in2: 0 }).error, "zero area");
});

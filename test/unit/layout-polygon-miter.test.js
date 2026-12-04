// Regular-polygon miter layout: value-pin (calc-layout.js).
//
// computePolygonMiter: miter = 180/N, interior = (N-2)180/N, across-flats = s/tan(pi/N), across-corners =
//   s/sin(pi/N), area = (N s^2/4)/tan(pi/N); flats/corners modes recover the side. Only the generic sweeps
//   drove it. Values authored from regular-polygon geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computePolygonMiter as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Hexagon, 2 in side: 30 deg miter, 120 deg interior, flats 3.4641, corners 4.0", () => {
  const N = 6, s = 2, half = Math.PI / N;
  const r = compute({ sides: N, size_mode: "side", size_in: s });
  assert.ok(near(r.miter_angle_deg, 180 / N), "180/N");
  assert.ok(near(r.interior_angle_deg, (N - 2) * 180 / N), "(N-2)180/N");
  assert.ok(near(r.across_flats_in, s / Math.tan(half)), "across-flats");
  assert.ok(near(r.across_corners_in, s / Math.sin(half)), "across-corners = 4");
  assert.ok(near(r.area_in2, 0.25 * N * s * s / Math.tan(half)), "area");
});

test("Flats mode recovers the side (flats = s/tan -> side = flats tan)", () => {
  const half = Math.PI / 6;
  const r = compute({ sides: 6, size_mode: "flats", size_in: 2 / Math.tan(half) });
  assert.ok(near(r.side_in, 2), "side back to 2 in");
});

test("Guards: fewer than 3 sides, non-positive size, bad mode", () => {
  assert.ok(compute({ sides: 2, size_in: 2 }).error, "< 3 sides");
  assert.ok(compute({ sides: 6, size_in: 0 }).error, "zero size");
  assert.ok(compute({ sides: 6, size_mode: "bogus", size_in: 2 }).error, "bad mode");
});

// Oblique triangle SAS: value-pin (calc-layout.js).
//
// computeTriangleSas: c = sqrt(a^2 + b^2 - 2ab cos C), A = acos((b^2+c^2-a^2)/(2bc)), B = 180-C-A, area =
//   (1/2) ab sin C. Only the generic sweeps drove it. Values authored from the law of cosines, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTriangleSas as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3, 4, included 90 deg -> 3-4-5 right triangle, area 6", () => {
  const r = compute({ side_a: 3, side_b: 4, included_angle_deg: 90 });
  assert.ok(near(r.side_c, 5), "Pythagorean c = 5");
  assert.ok(near(r.angle_a_deg, Math.acos(0.8) * 180 / Math.PI), "A ~ 36.87");
  assert.ok(near(r.angle_b_deg, 90 - Math.acos(0.8) * 180 / Math.PI), "B ~ 53.13");
  assert.ok(near(r.area, 6), "(1/2) ab sin C");
  assert.equal(r.is_right, true, "C = 90");
});

test("General SAS obeys the law of cosines", () => {
  const r = compute({ side_a: 5, side_b: 7, included_angle_deg: 60 });
  assert.ok(near(r.side_c, Math.sqrt(25 + 49 - 2 * 5 * 7 * Math.cos(60 * Math.PI / 180))), "c = sqrt(39)");
  assert.ok(near(r.area, 0.5 * 5 * 7 * Math.sin(60 * Math.PI / 180)), "area");
});

test("Guards: non-positive side, out-of-range included angle", () => {
  assert.ok(compute({ side_a: 0, side_b: 4, included_angle_deg: 90 }).error, "zero side");
  assert.ok(compute({ side_a: 3, side_b: 4, included_angle_deg: 180 }).error, "angle 180");
});

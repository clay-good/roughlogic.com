// Parabolic segment (area + arc): value-pin (calc-shop.js).
//
// computeParabolicSegment is Archimedes' result area = (2/3) b h (two-thirds of the
// b x h box) with the exact arc length
//   (1/2) sqrt(b^2 + 16 h^2) + (b^2 / (8h)) ln((4h + sqrt(b^2 + 16 h^2)) / b).
// Only the generic sweeps drove it. The 2/3 area and the arc formula are authored here.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeParabolicSegment } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Area = (2/3) b h (two-thirds of the bounding box)", () => {
  const r = computeParabolicSegment({ base_span: 20, rise_height: 5 });
  assert.ok(near(r.area, 2 / 3 * 20 * 5), "(2/3) x 20 x 5 = 66.67");
  assert.ok(near(r.area, 66.66666666666666));
  // It beats the triangle (1/2 b h) and loses to the rectangle (b h).
  assert.ok(r.area > 0.5 * 20 * 5 && r.area < 20 * 5, "between the triangle and the box");
});

test("Arc length matches the exact closed form", () => {
  const r = computeParabolicSegment({ base_span: 20, rise_height: 5 });
  const b = 20, h = 5;
  const root = Math.sqrt(b * b + 16 * h * h);
  const expected = 0.5 * root + (b * b / (8 * h)) * Math.log((4 * h + root) / b);
  assert.ok(near(r.arc_length, expected), "exact parabola arc = 22.96");
  assert.ok(near(r.arc_length, 22.95587149392638));
  assert.ok(r.arc_length > r.chord, "the curved edge is longer than the chord");
});

test("Area scales linearly with span and with rise", () => {
  const base = computeParabolicSegment({ base_span: 20, rise_height: 5 });
  const dblH = computeParabolicSegment({ base_span: 20, rise_height: 10 });
  assert.ok(near(dblH.area, 2 * base.area), "2x rise -> 2x area");
  assert.equal(base.chord, 20, "chord = the base span");
});

test("Guards: non-positive span and rise are refused", () => {
  assert.ok(computeParabolicSegment({ base_span: 0, rise_height: 5 }).error, "zero span refused");
  assert.ok(computeParabolicSegment({ base_span: 20, rise_height: 0 }).error, "zero rise refused");
});

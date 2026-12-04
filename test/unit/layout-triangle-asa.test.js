// Oblique triangle ASA: value-pin (calc-layout.js).
//
// computeTriangleAsa: C = 180 - A - B, a = c sin A/sin C, b = c sin B/sin C, area = (1/2) a b sin C. Only
//   the generic sweeps drove it. Values authored from the law of sines, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTriangleAsa as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("45-45 off a 10 baseline: C 90, legs 10 sin45, area 25", () => {
  const r = compute({ angle_a_deg: 45, angle_b_deg: 45, included_side_c: 10 });
  assert.ok(near(r.angle_c_deg, 90), "C = 180 - A - B");
  assert.ok(near(r.side_a, 10 * Math.sin(45 * Math.PI / 180) / Math.sin(90 * Math.PI / 180)), "law of sines");
  assert.ok(near(r.side_b, r.side_a), "isosceles");
  assert.ok(near(r.area, 25), "(1/2) a b sin C");
});

test("Guards: sight lines that never meet, non-positive side", () => {
  assert.ok(compute({ angle_a_deg: 120, angle_b_deg: 70, included_side_c: 10 }).error, "A+B >= 180");
  assert.ok(compute({ angle_a_deg: 45, angle_b_deg: 45, included_side_c: 0 }).error, "zero baseline");
});

// Oblique triangle SSS: value-pin (calc-layout.js).
//
// computeTriangleSss: each angle from the law of cosines, area by Heron's formula; a 90 deg angle opposite
//   the longest side flags square. Only the generic sweeps drove it. Values authored from the law of
//   cosines and Heron, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeTriangleSss as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("3-4-5 -> 36.87 / 53.13 / 90 deg, area 6, is_right", () => {
  const r = compute({ side_a: 3, side_b: 4, side_c: 5 });
  assert.ok(near(r.angle_a_deg, Math.acos(0.8) * 180 / Math.PI), "A opposite 3 ~ 36.87");
  assert.ok(near(r.angle_b_deg, Math.acos(0.6) * 180 / Math.PI), "B opposite 4 ~ 53.13");
  assert.ok(near(r.angle_c_deg, 90), "C opposite 5 = 90");
  assert.ok(near(r.area, 6), "Heron sqrt(6*3*2*1)");
  assert.equal(r.is_right, true);
});

test("Equilateral: 60 deg each, Heron area", () => {
  const r = compute({ side_a: 6, side_b: 6, side_c: 6 });
  assert.ok(near(r.angle_a_deg, 60) && near(r.angle_c_deg, 60), "all 60 deg");
  assert.ok(near(r.area, Math.sqrt(9 * 3 * 3 * 3)), "Heron s=9");
});

test("Guard: sides that violate the triangle inequality", () => {
  assert.ok(compute({ side_a: 1, side_b: 2, side_c: 3 }).error, "degenerate 1-2-3 refused");
});

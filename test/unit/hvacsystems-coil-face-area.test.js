// Cooling-coil face area: value-pin (calc-hvacsystems.js).
//
// computeCoilFaceArea: face area = CFM / face velocity; 144 in^2/ft^2; square side = sqrt(area in^2).
//   Only the generic sweeps drove it. Values authored from the continuity relation, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCoilFaceArea as compute } from "../../calc-hvacsystems.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("1000 cfm at 500 fpm -> 2 ft^2 (288 in^2), 16.97 in square", () => {
  const r = compute({ cfm: 1000, target_fpm: 500 });
  assert.ok(near(r.face_area_ft2, 1000 / 500), "CFM / velocity");
  assert.ok(near(r.face_area_in2, 2 * 144), "x 144");
  assert.ok(near(r.square_side_in, Math.sqrt(288)), "square side");
});

test("Default target velocity is 500 fpm", () => {
  const r = compute({ cfm: 1000 });
  assert.equal(r.target_fpm, 500);
});

test("Guards: non-positive airflow or velocity", () => {
  assert.ok(compute({ cfm: 0, target_fpm: 500 }).error, "zero cfm");
  assert.ok(compute({ cfm: 1000, target_fpm: -1 }).error, "negative fpm");
});

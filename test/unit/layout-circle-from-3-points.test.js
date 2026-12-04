// Circle from three points (circumcircle): value-pin (calc-layout.js).
//
// computeCircleFrom3Points: center is the circumcenter of the triangle, radius = distance to any point;
//   collinear points have no unique circle. Only the generic sweeps drove it. Values authored from
//   circumcircle geometry, not the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCircleFrom3Points as compute } from "../../calc-layout.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("(1,0), (-1,0), (0,1) lie on the unit circle about the origin", () => {
  const r = compute({ x1: 1, y1: 0, x2: -1, y2: 0, x3: 0, y3: 1 });
  assert.ok(near(r.center_x, 0) && near(r.center_y, 0), "circumcenter at origin");
  assert.ok(near(r.radius, 1), "unit radius");
  assert.ok(near(r.diameter, 2) && near(r.circumference, 2 * Math.PI), "diameter / circumference");
});

test("The center is equidistant from all three points", () => {
  const r = compute({ x1: 0, y1: 0, x2: 6, y2: 0, x3: 0, y3: 8 });
  const d1 = Math.hypot(0 - r.center_x, 0 - r.center_y);
  const d2 = Math.hypot(6 - r.center_x, 0 - r.center_y);
  const d3 = Math.hypot(0 - r.center_x, 8 - r.center_y);
  assert.ok(near(d1, r.radius) && near(d2, r.radius) && near(d3, r.radius), "all on the circle");
});

test("Collinear points have no unique circle", () => {
  assert.ok(compute({ x1: 0, y1: 0, x2: 1, y2: 1, x3: 2, y3: 2 }).error);
});

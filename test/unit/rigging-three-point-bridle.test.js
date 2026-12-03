// Three-point bridle leg tensions (exact 3-D static resolution): value-pin (calc-rigging.js).
//
// computeThreePointBridle solves sum(T_i x u_i) = (0, 0, W) for the three leg tensions, where u_i is each
//   leg's unit vector from the apex given its east/north/rise offsets. Only the generic sweeps drove it.
//   The static equilibrium is authored here; the returned tensions are checked to satisfy it (and the
//   symmetric closed form), not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeThreePointBridle } from "../../calc-rigging.js";

const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

function unit(e, n, r) { const L = Math.hypot(e, n, r); return [e / L, n / L, r / L, L]; }

test("Symmetric tripod, 3000 lb apex: three equal tensions that balance the load", () => {
  const legs = [[4, 0, 10], [-2, 3.464, 10], [-2, -3.464, 10]];
  const r = computeThreePointBridle({ apex_load_lb: 3000, e1_ft: 4, n1_ft: 0, r1_ft: 10, e2_ft: -2, n2_ft: 3.464, r2_ft: 10, e3_ft: -2, n3_ft: -3.464, r3_ft: 10 });
  const u = legs.map(([e, n, rr]) => unit(e, n, rr));
  // Vertical equilibrium: sum T_i x u_iz = W.
  const vert = r.t1_lb * u[0][2] + r.t2_lb * u[1][2] + r.t3_lb * u[2][2];
  assert.ok(near(vert, 3000), "the vertical components sum to the apex load");
  // Horizontal equilibrium: east and north components cancel.
  const east = r.t1_lb * u[0][0] + r.t2_lb * u[1][0] + r.t3_lb * u[2][0];
  const north = r.t1_lb * u[0][1] + r.t2_lb * u[1][1] + r.t3_lb * u[2][1];
  assert.ok(Math.abs(east) < 1e-3 && Math.abs(north) < 1e-3, "the horizontal components balance");
  assert.ok(near(r.t1_lb, 1077.032961426901), "numeric anchor on the near-symmetric tensions");
  assert.ok(near(r.len1_ft, Math.hypot(4, 0, 10)), "leg length = hypot(e,n,r)");
});

test("A leg that would go slack (apex outside the triangle) is refused", () => {
  // All three attachment points on one side -> the apex cannot hang inside the triangle.
  const r = computeThreePointBridle({ apex_load_lb: 3000, e1_ft: 4, n1_ft: 1, r1_ft: 10, e2_ft: 5, n2_ft: 2, r2_ft: 10, e3_ft: 6, n3_ft: 3, r3_ft: 10 });
  assert.ok(r.error, "a slack (negative-tension) leg is refused");
});

test("Guards: non-positive apex load, non-positive rise, non-finite offset", () => {
  assert.ok(computeThreePointBridle({ apex_load_lb: 0, e1_ft: 4, n1_ft: 0, r1_ft: 10, e2_ft: -2, n2_ft: 3.464, r2_ft: 10, e3_ft: -2, n3_ft: -3.464, r3_ft: 10 }).error, "zero load refused");
  assert.ok(computeThreePointBridle({ apex_load_lb: 3000, e1_ft: 4, n1_ft: 0, r1_ft: 0, e2_ft: -2, n2_ft: 3.464, r2_ft: 10, e3_ft: -2, n3_ft: -3.464, r3_ft: 10 }).error, "zero rise refused");
  assert.ok(computeThreePointBridle({ apex_load_lb: 3000, e1_ft: NaN, n1_ft: 0, r1_ft: 10, e2_ft: -2, n2_ft: 3.464, r2_ft: 10, e3_ft: -2, n3_ft: -3.464, r3_ft: 10 }).error, "NaN offset refused");
});

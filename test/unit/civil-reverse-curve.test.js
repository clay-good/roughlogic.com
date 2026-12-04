// Reverse (S) curve between parallel tangents: value-pin (calc-civil.js).
//
// computeReverseCurve: both arcs sweep the same central angle I from p = (R1+R2)(1 - cos I), so
//   I = acos(1 - p/(R1+R2)); T = R tan(I/2), reach = (R1+R2) sin I, L = R I. Only the generic sweeps drove
//   it. The geometry is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeReverseCurve as compute } from "../../calc-civil.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("R1=R2=500 ft, 60 ft offset -> I 19.95 deg, 341.2 ft reach, 348.2 ft total curve", () => {
  const r = compute({ r1_ft: 500, r2_ft: 500, offset_ft: 60 });
  const I = Math.acos(1 - 60 / 1000);
  assert.ok(near(r.central_angle_deg, I * 180 / Math.PI), "acos(1 - p/(R1+R2)) = 19.95 deg");
  assert.ok(near(r.arc1_tangent_ft, 500 * Math.tan(I / 2)), "T = R tan(I/2)");
  assert.ok(near(r.distance_ft, 1000 * Math.sin(I)), "(R1+R2) sin I = 341.2 ft");
  assert.ok(near(r.arc1_length_ft, 500 * I), "L1 = R1 I");
  assert.ok(near(r.total_length_ft, 500 * I + 500 * I), "348.2 ft total");
});

test("Equal radii make the two arcs mirror images (equal tangents and lengths)", () => {
  const r = compute({ r1_ft: 500, r2_ft: 500, offset_ft: 60 });
  assert.ok(near(r.arc1_tangent_ft, r.arc2_tangent_ft), "equal semi-tangents");
  assert.ok(near(r.arc1_length_ft, r.arc2_length_ft), "equal arc lengths");
});

test("Guards: non-positive radius/offset, offset too large for the radii", () => {
  assert.ok(compute({ r1_ft: 0, r2_ft: 500, offset_ft: 60 }).error, "zero R1 refused");
  assert.ok(compute({ r1_ft: 500, r2_ft: 500, offset_ft: 0 }).error, "zero offset refused");
  assert.ok(compute({ r1_ft: 500, r2_ft: 500, offset_ft: 2500 }).error, "p >= 2(R1+R2) refused");
});

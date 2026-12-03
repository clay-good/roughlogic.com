// Clarifier area for a target surface overflow rate (inverse): value-pin (calc-treatment.js).
//
// computeClarifierAreaForLoading: required area = flow x 1e6 / target SOR (gpd/ft^2), the inverse of
//   SOR = flow/area; equivalent circular diameter = sqrt(4 x area / pi). Only the generic sweeps drove
//   it. The inverse and the circle geometry are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeClarifierAreaForLoading } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 MGD at 1000 gpd/ft^2 -> 5000 ft^2, ~79.8 ft diameter", () => {
  const r = computeClarifierAreaForLoading({ flow_mgd: 5, target_sor_gpd_ft2: 1000 });
  assert.ok(near(r.required_area_ft2, 5 * 1e6 / 1000), "area = flow x 1e6 / SOR");
  assert.equal(r.required_area_ft2, 5000);
  assert.ok(near(r.equiv_diameter_ft, Math.sqrt(4 * 5000 / Math.PI)), "diameter = sqrt(4 area / pi)");
  assert.ok(r.equiv_diameter_ft > 79 && r.equiv_diameter_ft < 80);
});

test("A lower target SOR (secondary clarifier) needs more area", () => {
  const primary = computeClarifierAreaForLoading({ flow_mgd: 5, target_sor_gpd_ft2: 1000 });
  const secondary = computeClarifierAreaForLoading({ flow_mgd: 5, target_sor_gpd_ft2: 700 });
  assert.ok(secondary.required_area_ft2 > primary.required_area_ft2, "a tighter SOR, a bigger tank");
  const dblFlow = computeClarifierAreaForLoading({ flow_mgd: 10, target_sor_gpd_ft2: 1000 });
  assert.ok(near(dblFlow.required_area_ft2, primary.required_area_ft2 * 2), "twice the flow, twice the area");
});

test("Guards: non-positive flow or target SOR", () => {
  assert.ok(computeClarifierAreaForLoading({ flow_mgd: 0, target_sor_gpd_ft2: 1000 }).error, "zero flow refused");
  assert.ok(computeClarifierAreaForLoading({ flow_mgd: 5, target_sor_gpd_ft2: 0 }).error, "zero SOR refused");
});

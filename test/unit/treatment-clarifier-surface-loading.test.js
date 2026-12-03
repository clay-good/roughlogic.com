// Clarifier surface, weir, and solids loading (Ten States): value-pin (calc-treatment.js).
//
// computeClarifierSurfaceLoading: SOR = flow x 1e6 / area (gpd/ft^2); weir overflow = flow x 1e6 /
//   weir length (gpd/ft); solids loading = (flow + RAS) x MLSS x 8.34 / area (lb/ft^2/day) -- the RAS
//   adds to the influent. SOR flag at 1000; weir limit 20,000 (<= 1 MGD) or 30,000 gpd/ft. Only the
//   generic sweeps drove it. The loading formulas and the Ten States limits are authored here, not
//   read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeClarifierSurfaceLoading } from "../../calc-treatment.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 MGD, 3000 ft^2, 200 ft weir, 2500 MLSS, 1 MGD RAS", () => {
  const r = computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 3000, weir_len_ft: 200, mlss_mgl: 2500, ras_mgd: 1 });
  assert.ok(near(r.sor_gpd_ft2, 2 * 1e6 / 3000), "SOR = flow x 1e6 / area");
  assert.ok(near(r.weir_gpd_ft, 2 * 1e6 / 200), "weir = flow x 1e6 / weir length");
  assert.ok(near(r.solids_lb_ft2_day, (2 + 1) * 2500 * 8.34 / 3000), "solids = (flow + RAS) x MLSS x 8.34 / area");
  assert.equal(r.sor_overloaded, false, "666 < 1000");
  assert.equal(r.weir_limit_gpd_ft, 30000, "over 1 MGD -> 30,000 gpd/ft");
  assert.equal(r.weir_overloaded, false, "10,000 < 30,000");
});

test("The RAS adds to the solids loading; leaving it out understates", () => {
  const withRas = computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 3000, weir_len_ft: 200, mlss_mgl: 2500, ras_mgd: 1 });
  const noRas = computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 3000, weir_len_ft: 200, mlss_mgl: 2500, ras_mgd: 0 });
  assert.ok(withRas.solids_lb_ft2_day > noRas.solids_lb_ft2_day, "RAS raises the solids loading");
  assert.ok(near(withRas.solids_lb_ft2_day / noRas.solids_lb_ft2_day, 3 / 2), "(2+1) vs 2");
});

test("The weir limit steps at 1 MGD, and a high SOR trips the flag", () => {
  const small = computeClarifierSurfaceLoading({ flow_mgd: 0.5, surface_ft2: 3000, weir_len_ft: 200, mlss_mgl: 0 });
  assert.equal(small.weir_limit_gpd_ft, 20000, "<= 1 MGD -> 20,000 gpd/ft");
  assert.equal(small.solids_lb_ft2_day, null, "no MLSS -> no solids figure");
  const hi = computeClarifierSurfaceLoading({ flow_mgd: 4, surface_ft2: 3000, weir_len_ft: 200, mlss_mgl: 0 });
  assert.equal(hi.sor_overloaded, true, "1333 > 1000");
});

test("Guards: non-positive flow/area/weir, negative RAS or MLSS", () => {
  assert.ok(computeClarifierSurfaceLoading({ flow_mgd: 0, surface_ft2: 3000, weir_len_ft: 200 }).error, "zero flow refused");
  assert.ok(computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 0, weir_len_ft: 200 }).error, "zero area refused");
  assert.ok(computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 3000, weir_len_ft: 0 }).error, "zero weir refused");
  assert.ok(computeClarifierSurfaceLoading({ flow_mgd: 2, surface_ft2: 3000, weir_len_ft: 200, ras_mgd: -1 }).error, "negative RAS refused");
});

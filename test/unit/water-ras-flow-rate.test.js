// RAS flow rate from the solids mass balance: value-pin (calc-water.js).
//
// computeRasFlowRate: Q_RAS = Q x MLSS / (RAS_SS - MLSS); return ratio = Q_RAS / Q x 100; thickening =
//   RAS_SS / MLSS. The return solids must exceed the mixed-liquor solids. Only the generic sweeps drove
//   it. The mass balance, the ratio, and the thickening are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRasFlowRate } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 MGD, 2,500 MLSS, 8,000 RAS_SS -> 2.27 MGD, ~45% ratio, 3.2x thickening", () => {
  const r = computeRasFlowRate({ plant_flow_mgd: 5, mlss_mg_l: 2500, ras_ss_mg_l: 8000 });
  assert.ok(near(r.q_ras_mgd, 5 * 2500 / (8000 - 2500)), "Q x MLSS / (RAS_SS - MLSS)");
  assert.ok(near(r.ras_ratio_pct, r.q_ras_mgd / 5 * 100), "~45.5%");
  assert.ok(near(r.thickening, 3.2), "8000 / 2500");
});

test("Guards: non-positive flow/MLSS, return solids not above MLSS", () => {
  assert.ok(computeRasFlowRate({ plant_flow_mgd: 0, mlss_mg_l: 2500, ras_ss_mg_l: 8000 }).error, "zero flow refused");
  assert.ok(computeRasFlowRate({ plant_flow_mgd: 5, mlss_mg_l: 0, ras_ss_mg_l: 8000 }).error, "zero MLSS refused");
  assert.ok(computeRasFlowRate({ plant_flow_mgd: 5, mlss_mg_l: 2500, ras_ss_mg_l: 2500 }).error, "RAS_SS must exceed MLSS");
});

// Settleability-based RAS rate from SVI: value-pin (calc-water.js).
//
// computeRasSviSettleability: achievable return solids Xr = 1,000,000 / SVI; return ratio =
//   MLSS / (Xr - MLSS); Q_RAS = ratio x Q. Xr must exceed MLSS. Only the generic sweeps drove it. The
//   Xr relation, the ratio, and the RAS flow are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeRasSviSettleability } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("4 MGD, 2,500 MLSS, SVI 100 -> Xr 10,000, 33.3% ratio, 1.33 MGD RAS", () => {
  const r = computeRasSviSettleability({ plant_flow_mgd: 4, mlss_mg_l: 2500, svi_ml_g: 100 });
  assert.ok(near(r.achievable_ras_ss_mg_l, 10000), "1,000,000 / 100");
  assert.ok(near(r.ras_ratio_pct, 2500 / (10000 - 2500) * 100), "MLSS / (Xr - MLSS)");
  assert.ok(near(r.q_ras_mgd, 2500 / (10000 - 2500) * 4), "ratio x Q");
});

test("A high SVI (poor settling) forces a higher return ratio", () => {
  const good = computeRasSviSettleability({ plant_flow_mgd: 4, mlss_mg_l: 2500, svi_ml_g: 80 });
  const bulking = computeRasSviSettleability({ plant_flow_mgd: 4, mlss_mg_l: 2500, svi_ml_g: 150 });
  assert.ok(bulking.ras_ratio_pct > good.ras_ratio_pct, "worse settling, higher return ratio");
});

test("Guards: non-positive flow/MLSS/SVI, SVI too high to thicken past MLSS", () => {
  assert.ok(computeRasSviSettleability({ plant_flow_mgd: 0, mlss_mg_l: 2500, svi_ml_g: 100 }).error, "zero flow refused");
  assert.ok(computeRasSviSettleability({ plant_flow_mgd: 4, mlss_mg_l: 2500, svi_ml_g: 0 }).error, "zero SVI refused");
  assert.ok(computeRasSviSettleability({ plant_flow_mgd: 4, mlss_mg_l: 2500, svi_ml_g: 500 }).error, "Xr 2,000 < MLSS 2,500");
});

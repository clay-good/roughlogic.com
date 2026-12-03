// WAS rate to hold a target SRT: value-pin (calc-water.js).
//
// computeWasSrtControl: system solids = V x MLSS x 8.34; solids to waste = system solids / SRT;
//   effluent solids = Qeff x TSSeff x 8.34; Q_WAS = (to waste - effluent) / (WAS x 8.34); gpm =
//   MGD x 1e6 / 1440. Only the generic sweeps drove it. The solids balance and the WAS flow are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWasSrtControl } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 MG, 3,000 MLSS, 10-day SRT, 8,000 WAS, 5 MGD/15 TSS effluent", () => {
  const r = computeWasSrtControl({ aeration_volume_mg: 2, mlss_mg_l: 3000, target_srt_days: 10, was_conc_mg_l: 8000, effluent_flow_mgd: 5, effluent_tss_mg_l: 15 });
  assert.ok(near(r.system_solids_lb, 2 * 3000 * 8.34), "V x MLSS x 8.34 = 50,040 lb");
  assert.ok(near(r.solids_to_waste_lb, 2 * 3000 * 8.34 / 10), "system solids / SRT");
  assert.ok(near(r.effluent_solids_lb, 5 * 15 * 8.34), "Qeff x TSS x 8.34");
  const was_solids = 2 * 3000 * 8.34 / 10 - 5 * 15 * 8.34;
  assert.ok(near(r.q_was_mgd, was_solids / (8000 * 8.34)), "WAS solids / (WAS x 8.34)");
  assert.ok(near(r.q_was_gpm, r.q_was_mgd * 1e6 / 1440), "MGD -> gpm");
});

test("A longer SRT wastes less", () => {
  const short = computeWasSrtControl({ aeration_volume_mg: 2, mlss_mg_l: 3000, target_srt_days: 5, was_conc_mg_l: 8000, effluent_flow_mgd: 0, effluent_tss_mg_l: 0 });
  const long = computeWasSrtControl({ aeration_volume_mg: 2, mlss_mg_l: 3000, target_srt_days: 10, was_conc_mg_l: 8000, effluent_flow_mgd: 0, effluent_tss_mg_l: 0 });
  assert.ok(near(long.q_was_mgd, short.q_was_mgd / 2), "double the SRT, half the wasting");
});

test("Guards: non-positive volume/MLSS/SRT/WAS, effluent already exceeds target", () => {
  assert.ok(computeWasSrtControl({ aeration_volume_mg: 0, mlss_mg_l: 3000, target_srt_days: 10, was_conc_mg_l: 8000 }).error, "zero volume refused");
  assert.ok(computeWasSrtControl({ aeration_volume_mg: 2, mlss_mg_l: 3000, target_srt_days: 10, was_conc_mg_l: 0 }).error, "zero WAS conc refused");
  assert.ok(computeWasSrtControl({ aeration_volume_mg: 2, mlss_mg_l: 3000, target_srt_days: 100, was_conc_mg_l: 8000, effluent_flow_mgd: 10, effluent_tss_mg_l: 30 }).error, "effluent already over target wasting");
});

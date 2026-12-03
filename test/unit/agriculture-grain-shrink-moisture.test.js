// Grain drying shrink and net market bushels: value-pin (calc-agriculture.js).
//
// computeGrainShrinkMoisture: moisture shrink = (Mw - Md)/(100 - Md); dried weight = W x (100 - Mw)/
//   (100 - Md); handling loss comes off the ORIGINAL wet weight (W x h/100) per National Corn Handbook
//   NCH-61; net bushels = W_net / test weight. Only the generic sweeps drove it. The balance is
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeGrainShrinkMoisture as compute } from "../../calc-agriculture.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("10000 lb at 20% -> 15%, 0.5% handling, 56 lb/bu -> 9412 dry, 9362 net, 167.2 bu", () => {
  const r = compute({ W_lb: 10000, M_wet_pct: 20, M_dry_pct: 15, handling: 0.5, tw_lbbu: 56 });
  assert.ok(near(r.moist_shrink_pct, (20 - 15) / (100 - 15) * 100), "water shrink = 5/85 = 5.882%");
  assert.ok(near(r.W_dry_lb, 10000 * (100 - 20) / (100 - 15)), "dry = W x 80/85 = 9411.76");
  assert.ok(near(r.W_net_lb, 10000 * 80 / 85 - 10000 * 0.5 / 100), "net = dry - W x handling = 9361.76");
  assert.ok(near(r.bushels, r.W_net_lb / 56), "bu = net / test weight = 167.17");
  assert.ok(near(r.bushels, 167.1744, 1e-3), "~167.2 bu");
  assert.ok(near(r.total_shrink_pct, (10000 - r.W_net_lb) / 10000 * 100), "total shrink = 6.382%");
});

test("Handling loss is figured on the wet weight, not the dried weight", () => {
  const r = compute({ W_lb: 10000, M_wet_pct: 20, M_dry_pct: 15, handling: 0.5, tw_lbbu: 56 });
  const dry = 10000 * 80 / 85;
  assert.ok(near(r.W_net_lb, dry - 10000 * 0.005), "subtracts 50 lb (0.5% of 10000), not 0.5% of 9412");
  assert.ok(!near(r.W_net_lb, dry * (1 - 0.005)), "not the dried-weight basis");
});

test("Guards: moistures as percents, wet above dry, positive weight and test weight", () => {
  assert.ok(compute({ W_lb: 10000, M_wet_pct: 0.20, M_dry_pct: 0.15, tw_lbbu: 56 }).error, "fractions refused");
  assert.ok(compute({ W_lb: 10000, M_wet_pct: 15, M_dry_pct: 20, tw_lbbu: 56 }).error, "cannot dry up refused");
  assert.ok(compute({ W_lb: 0, M_wet_pct: 20, M_dry_pct: 15, tw_lbbu: 56 }).error, "zero weight refused");
  assert.ok(compute({ W_lb: 10000, M_wet_pct: 20, M_dry_pct: 15, tw_lbbu: 0 }).error, "zero test weight refused");
});

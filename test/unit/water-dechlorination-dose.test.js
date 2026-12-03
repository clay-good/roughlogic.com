// Dechlorination chemical dose: value-pin (calc-water.js).
//
// computeDechlorinationDose: reagent dose (mg/L) = stoichiometric ratio x chlorine residual to remove;
//   feed (lb/day) = dose x flow (MGD) x 8.34 / (purity/100). The ratio is reagent-specific (1.46 for
//   sodium bisulfite). Only the generic sweeps drove it. The product and the pounds formula are
//   authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeDechlorinationDose } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2.0 mg/L residual, bisulfite ratio 1.46, 5 MGD, 100% -> 2.92 mg/L, 121.76 lb/day", () => {
  const r = computeDechlorinationDose({ chlorine_residual_mg_l: 2, flow_mgd: 5, stoich_ratio: 1.46, purity_pct: 100 });
  assert.ok(near(r.reagent_dose_mg_l, 2.92), "1.46 x 2");
  assert.ok(near(r.feed_lb_day, 2.92 * 5 * 8.34), "dose x flow x 8.34 / 1.0");
});

test("A less-pure reagent needs proportionally more feed", () => {
  const full = computeDechlorinationDose({ chlorine_residual_mg_l: 2, flow_mgd: 5, stoich_ratio: 1.46, purity_pct: 100 });
  const half = computeDechlorinationDose({ chlorine_residual_mg_l: 2, flow_mgd: 5, stoich_ratio: 1.46, purity_pct: 50 });
  assert.ok(near(half.feed_lb_day, 2 * full.feed_lb_day), "50% purity doubles the feed");
});

test("Guards: non-positive residual/flow/ratio, purity out of range", () => {
  assert.ok(computeDechlorinationDose({ chlorine_residual_mg_l: 0, flow_mgd: 5, stoich_ratio: 1.46 }).error, "zero residual refused");
  assert.ok(computeDechlorinationDose({ chlorine_residual_mg_l: 2, flow_mgd: 0, stoich_ratio: 1.46 }).error, "zero flow refused");
  assert.ok(computeDechlorinationDose({ chlorine_residual_mg_l: 2, flow_mgd: 5, stoich_ratio: 1.46, purity_pct: 120 }).error, "purity over 100 refused");
});

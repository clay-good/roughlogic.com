// Cistern storage reserve: value-pin (calc-water.js).
//
// computeCisternStorageDays: a straight mass balance -- days of reserve = usable storage / daily
//   demand, and the tank to bank a target dry spell = daily demand x target days. Only the generic
//   sweeps drove it. The two relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeCisternStorageDays } from "../../calc-water.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2,500 gal usable at 150 gpd -> 16.67 days; 30-day target -> 4,500 gal", () => {
  const r = computeCisternStorageDays({ usable_storage_gal: 2500, daily_demand_gpd: 150, target_days: 30 });
  assert.ok(near(r.reserve_days, 2500 / 150), "16.67 days");
  assert.ok(near(r.required_gal_for_target, 4500), "150 x 30");
});

test("Reserve halves when demand doubles", () => {
  const r = computeCisternStorageDays({ usable_storage_gal: 3000, daily_demand_gpd: 300, target_days: 10 });
  assert.ok(near(r.reserve_days, 10), "3000 / 300");
  assert.ok(near(r.required_gal_for_target, 3000), "300 x 10");
});

test("Guards: non-positive storage, demand, target days", () => {
  assert.ok(computeCisternStorageDays({ usable_storage_gal: 0, daily_demand_gpd: 150, target_days: 30 }).error, "zero storage refused");
  assert.ok(computeCisternStorageDays({ usable_storage_gal: 2500, daily_demand_gpd: 0, target_days: 30 }).error, "zero demand refused");
  assert.ok(computeCisternStorageDays({ usable_storage_gal: 2500, daily_demand_gpd: 150, target_days: 0 }).error, "zero target refused");
});

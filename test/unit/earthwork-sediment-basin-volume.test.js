// Sediment-basin settling storage: value-pin (calc-earthwork.js).
//
// computeSedimentBasinVolume: required storage = disturbed acres x the per-acre rule (cf/ac);
//   CY = cf / 27; surface area at the given pond depth = cf / depth. Only the generic sweeps drove it.
//   The per-acre storage and the depth division are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSedimentBasinVolume } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("5 ac, 3600 cf/ac, 3 ft deep -> 18,000 cf, 666.7 cy, 6000 sf surface", () => {
  const r = computeSedimentBasinVolume({ disturbed_ac: 5, storage_rule_cf_per_ac: 3600, basin_depth_ft: 3 });
  assert.equal(r.required_cf, 18000, "cf = acres x rule");
  assert.ok(near(r.required_cy, 18000 / 27), "cy = cf / 27");
  assert.ok(near(r.surface_area_sf, 18000 / 3), "surface = cf / depth");
  assert.equal(r.surface_area_sf, 6000);
});

test("Storage is linear in area and rule; a deeper basin needs less surface", () => {
  const base = computeSedimentBasinVolume({ disturbed_ac: 5, storage_rule_cf_per_ac: 3600, basin_depth_ft: 3 });
  const dbl = computeSedimentBasinVolume({ disturbed_ac: 10, storage_rule_cf_per_ac: 3600, basin_depth_ft: 3 });
  const dry = computeSedimentBasinVolume({ disturbed_ac: 5, storage_rule_cf_per_ac: 7200, basin_depth_ft: 3 });
  const deep = computeSedimentBasinVolume({ disturbed_ac: 5, storage_rule_cf_per_ac: 3600, basin_depth_ft: 6 });
  assert.ok(near(dbl.required_cf, base.required_cf * 2), "twice the area, twice the storage");
  assert.ok(near(dry.required_cf, base.required_cf * 2), "the doubled dry-storage rule doubles it");
  assert.ok(near(deep.surface_area_sf, base.surface_area_sf / 2), "twice the depth, half the footprint");
});

test("Guards: non-positive area, rule, depth", () => {
  assert.ok(computeSedimentBasinVolume({ disturbed_ac: 0 }).error, "zero area refused");
  assert.ok(computeSedimentBasinVolume({ disturbed_ac: 5, storage_rule_cf_per_ac: 0 }).error, "zero rule refused");
  assert.ok(computeSedimentBasinVolume({ disturbed_ac: 5, basin_depth_ft: 0 }).error, "zero depth refused");
});

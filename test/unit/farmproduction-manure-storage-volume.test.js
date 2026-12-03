// NRCS 313 waste storage facility volume: value-pin (calc-farmproduction.js).
//
// computeManureStorageVolume: manure = (daily + wastewater + bedding) x days; precip+storm = area x
//   (net precip + storm)/12; freeboard = area x freeboard_in/12; total = the sum; gal = ft3 x 1728/231.
//   Only the generic sweeps drove it. The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManureStorageVolume as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("150+20 ft3/day over 120 d, 8000 ft2, 6+4 in rain, 12 in freeboard -> 20400 + 6667 + 8000 ft3", () => {
  const r = compute({ daily_manure_ft3: 150, wastewater_ft3: 0, bedding_ft3: 20, storage_days: 120, surface_area_ft2: 8000, net_precip_in: 6, storm_in: 4, freeboard_in: 12 });
  assert.ok(near(r.manure_volume_ft3, (150 + 0 + 20) * 120), "(daily+ww+bed) x days = 20400 ft3");
  assert.ok(near(r.precip_storm_ft3, 8000 * (6 + 4) / 12), "area x (precip+storm)/12 = 6666.7 ft3");
  assert.ok(near(r.freeboard_ft3, 8000 * 12 / 12), "area x fb/12 = 8000 ft3");
  assert.ok(near(r.total_ft3, 20400 + 8000 * 10 / 12 + 8000), "sum = 35066.7 ft3");
  assert.ok(near(r.total_gal, r.total_ft3 * 1728 / 231), "ft3 x 1728/231");
  assert.equal(r.short_days, false, "120 days is not under 120");
});

test("A short storage period is flagged", () => {
  const r = compute({ daily_manure_ft3: 150, bedding_ft3: 20, storage_days: 90, surface_area_ft2: 8000, net_precip_in: 6, storm_in: 4, freeboard_in: 12 });
  assert.equal(r.short_days, true, "90 < 120 flagged short");
});

test("Guards: non-positive manure/days, freeboard without area, negative rain/freeboard", () => {
  assert.ok(compute({ daily_manure_ft3: 0, storage_days: 120 }).error, "zero manure refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 0 }).error, "zero days refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 120, surface_area_ft2: 0, freeboard_in: 12 }).error, "freeboard with no area refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 120, surface_area_ft2: 8000, net_precip_in: -1 }).error, "negative precip refused");
});

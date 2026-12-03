// Manure storage covered-vs-open roof savings: value-pin (calc-farmproduction.js).
//
// computeManureCoverSavings: open = (manure+ww+bed) x days + area x (precip+storm)/12 + area x fb/12;
//   roof saving = area x (precip+storm)/12; covered = open - roof saving; percent saved = saving/open
//   (NRCS 313). Only the generic sweeps drove it. The balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeManureCoverSavings as compute } from "../../calc-farmproduction.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("Same farm: open 35067 ft3, covered 28400 ft3, roof saves 6667 ft3 (19.0%)", () => {
  const r = compute({ daily_manure_ft3: 150, wastewater_ft3: 0, bedding_ft3: 20, storage_days: 120, surface_area_ft2: 8000, net_precip_in: 6, storm_in: 4, freeboard_in: 12 });
  const roof = 8000 * (6 + 4) / 12;
  const open = (150 + 20) * 120 + roof + 8000 * 12 / 12;
  assert.ok(near(r.roof_saving_ft3, roof), "roof saving = area x (precip+storm)/12 = 6666.7 ft3");
  assert.ok(near(r.open_ft3, open), "open = 35066.7 ft3");
  assert.ok(near(r.covered_ft3, open - roof), "covered = open - saving = 28400 ft3");
  assert.ok(near(r.percent_saved, roof / open * 100), "19.0% saved");
  assert.ok(near(r.roof_saving_gal, roof * 1728 / 231), "saving in gallons");
});

test("More rain means a bigger roof saving", () => {
  const dry = compute({ daily_manure_ft3: 150, bedding_ft3: 20, storage_days: 120, surface_area_ft2: 8000, net_precip_in: 2, storm_in: 2, freeboard_in: 12 });
  const wet = compute({ daily_manure_ft3: 150, bedding_ft3: 20, storage_days: 120, surface_area_ft2: 8000, net_precip_in: 8, storm_in: 6, freeboard_in: 12 });
  assert.ok(wet.roof_saving_ft3 > dry.roof_saving_ft3, "more rain, more saved");
});

test("Guards: non-positive manure/days/area, negative rain/freeboard", () => {
  assert.ok(compute({ daily_manure_ft3: 0, storage_days: 120, surface_area_ft2: 8000 }).error, "zero manure refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 0, surface_area_ft2: 8000 }).error, "zero days refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 120, surface_area_ft2: 0 }).error, "zero area (nothing to cover) refused");
  assert.ok(compute({ daily_manure_ft3: 150, storage_days: 120, surface_area_ft2: 8000, storm_in: -1 }).error, "negative storm refused");
});

// spec-v2028 household-water-use, authored from the fixture ratings, not the code.
import { test } from "node:test";
import assert from "node:assert/strict";
import { computeHouseholdWaterUse } from "../../calc-plumbing.js";

test("household-water-use: each use is rating x time, summed", () => {
  const r = computeHouseholdWaterUse({});
  // 3 people: showers 3 x 8 min x 2.5 gpm = 60; toilets 3 x 5 x 1.6 = 24; faucets 3 x 5 x 2.2 = 33; laundry 6 x 20 / 7 = 17.14.
  assert.ok(Math.abs(r.shower_gal_day - 60) < 1e-9);
  assert.ok(Math.abs(r.toilet_gal_day - 24) < 1e-9);
  assert.ok(Math.abs(r.faucet_gal_day - 33) < 1e-9);
  assert.ok(Math.abs(r.laundry_gal_day - 120 / 7) < 1e-9);
  assert.ok(Math.abs(r.total_gal_day - (117 + 120 / 7)) < 1e-9);
  assert.ok(Math.abs(r.total_gal_month - r.total_gal_day * 365 / 12) < 1e-9);
  assert.equal(r.cost_month, null);
});

test("household-water-use: WaterSense fixtures cut showers and toilets by their rating ratio; cost at a rate", () => {
  const ws = computeHouseholdWaterUse({ shower_gpm: 2.0, gpf: 1.28 });
  assert.ok(Math.abs(ws.shower_gal_day - 48) < 1e-9);
  assert.ok(Math.abs(ws.toilet_gal_day - 19.2) < 1e-9);
  const c = computeHouseholdWaterUse({ water_rate_per_kgal: 10 });
  assert.ok(Math.abs(c.cost_month - c.total_gal_month / 100) < 1e-9);
});

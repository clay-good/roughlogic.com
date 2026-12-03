// Water to bring a lift to optimum moisture: value-pin (calc-earthwork.js).
//
// computeWaterForCompaction: dry weight = volume (bcy) x 27 x dry density (pcf); water to add =
//   ((optimum% - field%)/100) x dry weight (lb); gallons = lb / 8.34. A field moisture above optimum
//   gives a negative figure and flags drying. Only the generic sweeps drove it. The moisture-deficit
//   mass balance is authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWaterForCompaction } from "../../calc-earthwork.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("100 bcy, 110 pcf, 12% optimum, 8% field -> 297,000 lb dry, 11,880 lb water, ~1424 gal", () => {
  const r = computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: 12, field_pct: 8 });
  assert.equal(r.dry_weight_lb, 297000, "dry weight = bcy x 27 x density");
  assert.ok(near(r.water_lb, ((12 - 8) / 100) * 297000), "water = (omc - field)/100 x dry weight");
  assert.equal(r.water_lb, 11880);
  assert.ok(near(r.water_gal, 11880 / 8.34), "gallons = lb / 8.34");
  assert.equal(r.needs_drying, false);
});

test("A lift wetter than optimum gives a negative figure and flags drying", () => {
  const r = computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: 12, field_pct: 15 });
  assert.ok(r.water_lb < 0, "negative water = must aerate, not add");
  assert.equal(r.needs_drying, true);
});

test("Water is linear in the moisture deficit and in volume", () => {
  const base = computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: 12, field_pct: 8 });
  const wider = computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: 16, field_pct: 8 });
  const more = computeWaterForCompaction({ volume_bcy: 200, dry_density_pcf: 110, omc_pct: 12, field_pct: 8 });
  assert.ok(near(wider.water_lb, base.water_lb * 2), "twice the deficit, twice the water");
  assert.ok(near(more.water_lb, base.water_lb * 2), "twice the volume, twice the water");
});

test("Guards: missing moisture, non-positive volume/density, moisture over 100", () => {
  assert.ok(computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: null, field_pct: 8 }).error, "missing optimum refused");
  assert.ok(computeWaterForCompaction({ volume_bcy: 0, dry_density_pcf: 110, omc_pct: 12, field_pct: 8 }).error, "zero volume refused");
  assert.ok(computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 0, omc_pct: 12, field_pct: 8 }).error, "zero density refused");
  assert.ok(computeWaterForCompaction({ volume_bcy: 100, dry_density_pcf: 110, omc_pct: 120, field_pct: 8 }).error, "moisture over 100 refused");
});

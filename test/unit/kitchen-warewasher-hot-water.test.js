// Warewasher final-rinse booster heater: value-pin (calc-kitchen.js).
//
// computeWarewasherHotWater: delta T = rinse - supply; booster load Btu/h = rinse gpm x delta T x
//   500.4 (lb/hr per gpm x 1 Btu/lb-F); kW = Btu/h / 3412; gas input = Btu/h / booster efficiency;
//   hourly hot water = racks/hr x gal/rack. Only the generic sweeps drove it. The 500.4 water factor,
//   the kW conversion, and the efficiency divisor are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeWarewasherHotWater } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("2 gpm rinse, 140 -> 180 F, 30 racks/hr x 1 gal, 0.8 booster", () => {
  const r = computeWarewasherHotWater({ rinse_gpm: 2, supply_temp_f: 140, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0, booster_efficiency: 0.8 });
  assert.equal(r.delta_t_f, 40, "rinse - supply");
  assert.ok(near(r.booster_btuh, 2 * 40 * 500.4), "gpm x dT x 500.4");
  assert.ok(near(r.booster_kw, (2 * 40 * 500.4) / 3412), "Btu/h / 3412");
  assert.ok(near(r.gas_input_btuh, (2 * 40 * 500.4) / 0.8), "Btu/h / efficiency");
  assert.equal(r.hourly_hot_water_gal, 30, "racks x gal/rack");
});

test("A bigger temperature rise is a bigger booster load", () => {
  const a = computeWarewasherHotWater({ rinse_gpm: 2, supply_temp_f: 140, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0 });
  const b = computeWarewasherHotWater({ rinse_gpm: 2, supply_temp_f: 120, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0 });
  assert.ok(b.booster_btuh > a.booster_btuh, "larger dT, larger load");
});

test("Guards: non-positive rinse/racks/gal, rinse not above supply, efficiency outside (0,1]", () => {
  assert.ok(computeWarewasherHotWater({ rinse_gpm: 0, supply_temp_f: 140, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0 }).error, "zero rinse refused");
  assert.ok(computeWarewasherHotWater({ rinse_gpm: 2, supply_temp_f: 180, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0 }).error, "no rise refused");
  assert.ok(computeWarewasherHotWater({ rinse_gpm: 2, supply_temp_f: 140, rinse_temp_f: 180, racks_per_hour: 30, gal_per_rack: 1.0, booster_efficiency: 1.5 }).error, "efficiency over 1 refused");
});

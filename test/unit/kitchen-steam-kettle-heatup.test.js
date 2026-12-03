// Steam-jacketed kettle heat-up: value-pin (calc-kitchen.js).
//
// computeSteamKettleHeatup: mass = gallons x 8.34 x specific gravity; heat = mass x specific heat x
//   (final - start) Btu; useful input = rated x jacket efficiency; heat-up hr = heat / useful; steam
//   per batch = heat / (latent x efficiency); boiler hp = steam rate / 34.5. Only the generic sweeps
//   drove it. The sensible-heat chain and the 34.5 lb/hr boiler-hp are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSteamKettleHeatup } from "../../calc-kitchen.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("40 gal water, 60 -> 200 F, 130,000 Btu/h at 0.85 jacket, 945.6 latent", () => {
  const r = computeSteamKettleHeatup({ gallons: 40, specific_gravity: 1.0, specific_heat: 1.0, start_temp_f: 60, final_temp_f: 200, rated_input_btuh: 130000, jacket_efficiency: 0.85, latent_heat_btu_lb: 945.6 });
  assert.ok(near(r.mass_lb, 40 * 8.34 * 1.0), "gallons x 8.34 x SG");
  assert.ok(near(r.heat_btu, 333.6 * 1.0 * (200 - 60)), "mass x cp x dT");
  assert.equal(r.heat_btu, 46704);
  assert.ok(near(r.heatup_hr, 46704 / (130000 * 0.85)), "heat / (rated x jacket)");
  assert.ok(near(r.steam_per_batch_lb, 46704 / (945.6 * 0.85)), "heat / (latent x eff)");
  assert.ok(near(r.boiler_hp, r.steam_rate_lb_hr / 34.5), "boiler hp = steam rate / 34.5");
});

test("A hotter target needs more heat and more time", () => {
  const a = computeSteamKettleHeatup({ gallons: 40, start_temp_f: 60, final_temp_f: 180, rated_input_btuh: 130000 });
  const b = computeSteamKettleHeatup({ gallons: 40, start_temp_f: 60, final_temp_f: 200, rated_input_btuh: 130000 });
  assert.ok(b.heat_btu > a.heat_btu && b.heatup_hr > a.heatup_hr, "bigger rise, longer heat-up");
});

test("Guards: non-positive volume/input, final not above start, efficiency outside (0,1]", () => {
  assert.ok(computeSteamKettleHeatup({ gallons: 0, start_temp_f: 60, final_temp_f: 200, rated_input_btuh: 130000 }).error, "zero volume refused");
  assert.ok(computeSteamKettleHeatup({ gallons: 40, start_temp_f: 200, final_temp_f: 200, rated_input_btuh: 130000 }).error, "no rise refused");
  assert.ok(computeSteamKettleHeatup({ gallons: 40, start_temp_f: 60, final_temp_f: 200, rated_input_btuh: 130000, jacket_efficiency: 1.5 }).error, "efficiency over 1 refused");
});

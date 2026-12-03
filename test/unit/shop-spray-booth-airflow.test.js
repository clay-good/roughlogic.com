// Spray booth exhaust airflow and makeup-air load (NFPA 33 / OSHA 1910.107): value-pin (calc-shop.js).
//
// computeSprayBoothAirflow sizes from the design FACE VELOCITY across the opening:
//   exhaust cfm = opening sqft x face velocity ; makeup load = 1.08 x cfm x delta-T
//   gas input = load / burner eff ; therms/hr = gas / 100,000
//   air changes = cfm x 60 / booth volume ; bake load = 1.08 x cfm x bake delta-T over the cycle
// Only the generic sweeps drove it. The 1.08 standard-air factor, the 100,000 BTU/therm, and the
// air-change and bake relations are authored here, not read from the code.

import { test } from "node:test";
import assert from "node:assert/strict";

import { computeSprayBoothAirflow } from "../../calc-shop.js";

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

test("14x9 open-face at 100 fpm, 70F from 20F, 80% MUA, $1.20 -> 12,600 cfm, $10.21/hr", () => {
  const r = computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, face_velocity_fpm: 100, indoor_temp_f: 70, outdoor_temp_f: 20, burner_efficiency: 0.8, hours_per_year: 1000, price_per_therm: 1.2 });
  assert.ok(near(r.opening_sqft, 126), "14 x 9 = 126 sq ft");
  assert.ok(near(r.exhaust_cfm, 126 * 100), "cfm = opening x face velocity");
  assert.ok(near(r.exhaust_cfm, 12600));
  assert.ok(near(r.makeup_cfm, r.exhaust_cfm), "makeup equals exhaust");
  assert.ok(near(r.heating_btu_hr, 1.08 * 12600 * 50), "1.08 x cfm x delta-T");
  assert.ok(near(r.heating_btu_hr, 680400));
  assert.ok(near(r.gas_input_btu_hr, 680400 / 0.8), "gas = load / burner efficiency");
  assert.ok(near(r.gas_input_btu_hr, 850500));
  assert.ok(near(r.therms_per_hour, 850500 / 100000), "therms = gas / 100,000");
  assert.ok(near(r.therms_per_hour, 8.505));
  assert.ok(near(r.cost_per_hour, 8.505 * 1.2));
  assert.ok(near(r.cost_per_hour, 10.206));
  assert.ok(near(r.annual_cost, 10.206 * 1000));
  assert.ok(near(r.annual_cost, 10206));
});

test("Face velocity is fixed by life safety; a smaller opening is the only way down", () => {
  const wide = computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, outdoor_temp_f: 20 });
  const narrow = computeSprayBoothAirflow({ opening_width_ft: 10, opening_height_ft: 9, outdoor_temp_f: 20 });
  assert.ok(near(narrow.exhaust_cfm / wide.exhaust_cfm, 10 / 14), "cfm scales with opening, not velocity");
  assert.ok(near(narrow.heating_btu_hr / wide.heating_btu_hr, 10 / 14), "and so does the heating load");
});

test("Depth, a measured velocity, and a bake cycle: the optional checks", () => {
  const r = computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, face_velocity_fpm: 100, indoor_temp_f: 70, outdoor_temp_f: 20, burner_efficiency: 0.8, price_per_therm: 1.2, booth_depth_ft: 25, measured_face_velocity_fpm: 80, bake_temp_f: 140, bake_minutes: 30, bakes_per_year: 200 });
  assert.ok(near(r.booth_volume_cuft, 126 * 25), "volume = opening x depth = 3,150 cu ft");
  assert.ok(near(r.air_changes_per_hour, 12600 * 60 / 3150), "ACH = cfm x 60 / volume");
  assert.ok(near(r.air_changes_per_hour, 240));
  assert.ok(near(r.measured_cfm, 126 * 80), "measured cfm = opening x measured velocity = 10,080");
  assert.ok(near(r.velocity_shortfall_pct, 20), "80 vs 100 fpm is 20% short");
  assert.equal(r.velocity_compliant, false, "80 fpm is below the 100 fpm design -> out of compliance");
  assert.ok(near(r.bake_btu_hr, 1.08 * 12600 * 70), "bake load at the 140-70 = 70 F rise");
  assert.ok(near(r.bake_btu_hr, 952560));
  assert.ok(near(r.bake_btu_per_cycle, 952560 * 30 / 60), "30 min of it");
  assert.ok(near(r.bake_btu_per_cycle, 476280));
  assert.ok(near(r.bake_cost_per_cycle, (476280 / 0.8 / 100000) * 1.2));
  assert.ok(near(r.bake_cost_per_cycle, 7.1442));
  assert.ok(near(r.bake_annual_cost, 7.1442 * 200));
  assert.ok(near(r.bake_annual_cost, 1428.84));
});

test("No measured velocity means nothing was checked: compliant is null, not false", () => {
  const r = computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, outdoor_temp_f: 20 });
  assert.equal(r.velocity_compliant, null, "unchecked is not the same as failing");
  assert.equal(r.has_bake, false, "no bake cycle entered -> no bake load");
  assert.equal(r.bake_btu_hr, 0);
});

test("Guards: zero opening, indoor not above outdoor, bad burner eff, bake not above ambient", () => {
  assert.ok(computeSprayBoothAirflow({ opening_width_ft: 0, opening_height_ft: 9 }).error, "zero opening refused");
  assert.ok(computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, indoor_temp_f: 20, outdoor_temp_f: 70 }).error, "indoor below outdoor refused");
  assert.ok(computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, outdoor_temp_f: 20, burner_efficiency: 1.5 }).error, "burner efficiency > 1 refused");
  assert.ok(computeSprayBoothAirflow({ opening_width_ft: 14, opening_height_ft: 9, outdoor_temp_f: 20, bake_temp_f: 60, bake_minutes: 30 }).error, "bake temp below ambient refused");
});

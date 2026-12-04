import { test } from "node:test";
import assert from "node:assert/strict";
import { computePoolEvaporationRate } from "../../calc-pool.js";

// Pool-surface evaporation from the vapor-pressure difference (ASHRAE/Carrier
// natatorium equation). Expected values authored from the published relations,
// NOT read from the code. The saturation vapor pressures come from a shared
// Magnus helper, so the governing equation is verified against the RETURNED
// pw/pa (as for other helper-sourced correlations):
//   indoor  W = 0.1 * A * (pw - pa) * Fa           lb/hr
//   outdoor W = A * (pw - pa) * (95 + 0.425 V) / 1046   (V in ft/min = mph*88)
//   gal/day = lb/hr * 24 / 8.34 ; latent BTU/hr = lb/hr * 1046
const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

const IN = { surface_area_ft2: 800, water_temp_f: 82, air_temp_f: 80, rh_pct: 50, setting: "indoor", activity_factor: "1.0" };

test("indoor ASHRAE equation W = 0.1 A (pw - pa) Fa", () => {
  const r = computePoolEvaporationRate(IN);
  const dp = r.pw_inhg - r.pa_inhg;
  assert.ok(near(r.evaporation_lb_hr, 0.1 * 800 * dp * 1.0));
  assert.ok(near(r.evaporation_lb_hr, 46.77409308390394));
  assert.equal(r.condensing, false);
});

test("gal/day and latent BTU/hr conversions", () => {
  const r = computePoolEvaporationRate(IN);
  assert.ok(near(r.evaporation_gal_day, r.evaporation_lb_hr * 24 / 8.34));
  assert.ok(near(r.evaporation_gal_day, 134.60170671627034));
  assert.ok(near(r.latent_load_btuh, r.evaporation_lb_hr * 1046));
  assert.ok(near(r.latent_load_btuh, 48925.701365763525));
});

test("outdoor adds wind: W = A (pw - pa)(95 + 0.425 V) / 1046, V = mph*88", () => {
  const r = computePoolEvaporationRate({ ...IN, setting: "outdoor", wind_mph: 5 });
  const dp = r.pw_inhg - r.pa_inhg;
  assert.ok(near(r.evaporation_lb_hr, 800 * dp * (95 + 0.425 * (5 * 88)) / 1046));
  assert.ok(near(r.evaporation_lb_hr, 126.10223948050584));
});

test("saturated air at or above the water condenses: zero evaporation", () => {
  // Cool water, warm humid air -> air vapor pressure exceeds the water's.
  const r = computePoolEvaporationRate({ surface_area_ft2: 800, water_temp_f: 70, air_temp_f: 90, rh_pct: 90, setting: "indoor", activity_factor: "1.0" });
  assert.equal(r.condensing, true);
  assert.equal(r.evaporation_lb_hr, 0);
  assert.equal(r.latent_load_btuh, 0);
});

test("guards: positive area, air temp required, valid humidity and activity", () => {
  assert.ok(computePoolEvaporationRate({ ...IN, surface_area_ft2: 0 }).error);
  assert.ok(computePoolEvaporationRate({ ...IN, air_temp_f: null }).error);
  assert.ok(computePoolEvaporationRate({ ...IN, rh_pct: 150 }).error);
  assert.ok(computePoolEvaporationRate({ ...IN, activity_factor: "2.0" }).error); // > 1.5
});
